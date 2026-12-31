// خادم ألعاب نوى: Next.js + WebSocket في نفس العملية.
//   /ws   غرف «برق الحروف» (server/relay.mjs)
//   /n/   الحسابات والنقاط والبلاغات ولوحة الإدارة (server/api.mjs)
//   /hub  الغرف والمطابقة لباقي الألعاب (server/hub.mjs)
import { createServer } from "node:http";
import next from "next";
import { createApi } from "./server/api.mjs";
import { createHub } from "./server/hub.mjs";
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
const api = createApi({ store, hub, adminKey: process.env.ADMIN_KEY, mediaMax: (Number(process.env.MEDIA_MAX_MB) || 2048) * 1024 * 1024 });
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

const server = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end(persistent ? "ok storage=volume" : "ok storage=temporary");
    return;
  }
  if (req.url.startsWith("/n/")) return void api.handle(req, res);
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
