import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { WebSocket } from "ws";
import { periodStart } from "../games/points.mjs";
import { createApi } from "../server/api.mjs";
import { createHub } from "../server/hub.mjs";
import { createMove } from "../server/move.mjs";
import { createRelay } from "../server/relay.mjs";
import { createStore } from "../server/store.mjs";

let dir, store, hub, relay, api, server, base;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "nawa-"));
  store = createStore(dir);
  hub = createHub({ store, speed: 0.02 });
  relay = createRelay({ store, onScore: (a) => hub.refresh(a) });
  api = createApi({ store, hub, adminKey: "test-admin-key" });
  server = createServer(api.handle);
  server.on("upgrade", (q, s, h) => {
    const w = q.url === "/ws" ? relay.wss : hub.wss;
    w.handleUpgrade(q, s, h, (ws) => w.emit("connection", ws, q));
  });
  await new Promise((r) => server.listen(0, r));
  base = `127.0.0.1:${server.address().port}`;
});
after(() => {
  for (const w of [hub.wss, relay.wss]) for (const c of w.clients) c.terminate();
  hub.close();
  api.close();
  server.close();
  server.closeAllConnections();
  store.close();
  rmSync(dir, { recursive: true });
});

const tok = (x) => `device-${x}`.padEnd(24, "0");
let ipN = 0;
async function call(method, path, { token, data, raw, headers = {} } = {}) {
  const r = await fetch(`http://${base}/n/${path}`, {
    method,
    body: raw ?? (data ? JSON.stringify(data) : undefined),
    headers: { "x-forwarded-for": `10.0.0.${++ipN % 250}`, ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
  const text = await r.text();
  return { code: r.status, res: r, text, ...(r.headers.get("content-type") === "application/json" ? JSON.parse(text) : {}) };
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 1)]);

test("الجلسة: الكوكي يعيد الهوية إذا انمسح التخزين المحلي", async () => {
  const a = await call("POST", "session", { data: { token: tok("s") } });
  assert.equal(a.token, tok("s"));
  const cookie = a.res.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  const b = await call("POST", "session", { data: {}, headers: { cookie: cookie.split(";")[0] } });
  assert.equal(b.token, tok("s"));
});

test("الحساب: اسم وصورة، ورفض ملف ليس صورة", async () => {
  const token = tok("a");
  assert.equal((await call("POST", "avatar", { token, raw: JPEG })).code, 401);
  assert.equal((await call("POST", "profile", { token, data: { name: "  " } })).code, 400);
  const { me } = await call("POST", "profile", { token, data: { name: "<b>مصعب", avatar: "p:4" } });
  assert.equal(me.name, "bمصعب");
  assert.equal((await call("POST", "avatar", { token, raw: "<svg onload=1>" })).code, 400);
  const up = await call("POST", "avatar", { token, raw: JPEG });
  const img = await call("GET", `avatar/${up.me.avatar.slice(2)}`);
  assert.equal(img.res.headers.get("content-type"), "image/jpeg");
  assert.equal(img.res.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await call("GET", "avatar/..%2Fnawa.db")).code, 404);
  await call("POST", "profile", { token, data: { avatar: "p:1" } });
  assert.equal((await call("GET", `avatar/${up.me.avatar.slice(2)}`)).code, 404, "الصورة القديمة تُحذف");
});

test("نقل الحساب: رمز لمرة واحدة، والنقاط تنضم", async () => {
  const [o, n] = [tok("old"), tok("new")];
  const old = (await call("POST", "profile", { token: o, data: { name: "قديم" } })).me;
  const fresh = (await call("POST", "profile", { token: n, data: { name: "جديد" } })).me;
  store.addScore(old.id, "xo", "public", 10);
  store.addScore(fresh.id, "xo", "public", 7);
  const { code } = await call("POST", "move", { token: o });
  assert.equal((await call("POST", "move/use", { token: n, data: { code: "00000000" } })).code, 400);
  const r = await call("POST", "move/use", { token: n, data: { code } });
  assert.deepEqual([r.me.id, r.me.name, r.me.points], [old.id, "قديم", 17]);
  assert.equal(store.account(fresh.id), undefined);
  assert.equal(store.byToken(o).id, old.id, "الجوال القديم يبقى على الحساب");
  assert.equal((await call("POST", "move/use", { token: tok("x"), data: { code } })).code, 400);
});

