import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { WebSocket } from "ws";
import { LOGIC } from "../games/index.mjs";
import { createHub } from "../server/hub.mjs";

let hub, server, url;
const SPEED = 0.02; // كل المهل أسرع 50 مرة
before(async () => {
  hub = createHub({ speed: SPEED });
  server = createServer();
  server.on("upgrade", (q, s, h) => hub.wss.handleUpgrade(q, s, h, (ws) => hub.wss.emit("connection", ws, q)));
  await new Promise((r) => server.listen(0, r));
  url = `ws://127.0.0.1:${server.address().port}`;
});
after(() => {
  for (const c of hub.wss.clients) c.terminate();
  hub.close();
  server.close();
});

let n = 0;
async function client(name, token = `token-${++n}-0123456789abcdef`) {
  const ws = new WebSocket(url);
  const c = { ws, token, msgs: [], room: null, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close() };
  const waiters = new Set();
  ws.on("message", (d) => {
    const m = JSON.parse(d);
    c.msgs.push(m);
    if (m.t === "room") c.room = m.room;
    if (m.t === "left") c.room = null;
    for (const w of waiters) w();
  });
  c.until = (f, what = "") =>
    new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error(`مهلة: ${name} ${what || f}`)), 5000);
      const w = () => {
        const v = f(c);
        if (!v) return;
        clearTimeout(t);
        waiters.delete(w);
        ok(v);
      };
      waiters.add(w);
      w();
    });
  c.got = (t) => c.until(() => c.msgs.find((m) => m.t === t), t);
  await new Promise((r) => ws.on("open", r));
  c.send({ t: "hello", token, name });
  await c.got("ready");
  return c;
}
const playing = (c) => c.until(() => c.room?.phase === "playing", "playing");

test("لاعبان عشوائيان يدخلان نفس الغرفة فوراً، والنتيجة تتراكم مع الإعادة", async () => {
  const a = await client("أحمد");
  const b = await client("سارة");
  a.send({ t: "quick", game: "xo" });
  await a.until(() => a.room);
  b.send({ t: "quick", game: "xo" });
  await Promise.all([playing(a), playing(b)]);
  assert.equal(a.room.code, b.room.code);
  assert.ok(!JSON.stringify(b.msgs).includes(a.token), "رمز اللاعب السري تسرّب");
  // دور غيري مرفوض
  b.send({ t: "act", a: { type: "put", i: 0 } });
  await b.got("toast");
  for (const [c, i] of [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]]) {
    await c.until(() => c.room.turn === c.room.you, "دوري");
    c.send({ t: "act", a: { type: "put", i } });
    await c.until(() => c.room.view.b[i] != null, "وضع");
  }
  await b.until(() => b.room.phase === "over");
  assert.deepEqual(b.room.over.winners, [0]);
  a.send({ t: "again" });
  await b.until(() => b.room.again.length === 1);
  b.send({ t: "again" });
  await b.until(() => b.room.phase === "playing" && b.room.round === 2);
  assert.equal(b.room.seats[0].wins, 1);
  assert.equal(b.room.turn, 1, "البداية تتبدل");
  // المغادرة = فوز الخصم
  a.send({ t: "leave" });
  await b.until(() => b.room.phase === "over");
  assert.deepEqual(b.room.over.winners, [1]);
  b.send({ t: "again" }); // لا خصم: لا تبدأ
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(b.room.phase, "over");
  a.close();
  b.close();
});

test("جماعية: تبدأ عند اكتمال العدد، أو بدء المنشئ مبكراً، أو انتهاء المؤقت", async () => {
  const cs = await Promise.all(["1", "2", "3"].map((x) => client(x)));
  const [a, b, c] = cs;
  a.send({ t: "quick", game: "uno", size: 3, wait: 300 });
  await a.until(() => a.room);
  assert.equal(a.room.size, 3);
  b.send({ t: "quick", game: "uno", size: 5, wait: 30 });
  await b.until(() => b.room);
  assert.equal(b.room.code, a.room.code);
  assert.equal(b.room.phase, "lobby");
  b.send({ t: "start" }); // ليس المنشئ
  c.send({ t: "quick", game: "uno" });
  await Promise.all(cs.map(playing));
  assert.equal(a.room.seats.length, 3);
  for (const x of cs) x.send({ t: "leave" });
  await Promise.all(cs.map((x) => x.until(() => !x.room)));

  a.send({ t: "open", game: "ludo", size: 4, wait: 300 });
  await a.until(() => a.room);
  a.send({ t: "start" });
  await a.until(() => a.msgs.some((m) => m.t === "toast" && /لاعبين/.test(m.text)));
  b.send({ t: "join", code: a.room.code });
  await a.until(() => a.room.seats.length === 2);
  a.send({ t: "start" });
  await Promise.all([playing(a), playing(b)]);
  for (const x of cs) x.send({ t: "leave" });
  await Promise.all([a, b].map((x) => x.until(() => !x.room)));

  a.send({ t: "open", game: "rummy", size: 4, wait: 30 });
  await a.until(() => a.room);
  b.send({ t: "quick", game: "rummy" });
  await Promise.all([playing(a), playing(b)]); // 30ث × 0.02
  assert.equal(a.room.seats.length, 2);
  cs.forEach((x) => x.close());
});

