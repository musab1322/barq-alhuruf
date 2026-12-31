// خادم ألعاب نوى: Next.js + WebSocket في نفس العملية.
//   /ws   غرف «برق الحروف» (server/relay.mjs)
//   /hub  الغرف والمطابقة لباقي الألعاب (server/hub.mjs)
import { createServer } from "node:http";
import next from "next";
import { createHub } from "./server/hub.mjs";
import { autosave, load } from "./server/persist.mjs";
import { createRelay } from "./server/relay.mjs";

const dev = process.argv.includes("--dev") || process.env.NODE_ENV === "development";
if (!dev && !process.env.NODE_ENV) process.env.NODE_ENV = "production";
const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOST || "0.0.0.0";

const app = next({ dev });
const handle = app.getRequestHandler();

const relay = createRelay();
// HUB_SPEED للاختبار فقط: 0.05 يسرّع المهل 20 مرة
const hub = createHub({ relayHas: relay.has, saved: load(), speed: Number(process.env.HUB_SPEED) || 1 });
autosave(hub);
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
    res.end("ok");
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