test("حذف الحساب: يمسح كل شيء ويحرر الجهاز", async () => {
  const token = tok("del");
  assert.equal((await call("DELETE", "profile", { token })).code, 401);
  await call("POST", "profile", { token, data: { name: "راحل" } });
  const { me } = await call("POST", "avatar", { token, raw: JPEG });
  store.addScore(me.id, "xo", "public", 10);
  store.addChat(me.id, null, "سلام");
  await call("POST", "reports", { token, data: { type: "bug", text: "بلاغ قبل الحذف" } });
  assert.equal((await call("DELETE", "profile", { token })).code, 200);
  assert.equal(store.byToken(token), undefined);
  assert.equal((await call("GET", `avatar/${me.avatar.slice(2)}`)).code, 404);
  for (const [table, col] of [["scores", "account"], ["chat", "sender"], ["reports", "account"], ["devices", "account"]]) assert.equal(store.db.prepare(`SELECT COUNT(*) c FROM ${table} WHERE ${col} = ?`).get(me.id).c, 0, table);
});

test("المتصدرون: الفترات بتوقيت الرياض والأسبوع من الأحد", () => {
  const now = Date.parse("2026-12-31T22:30:00Z"); // 1 يناير 2027 الجمعة 01:30 في الرياض
  assert.equal(new Date(periodStart("day", now)).toISOString(), "2026-12-31T21:00:00.000Z");
  assert.equal(new Date(periodStart("year", now)).toISOString(), "2026-12-31T21:00:00.000Z");
  assert.equal(new Date(periodStart("week", now)).toISOString(), "2026-12-26T21:00:00.000Z");
  const a = store.ensure(tok("t1"), "أول");
  const b = store.ensure(tok("t2"), "ثاني");
  store.addScore(a.id, "uno", "public", 500);
  store.addScore(b.id, "uno", "public", 600);
  store.db.prepare("UPDATE scores SET at = ? WHERE account = ?").run(Date.now() - 800 * 864e5, b.id);
  assert.equal(store.top("all", a.id).list[0].id, b.id);
  assert.equal(store.top("all", a.id).mine.rank, 2);
  assert.equal(store.top("year", a.id).list[0].id, a.id);
  assert.ok(!JSON.stringify(store.top("all")).includes("device"));
});

test("الحد اليومي لنقاط الكمبيوتر", () => {
  const a = store.ensure(tok("cap"), "حد");
  let sum = 0;
  for (let i = 0; i < 30; i++) sum += store.addScore(a.id, "xo", "bot", 5);
  assert.equal(sum, 50);
});

test("البلاغات: فيديو على أجزاء، ولا يراها إلا صاحب الموقع", async () => {
  const token = tok("rep");
  const { id } = await call("POST", "reports", { token, data: { type: "bug", text: "الزر ما يشتغل", page: "/play/uno", name: "سعد" } });
  const video = Buffer.concat([Buffer.from("\0\0\0\x14ftypqt  \0\0\0\0", "latin1"), Buffer.alloc(5 * 1024 * 1024, 7)]);
  const f = await call("POST", "reports/files", { token, data: { report: id, kind: "video", size: video.length } });
  assert.equal((await call("PUT", `reports/files/${f.id}?at=0`, { token: tok("a"), raw: video.subarray(0, 10) })).code, 404, "بلاغ غيري");
  for (let at = 0; at < video.length; ) at = (await call("PUT", `reports/files/${f.id}?at=${at}`, { token, raw: video.subarray(at, at + f.chunk) })).have;
  const bad = await call("POST", "reports/files", { token, data: { report: id, kind: "image", size: 20 } });
  assert.equal((await call("PUT", `reports/files/${bad.id}?at=0`, { token, raw: "<html>".padEnd(20) })).code, 400);
  assert.equal((await call("POST", "reports/files", { token, data: { report: id, kind: "video", size: 9e9 } })).code, 413);

  assert.equal((await call("GET", "admin/reports")).code, 401);
  assert.equal((await call("GET", `admin/media/${f.id}`)).code, 401);
  assert.equal((await call("POST", "admin/login", { data: { key: "wrong" } })).code, 403);
  const login = await call("POST", "admin/login", { data: { key: "test-admin-key" } });
  const headers = { cookie: login.res.headers.get("set-cookie").split(";")[0] };
  const { list } = await call("GET", "admin/reports?status=new", { headers });
  assert.equal(list[0].text, "الزر ما يشتغل");
  assert.equal(list[0].files.length, 1);
  const part = await call("GET", `admin/media/${f.id}`, { headers: { ...headers, range: "bytes=0-9" } });
  assert.equal(part.code, 206);
  assert.equal(part.res.headers.get("content-type"), "video/quicktime");
  assert.equal((await call("PATCH", `admin/reports/${id}`, { headers, data: { status: "done" } })).code, 403, "بدون ترويسة الحماية");
  await call("PATCH", `admin/reports/${id}`, { headers: { ...headers, "x-nawa": "1" }, data: { status: "done", reply: "انحلت" } });
  const mine = (await call("GET", "reports", { token })).list[0];
  assert.deepEqual([mine.status, mine.reply, mine.files], ["done", "انحلت", 1]);
});