test("انتهى المؤقت بلا لاعبين: خيار الانتظار أو الإكمال مع الكمبيوتر", async () => {
  const a = await client("وحيد");
  a.send({ t: "open", game: "jackaroo", size: 4, wait: 30 });
  await a.until(() => a.room?.expired);
  a.send({ t: "wait" });
  await a.until(() => !a.room.expired && a.room.waitUntil);
  a.send({ t: "start", fill: true });
  await playing(a);
  assert.equal(a.room.seats.filter((x) => x.bot).length, 3);
  a.close();
});

test("برق الحروف: نفس المطابقة ثم تسليم لغرفة واحدة بمضيف واحد", async () => {
  const cs = await Promise.all(["س", "ص", "ع"].map((x) => client(x)));
  for (const c of cs) {
    c.send({ t: "quick", game: "barq", size: 3, wait: 300 });
    await c.until(() => c.room || c.msgs.some((m) => m.t === "handoff"));
  }
  const h = await Promise.all(cs.map((c) => c.got("handoff")));
  assert.equal(new Set(h.map((x) => x.code)).size, 1);
  assert.match(h[0].code, /^\d{5}$/);
  assert.equal(h.filter((x) => x.host).length, 1);
  cs.forEach((c) => c.close());
});

test("غرفة خاصة: دخول بالرمز، امتلاء، رمز خاطئ، انقطاع ورجوع", async () => {
  const [a, b, c] = await Promise.all(["أ", "ب", "ج"].map((x) => client(x)));
  a.send({ t: "create", kind: "private", game: "connect4" });
  await a.until(() => a.room);
  const code = a.room.code;
  c.send({ t: "join", code: "000000" });
  assert.match((await c.got("nojoin")).text, /ما لقينا/);
  b.send({ t: "join", code });
  await b.until(() => b.room);
  a.send({ t: "start" });
  await playing(b);
  c.msgs.length = 0;
  c.send({ t: "join", code });
  assert.match((await c.got("nojoin")).text, /بدأت/);
  a.send({ t: "act", a: { type: "drop", c: 3 } });
  await b.until(() => b.room.turn === 1);
  b.close();
  await a.until(() => a.room.seats[1].on === false);
  // انقطع: الكمبيوتر يكمل عنه، ولما يرجع يستلم مكانه
  await a.until(() => a.room.seats[1].auto && a.room.turn === 0, "takeover");
  const b2 = await client("ب", b.token);
  await b2.until(() => b2.room?.you === 1);
  b2.send({ t: "back" });
  await b2.until(() => !b2.room.seats[1].auto);
  a.close();
  b2.close();
  c.close();
});

test("مدخلات خبيثة لا توقف الخادم", async () => {
  let a = await client("هكر");
  for (const m of [null, 5, "x", [], { t: "__proto__" }, { t: "constructor" }, { t: "create", game: "constructor", kind: "bot" }, { t: "act", a: 1 }]) a.send(m);
  for (const game of Object.keys(LOGIC)) {
    a = await client("هكر"); // اتصال جديد حتى لا يوقفنا حد الرسائل
    a.send({ t: "create", kind: "bot", game, size: 1e9 });
    await a.until(() => a.room?.game === game);
    for (const x of [{}, { type: "play" }, { type: "play", table: [[["a"]], null, 5, [{}]] }, { type: "play", i: "constructor" }, { type: "move", i: -1 }, { type: "put", i: 1.5 }, { type: "discard", card: {} }, { type: "drop", c: "3" }])
      a.send({ t: "act", a: x });
    await new Promise((r) => setTimeout(r, 60));
  }
  a.ws.send("{bad json");
  const b = await client("سليم");
  assert.ok(b);
  a.close();
  b.close();
});

test("كل الألعاب ضد الكمبيوتر تنتهي عبر الخادم", async () => {
  await Promise.all(
    Object.keys(LOGIC).map(async (game) => {
      const a = await client(`لاعب ${game}`);
      const size = game === "xo" || game === "connect4" ? 2 : 3;
      a.send({ t: "create", kind: "bot", game, size, level: "easy" });
      await playing(a);
      // ينتظر حركات الكمبيوتر حتى يرجع الدور لي، ثم ألعب بحركة صحيحة من منطق اللعبة
      const room = hub.rooms.get(a.room.code);
      for (let k = 0; k < 12 && a.room.phase === "playing"; k++) {
        await a.until(() => a.room.phase !== "playing" || a.room.turn === a.room.you, `${game} دوري`);
        if (a.room.phase !== "playing") break;
        const id = a.msgs.length;
        a.send({ t: "act", a: LOGIC[game].bot(room.state, 0, "easy") });
        await a.until(() => a.msgs.length > id);
        assert.ok(!a.msgs.slice(id).some((m) => m.t === "toast" && m.kind === "error"), JSON.stringify(a.msgs.slice(id).filter((m) => m.t === "toast")));
      }
      a.close();
    }),
  );
});
