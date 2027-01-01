// واجهة HTTP تحت /n/: الجلسة، الحساب، المتصدرون، البلاغات، ولوحة الإدارة.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { appendFile, open, stat, writeFile } from "node:fs/promises";
import { PERIODS } from "../games/points.mjs";
import { cleanName, newId, validToken } from "./store.mjs";

const MB = 1024 * 1024;
export const LIMITS = { chunk: MB, image: 8 * MB, video: 80 * MB, files: 3, text: 2000 };
/** أقدم نسخة تطبيق تفهم هذا الخادم (APP_VERSION في mobile/build.mjs). ارفعه فقط إذا كسرت التوافق */
const MIN_APP = 1;
const STATUSES = ["new", "doing", "done"];
const YEAR = 400 * 24 * 3600;

class HttpError extends Error {
  constructor(code, msg) {
    super(msg);
    this.code = code;
  }
}
const fail = (code, msg) => {
  throw new HttpError(code, msg);
};

/** نوع الملف من بدايته، لا من اسمه */
export function sniff(b) {
  const s = b.toString("latin1", 0, 16);
  if (s.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (s.startsWith("\x89PNG\r\n")) return "image/png";
  if (s.startsWith("GIF8")) return "image/gif";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp";
  if (s.slice(4, 8) === "ftyp") {
    const brand = s.slice(8, 12);
    if (/^(heic|heix|mif1|avif)/.test(brand)) return null;
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  if (s.startsWith("\x1a\x45\xdf\xa3")) return "video/webm";
  return null;
}

async function body(req, max) {
  if (Number(req.headers["content-length"]) > max) fail(413, "الملف أكبر من المسموح");
  const parts = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > max) fail(413, "الملف أكبر من المسموح");
    parts.push(c);
  }
  return Buffer.concat(parts);
}
async function json(req) {
  try {
    const v = JSON.parse((await body(req, 32 * 1024)).toString() || "{}");
    if (v && typeof v === "object") return v;
  } catch (e) {
    if (e instanceof HttpError) throw e;
  }
  fail(400, "طلب غير صحيح");
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || "").split(/;\s*/).map((x) => x.split("=")).filter((x) => x.length === 2));