function sock(path, hello) {
  const ws = new WebSocket(`ws://${base}${path}`);
  const c = { ws, room: null, me: null, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on("message", (d) => {
    const m = JSON.parse(d);
    if (m.t === "room") c.room = m.room;
    if (m.t === "me") c.me = m.me;
  });
  c.until = async (f) => {
    for (let i = 0; i < 300; i++) {
      if (f()) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`مهلة ${f}`);
  };
  return new Promise((ok) => ws.on("open", () => (c.send(hello), ok(c))));
}
async function xo(a, b) {
  for (const [c, i] of [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]]) {
    await c.until(() => c.room?.phase === "playing" && c.room.turn === c.room.you && c.room.view);
    c.send({ t: "act", a: { type: "put", i } });
    await c.until(() => c.room.view.b[i] != null);
  }
  await a.until(() => a.room.phase === "over");
}

test("الفوز على لاعب يضيف نقاطاً، والفوز على نفس الحساب لا يضيف", async () => {
  const a = await sock("/hub", { t: "hello", token: tok("p1"), device: tok("p1"), name: "فائز" });
  const b = await sock("/hub", { t: "hello", token: tok("p2"), device: tok("p2"), name: "خاسر" });
  a.send({ t: "quick", game: "xo" });
  await a.until(() => a.room);
  b.send({ t: "quick", game: "xo" });
  await xo(a, b);
  assert.deepEqual(a.room.over.points, { 0: 10 });
  await a.until(() => a.me.points === 10);
  assert.equal(b.me.points, 0);
  assert.ok(a.room.seats[1].av);
  // تبويبان لنفس الجهاز
  const c = await sock("/hub", { t: "hello", token: tok("tabA"), device: tok("p9"), name: "نفسه" });
  const d = await sock("/hub", { t: "hello", token: tok("tabB"), device: tok("p9") });
  c.send({ t: "quick", game: "xo" });
  await c.until(() => c.room);
  d.send({ t: "quick", game: "xo" });
  await xo(c, d);
  assert.deepEqual(c.room.over.points, {});
});

test("برق الحروف: نقاط مرة واحدة ومن المضيف فقط", async () => {
  const h = await sock("/ws", { t: "join", room: "insan-1", id: "H", device: tok("p1") });
  const g = await sock("/ws", { t: "join", room: "insan-1", id: "G", device: tok("p2") });
  await new Promise((r) => setTimeout(r, 50));
  const acc = store.byToken(tok("p2")).id;
  const fin = { t: "m", msg: { t: "state", d: { phase: "final", hostId: "H", winners: ["G"], rounds: [{ id: "r1" }, { id: "r2" }] } } };
  const RealNow = Date.now;
  Date.now = () => RealNow() + 120e3;
  try {
    g.send(fin); // ليس المضيف
    h.send(fin);
    h.send(fin);
    await new Promise((r) => setTimeout(r, 80));
  } finally {
    Date.now = RealNow;
  }
  assert.equal(store.points(acc), 30);
});

