// خادم ألعاب نوى: Next.js + WebSocket في نفس العملية.
//   /ws   غرف «برق الحروف» (server/relay.mjs)
//   /n/   الحسابات والنقاط والبلاغات ولوحة الإدارة (server/api.mjs)
//   /hub  الغرف والمطابقة لباقي الألعاب (server/hub.mjs)
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import next from "next";
import { createApi } from "./server/api.mjs";
import { createHub } from "./server/hub.mjs";
import { createMove } from "./server/move.mjs";
import { autosave, dir, load, persistent } from "./server/persist.mjs";
import { createRelay } from "./server/relay.mjs";
import { createStore } from "./server/store.mjs";

const dev = process.argv.includes("--dev") || process.env.NODE_ENV === "development";
if (!dev && !process.env.NODE_ENV) process.env.NODE_ENV = "production";
const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOST || "0.0.0.0";

const app = next({ dev });
const handle = app.getRequestHandler();

const store = createStore(dir);
const relay = createRelay({ store, onScore: (acc) => hub.refresh(acc) });
// HUB_SPEED للاختبار فقط: 0.05 يسرّع المهل 20 مرة
const hub = createHub({ relayHas: relay.has, saved: load(), store, speed: Number(process.env.HUB_SPEED) || 1 });
autosave(hub);
const move = createMove({ to: process.env.NEW_SITE, from: process.env.OLD_SITE });
const api = createApi({ store, arrive: move.arrive, hub, adminKey: process.env.ADMIN_KEY, mediaMax: (Number(process.env.MEDIA_MAX_MB) || 2048) * 1024 * 1024 });
const sockets = { "/ws": relay.wss, "/hub": hub.wss };

for (const wss of Object.values(sockets))
  wss.on("connection", (ws) => {
    ws.alive = true;
    ws.on("pong", () => (ws.alive = true));
  });

// نبضة كل 20 ثانية: تبقي الاتصال حياً خلف البروكسي وتطرد الاتصالات الميتة
setInterval(() => {
  for (const wss of Object.values(sockets))
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
}, 20000).unref();

await app.prepare();
const upgrade = app.getUpgradeHandler();

/** يثبت للمتجرين أن روابط هذا الموقع تخص التطبيق، فتُفتح دعوات الغرف داخله. القيم من README مجلد mobile */
const APP_ID = "com.nawagames.app";
const prints = (process.env.ANDROID_CERT_SHA256 || "").split(/[\s,]+/).filter(Boolean);
const team = process.env.APPLE_TEAM_ID;
const PATHS = ["/play/*", "/barq", "/settings"];
const WELL_KNOWN = {
  ...(prints.length && { "/.well-known/assetlinks.json": [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: APP_ID, sha256_cert_fingerprints: prints } }] }),
  ...(team && { "/.well-known/apple-app-site-association": { applinks: { details: [{ appIDs: [`${team}.${APP_ID}`], components: PATHS.map((p) => ({ "/": p })) }] } } }),
};

/** Next يطلب من شبكة التوزيع حفظ الصفحات سنة، فتبقى النسخة القديمة بعد كل نشر. نطلب التأكد من الخادم كل مرة */
function fresh(res) {
  const set = res.setHeader;
  res.setHeader = function (k, v) {
    return set.call(this, k, k.toLowerCase() === "cache-control" && /s-maxage/.test(String(v)) ? "private, no-cache" : v);
  };
}

/** صفحة قديمة محفوظة تطلب ملفاً من نسخة سابقة: نحدّثها مرة واحدة. الكوكي يجعل شبكة التوزيع تتجاوز النسخة المحفوظة */
const HEAL = 'if(!/nawa_fresh=1/.test(document.cookie)){document.cookie="nawa_fresh=1;path=/;max-age=600;samesite=lax";if(/nawa_fresh=1/.test(document.cookie))location.reload()}';
function stale(url) {
  const m = /^\/_next\/static\/((?:[\w~-]+\/)*[\w.~-]+\.js)(?:\?|$)/.exec(url);
  return !!m && !existsSync(`.next/static/${m[1]}`);
}

/** صفحات التطبيق داخل الجوال، فتطلب الخادم من أصل مختلف. الهوية برمز في الطلب لا بالكوكي، فلا يُسمح بالكوكي هنا */
const APP_ORIGINS = new Set(["https://localhost", "capacitor://localhost", ...(process.env.NAWA_TEST_ORIGIN ? [process.env.NAWA_TEST_ORIGIN] : [])]);
function cors(req, res) {
  if (!APP_ORIGINS.has(req.headers.origin) || !/^\/(n|api)\//.test(req.url)) return false;
  res.setHeader("access-control-allow-origin", req.headers.origin);
  res.setHeader("vary", "origin");
  if (req.method !== "OPTIONS") return false;
  res.writeHead(204, { "access-control-allow-methods": "GET, POST, PUT, DELETE", "access-control-allow-headers": "authorization, content-type, x-nawa", "access-control-max-age": "86400" });
  res.end();
  return true;
}

const server = createServer((req, res) => {
  if (cors(req, res) || move.leave(req, res)) return;
  if (req.url === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end(persistent ? "ok storage=volume" : "ok storage=temporary");
    return;
  }
  if (Object.hasOwn(WELL_KNOWN, req.url)) {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "max-age=3600" });
    res.end(JSON.stringify(WELL_KNOWN[req.url]));
    return;
  }
  if (req.url.startsWith("/n/")) return void api.handle(req, res);
  if (!dev && !req.url.startsWith("/_next/static/")) fresh(res);
  else if (!dev && stale(req.url)) {
    res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" });
    res.end(HEAL);
    return;
  }
  handle(req, res);
});

server.on("upgrade", (req, socket, head) => {
  const path = (req.url || "").split("?")[0];
  const wss = Object.hasOwn(sockets, path) ? sockets[path] : null;
  if (wss) wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  else upgrade(req, socket, head);
});

server.listen(port, hostname, () => {
  console.log(`> جاهز على http://${hostname}:${port} (${dev ? "development" : "production"})`);
});