export function createApi({ store, hub, arrive, adminKey = "", mediaMax = 2048 * MB }) {
  // حدود بسيطة في الذاكرة لكل عنوان، وحد عام يحمي من تغيير العنوان
  const hits = new Map();
  const limit = (key, max, ms) => {
    const now = Date.now();
    const a = (hits.get(key) || []).filter((t) => now - t < ms);
    if (a.length >= max) fail(429, "محاولات كثيرة، انتظر قليلاً ثم حاول");
    a.push(now);
    hits.set(key, a);
  };
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, a] of hits) if (now - a[a.length - 1] > 3600e3) hits.delete(k);
    store.sweep();
  }, 600e3);
  timer.unref();
  const ip = (req) => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(",")[0].trim();
  const secure = (req) => (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "");

  const pass = adminKey.length >= 8 ? adminKey : null;
  const stamp = pass && createHmac("sha256", pass).update("nawa-admin").digest("hex");
  const same = (a, b) => {
    const k = randomBytes(16);
    const h = (x) => createHmac("sha256", k).update(String(x)).digest();
    return timingSafeEqual(h(a), h(b));
  };
  const isAdmin = (req) => !!stamp && same(cookies(req).nawa_admin || "", stamp);

  const tokenOf = (req) => (req.headers.authorization || "").replace(/^Bearer /, "");
  const need = (req) => store.byToken(tokenOf(req)) || fail(401, "اكتب اسمك أولاً");
  const full = (a) => a && { ...a, points: store.points(a.id) };

  async function media(req, res, path, mime, cache) {
    const st = await stat(path).catch(() => fail(404, "غير موجود"));
    const h = { "content-type": mime, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": cache, "accept-ranges": "bytes" };
    // سفاري لا يشغل الفيديو بدون Range
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (m && (m[1] || m[2])) {
      const start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]);
      const end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start > end) {
        res.writeHead(416, { "content-range": `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, { ...h, "content-range": `bytes ${start}-${end}/${st.size}`, "content-length": end - start + 1 });
      return createReadStream(path, { start, end }).on("error", () => res.destroy()).pipe(res);
    }
    res.writeHead(200, { ...h, "content-length": st.size });
    createReadStream(path).on("error", () => res.destroy()).pipe(res);
  }

  const busy = new Set(); // ملفات يُكتب فيها الآن
  const routes = {
    /** يعيد هوية الجهاز. الكوكي يحفظها إذا مسح المتصفح التخزين المحلي (سفاري يمسحه بعد أسبوع بلا زيارة) */
    "POST session": async (req, res) => {
      const b = await json(req);
      const saved = cookies(req).nawa_dev;
      const token = validToken(b.token) ? b.token : validToken(saved) ? saved : randomBytes(24).toString("base64url");
      // nawa_fresh: أي كوكي على الصفحات يجعل شبكة التوزيع تتجاوز النسخ القديمة التي حفظتها قبل إصلاح server.mjs
      res.setHeader("set-cookie", [`nawa_dev=${token}; Path=/n/; Max-Age=${YEAR}; HttpOnly; SameSite=Lax${secure(req)}`, `nawa_fresh=1; Path=/; Max-Age=${YEAR}; SameSite=Lax${secure(req)}`]);
      const admin = isAdmin(req);
      return { old: Number(b.app) < MIN_APP || undefined, token, me: full(store.byToken(token)) || null, admin, adminNew: admin ? store.reportCounts().new || 0 : 0 };
    },
    "POST profile": async (req) => {
      const b = await json(req);
      const token = tokenOf(req);
      if (!validToken(token)) fail(401, "أعد تحميل الصفحة");
      const name = b.name === undefined ? null : cleanName(b.name);
      if (name !== null && !name) fail(400, "اكتب اسماً");
      let a = store.byToken(token);
      if (!a) {
        if (!name) fail(400, "اكتب اسماً");
        limit(`new:${ip(req)}`, 30, 3600e3);
        a = store.ensure(token, name);
        hub.relink(token, a.id);
      } else if (name) store.setName(a.id, name);
      if (b.avatar !== undefined) {
        if (!/^p:([0-9]|1[01])$/.test(b.avatar)) fail(400, "صورة غير معروفة");
        store.setAvatar(a.id, b.avatar);
      }
      hub.refresh(a.id);
      return { me: full(store.account(a.id)) };
    },
    /** لاعب وصل من النطاق القديم (server/move.mjs) */
    "POST arrive": async (req, res) => (arrive ? arrive(req, res, (await body(req, 256 * 1024)).toString()) : fail(404, "غير موجود")),
    "DELETE profile": async (req, res) => {
      const a = need(req);
      store.remove(a.id);
      hub.forget(a.id);
      res.setHeader("set-cookie", `nawa_dev=; Path=/n/; Max-Age=0; HttpOnly; SameSite=Lax${secure(req)}`);
      return { ok: true };
    },
    "POST avatar": async (req) => {
      const a = need(req);
      limit(`av:${a.id}`, 15, 3600e3);
      const img = await body(req, 400 * 1024);
      const mime = sniff(img);
      if (!["image/jpeg", "image/webp", "image/png"].includes(mime)) fail(400, "اختر صورة صحيحة");
      const av = `u:${newId()}.${mime.slice(6)}`;
      await writeFile(store.avatarPath(av), img);
      store.setAvatar(a.id, av);
      hub.refresh(a.id);
      return { me: full(store.account(a.id)) };
    },
    "GET avatar/:id": async (req, res, id) => {
      const m = /^[\w-]+\.(jpeg|webp|png)$/.exec(id) || fail(404, "غير موجود");
      return media(req, res, store.avatarPath(`u:${id}`), `image/${m[1]}`, "public, max-age=3600");
    },
    "GET top": async (req, _res, _id, url) => {
      const p = url.searchParams.get("period");
      return store.top(PERIODS.includes(p) ? p : "all", store.byToken(tokenOf(req))?.id);
    },

    "POST move": async (req) => store.moveCode(need(req).id),
    "POST move/use": async (req) => {
      limit(`mv:${ip(req)}`, 10, 600e3);
      limit("mv", 300, 600e3);
      const b = await json(req);
      const token = tokenOf(req);
      if (!validToken(token)) fail(401, "أعد تحميل الصفحة");
      const a = store.useMove(token, String(b.code || "").replace(/\D/g, "")) || fail(400, "الرمز غير صحيح أو انتهت مدته");
      hub.relink(token, a.id, a.old);
      return { me: full(store.account(a.id)) };
    },

    "GET reports": async (req) => {
      const a = store.byToken(tokenOf(req));
      return { list: a ? store.myReports(a.id) : [] };
    },
    "POST reports": async (req) => {
      const b = await json(req);
      const text = String(b.text || "").replace(/\0/g, "").trim().slice(0, LIMITS.text);
      if (text.length < 3) fail(400, "اكتب وصفاً قصيراً");
      limit(`rp:${ip(req)}`, 8, 3600e3);
      limit("rp", 200, 3600e3);
      const token = tokenOf(req);
      const a = validToken(token) ? store.ensure(token, b.name) : fail(401, "أعد تحميل الصفحة");
      hub.relink(token, a.id);
      const id = store.addReport({ account: a.id, name: a.name, type: b.type === "idea" ? "idea" : "bug", text, page: String(b.page || "").slice(0, 200), agent: String(req.headers["user-agent"] || "").slice(0, 300) });
      return { id };
    },
    /** فتح ملف جديد لبلاغي. ثم يُرسل المحتوى أجزاءً لأن حماية الاستضافة ترفض الطلبات الكبيرة */
    "POST reports/files": async (req) => {
      const a = need(req);
      const b = await json(req);
      const r = store.report(Number(b.report) || 0);
      if (!r || r.account !== a.id || Date.now() - r.at > 3600e3) fail(404, "البلاغ غير موجود");
      const kind = b.kind === "video" ? "video" : "image";
      const size = Math.floor(Number(b.size));
      if (!(size > 0 && size <= LIMITS[kind])) fail(413, "الملف أكبر من المسموح");
      if (store.fileCount(r.id) >= LIMITS.files) fail(400, "3 ملفات كحد أقصى");
      if (store.mediaBytes() + size > mediaMax) fail(507, "مساحة المرفقات ممتلئة، أرسل النص بدون مرفق");
      const id = newId(15);
      await writeFile(store.filePath(id), "");
      store.addFile(id, r.id, kind, size);
      return { id, chunk: LIMITS.chunk };
    },
    "PUT reports/files/:id": async (req, _res, id, url) => {
      const a = need(req);
      const f = store.file(id);
      if (!f || f.done || store.report(f.report)?.account !== a.id) fail(404, "البلاغ غير موجود");
      if (busy.has(id)) fail(409, "جاري الرفع");
      busy.add(id);
      try {
        const have = (await stat(store.filePath(id))).size;
        // إعادة إرسال جزء وصل من قبل: نجيب بالموضع الصحيح
        if (Number(url.searchParams.get("at")) !== have) return { have };
        const part = await body(req, LIMITS.chunk);
        if (!part.length || have + part.length > f.size) fail(413, "الملف أكبر من المسموح");
        if (!have && !sniff(part)?.startsWith(f.mime)) {
          store.dropFile(id);
          fail(400, "نوع الملف غير مدعوم");
        }
        await appendFile(store.filePath(id), part);
        const now = have + part.length;
        if (now === f.size) {
          const h = await open(store.filePath(id));
          const head = Buffer.alloc(16);
          await h.read(head, 0, 16, 0);
          await h.close();
          store.fileDone(id, sniff(head));
        }
        return { have: now };
      } finally {
        busy.delete(id);
      }
    },

    // ---------- لوحة صاحب الموقع ----------
    "POST admin/login": async (req, res) => {
      if (!pass) fail(503, "لوحة الإدارة غير مفعلة: أضف المتغير ADMIN_KEY (8 أحرف أو أكثر) في الاستضافة ثم أعد النشر");
      limit(`ad:${ip(req)}`, 6, 600e3);
      limit("ad", 60, 600e3);
      const b = await json(req);
      if (!same(b.key || "", pass)) fail(403, "كلمة المرور غير صحيحة");
      res.setHeader("set-cookie", `nawa_admin=${stamp}; Path=/n/; Max-Age=${90 * 24 * 3600}; HttpOnly; SameSite=Strict${secure(req)}`);
      return { ok: true };
    },
    "POST admin/logout": async (req, res) => {
      res.setHeader("set-cookie", "nawa_admin=; Path=/n/; Max-Age=0; HttpOnly; SameSite=Strict");
      return { ok: true };
    },
    "GET admin/reports": async (_q, _r, _i, url) => ({ list: store.reports(url.searchParams.get("status") || "all"), counts: store.reportCounts() }),
    "PATCH admin/reports/:id": async (req, _res, id) => {
      const b = await json(req);
      const r = store.report(Number(id)) || fail(404, "البلاغ غير موجود");
      store.updateReport(r.id, STATUSES.includes(b.status) ? b.status : r.status, typeof b.reply === "string" ? b.reply.trim().slice(0, 1000) : r.reply);
      return { ok: true };
    },
    "DELETE admin/reports/:id": async (_q, _r, id) => {
      store.deleteReport(Number(id));
      return { ok: true };
    },
    "GET admin/media/:id": async (req, res, id) => {
      const f = store.file(id);
      if (!f?.done) fail(404, "غير موجود");
      return media(req, res, store.filePath(f.id), f.mime, "private, max-age=3600");
    },
    "GET admin/players": async (_q, _r, _i, url) => ({ list: store.players(cleanName(url.searchParams.get("q"))) }),
    /** تصفير اسم أو صورة غير لائقة */
    "POST admin/players/:id": async (req, _res, id) => {
      const b = await json(req);
      if (!store.account(id)) fail(404, "غير موجود");
      if (b.reset === "avatar") store.setAvatar(id, "p:0");
      if (b.reset === "name") store.setName(id, "لاعب");
      if (typeof b.mute === "boolean") {
        store.mute(id, b.mute);
        hub.reloadChat();
      }
      hub.refresh(id);
      return { ok: true };
    },
  };
  const ID_ROUTES = /^(avatar|reports\/files|admin\/reports|admin\/media|admin\/players)\/([\w.-]+)$/;

  async function handle(req, res) {
    const url = new URL(req.url, "http://x");
    const path = url.pathname.slice(3);
    const m = ID_ROUTES.exec(path);
    const key = `${req.method} ${m ? `${m[1]}/:id` : path}`;
    try {
      const f = Object.hasOwn(routes, key) ? routes[key] : fail(404, "غير موجود");
      if (path.startsWith("admin/") && !/^admin\/log(in|out)$/.test(path)) {
        if (!isAdmin(req)) fail(401, "سجّل الدخول");
        if (req.method !== "GET" && req.headers["x-nawa"] !== "1") fail(403, "طلب غير صحيح");
      }
      const out = await f(req, res, m?.[2], url);
      if (res.headersSent || res.writableEnded) return;
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(out));
    } catch (e) {
      if (!(e instanceof HttpError)) console.error("api", key, e);
      if (res.headersSent) return res.destroy();
      res.writeHead(e.code >= 400 ? e.code : 500, { "content-type": "application/json", "cache-control": "no-store", connection: "close" });
      res.end(JSON.stringify({ error: e instanceof HttpError ? e.message : "حدث خطأ، حاول مرة ثانية" }));
    }
  }
  return { handle, close: () => clearInterval(timer) };
}