test("الشات: عام وخاص، وحظر وتبليغ ومنع من الإدارة", async () => {
  const join = async (x) => {
    const ws = new WebSocket(`ws://${base}/hub`);
    const c = { msgs: [], send: (m) => ws.send(JSON.stringify(m)) };
    ws.on("message", (d) => c.msgs.push(JSON.parse(d)));
    c.until = async (f) => {
      for (let k = 0; k < 150; k++) {
        const m = c.msgs.findLast(f);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error(`مهلة: ${f}`);
    };
    await new Promise((r) => ws.on("open", r));
    c.send({ t: "hello", token: tok(`tab-${x}`), device: tok(`ch-${x}`), name: x });
    c.id = (await c.until((m) => m.t === "me")).me.id;
    c.send({ t: "social", on: true });
    await c.until((m) => m.t === "all");
    return c;
  };
  const [a, b, z] = await Promise.all(["chA", "chB", "chC"].map(join));
  await a.until((m) => m.t === "people" && m.list.length >= 3);
  a.send({ t: "msg", text: "سلام <b>للجميع" });
  assert.equal((await b.until((m) => m.t === "msg")).m.text, "سلام b للجميع");
  // خاص: يصل للطرفين فقط، وغير المقروء يُحسب ثم يصفّر
  a.send({ t: "msg", to: b.id, text: "بيننا" });
  await b.until((m) => m.t === "msg" && m.m.text === "بيننا");
  await b.until((m) => m.t === "dms" && m.list[0]?.unread === 1);
  b.send({ t: "thread", with: a.id });
  assert.equal((await b.until((m) => m.t === "thread")).list.length, 1);
  assert.equal((await b.until((m) => m.t === "dms" && m.list[0]?.unread === 0)).list[0].text, "بيننا");
  z.send({ t: "thread", with: a.id });
  assert.equal((await z.until((m) => m.t === "thread")).list.length, 0);
  assert.ok(!z.msgs.some((m) => m.m?.text === "بيننا"));
  // روابط وأرقام
  for (const text of ["زوروا example.com", "رقمي ٠٥٥ ١٢٣ ٤٥٦٧"]) z.send({ t: "msg", text });
  await z.until((m) => m.t === "toast" && /الروابط/.test(m.text));
  // حظر
  b.send({ t: "block", id: a.id, on: true });
  await b.until((m) => m.t === "dms" && m.blocked.length === 1);
  a.send({ t: "msg", to: b.id, text: "ثانية" });
  await a.until((m) => m.t === "toast" && /ما تقدر/.test(m.text));
  // تبليغ ثم منع
  const id = (await z.until((m) => m.t === "msg")).m.id;
  z.send({ t: "flag", id });
  await z.until((m) => m.t === "toast" && m.kind === "success");
  const cookie = (await call("POST", "admin/login", { data: { key: "test-admin-key" } })).res.headers.get("set-cookie").split(";")[0];
  const rep = (await call("GET", "admin/reports", { headers: { cookie } })).list[0];
  assert.equal(rep.page, `chat:${a.id}`);
  await call("POST", `admin/players/${a.id}`, { data: { mute: true }, headers: { cookie, "x-nawa": "1" } });
  await b.until((m) => m.t === "all" && !m.list.some((x) => x.from === a.id));
  a.send({ t: "msg", text: "رجعت" });
  await a.until((m) => m.t === "toast" && /الإدارة/.test(m.text));
  assert.ok(!store.chatAll().some((x) => x.from === a.id));
});

test("الانتقال لنطاق جديد: الحساب يُقبل من العنوان القديم فقط", () => {
  const off = createMove({ to: "" });
  assert.equal(off.leave({}), false);
  assert.equal(off.arrive, null);
  const mv = createMove({ to: "https://new.test", from: "https://old.test" });
  const res = () => ({ writeHead(code, h) { Object.assign(this, { code, h }); }, end(b) { this.b = b; } });
  const get = (host, url = "/", h = {}) => mv.leave({ method: "GET", url, headers: { host, accept: "text/html", ...h } }, res());
  assert.equal(get("old.test", "/play/uno?r=123456"), true);
  assert.equal(get("new.test"), false);
  assert.equal(get("old.test", "/n/top"), false);
  assert.equal(get("old.test", "/.well-known/assetlinks.json"), false);
  assert.equal(get("old.test", "/", { accept: "*/*" }), false);
  assert.equal(get("old.test", "/", { cookie: "nawa_here=1" }), false);
  const arrive = (origin, go, data = { nawa_token: tok("mv"), insan_name: "</script>" }) => {
    const r = res();
    mv.arrive({ headers: { origin } }, r, new URLSearchParams({ data: JSON.stringify(data), go }).toString());
    return r.b;
  };
  assert.match(arrive("https://old.test", "/play/uno?r=123456"), new RegExp(tok("mv")));
  assert.match(arrive("https://old.test", "/play/uno?r=123456"), /go="\/play\/uno\?r=123456"/);
  assert.equal(arrive("https://old.test", "/").split("</script>").length, 2);
  for (const o of ["https://evil.test", "null", undefined]) assert.ok(!arrive(o, "/").includes(tok("mv")));
  for (const g of ["https://evil.test/", "//evil.test", "javascript:alert(1)", "http://["]) assert.match(arrive("https://old.test", g), /go="\/"/);
});
