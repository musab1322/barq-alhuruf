// خادم اللعبة: Next.js + WebSocket للغرف في نفس العملية (بديل Supabase Realtime).
// كل غرفة = مجموعة اتصالات. الخادم يمرّر الرسائل (Broadcast) ويرسل قائمة المتصلين (Presence).
// لا توجد قاعدة بيانات: حالة اللعبة عند المضيف في المتصفح كما كانت.
import { createServer } from "node:http";
import next from "next";
import { WebSocketServer } from "ws";

const dev = process.argv.includes("--dev") || process.env.NODE_ENV === "development";
if (!dev && !process.env.NODE_ENV) process.env.NODE_ENV = "production";
const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOST || "0.0.0.0";
const MAX_MSG = 64 * 1024;

const app = next({ dev });
const handle = app.getRequestHandler();

/** @type {Map<string, Map<string, Set<import("ws").WebSocket>>>} room -> playerId -> sockets */
const rooms = new Map();

function presence(room) {
  const members = rooms.get(room);
  if (!members) return;
  const data = JSON.stringify({ t: "presence", ids: [...members.keys()] });
  for (const socks of members.values()) for (const s of socks) if (s.readyState === 1) s.send(data);
}

function leave(ws) {
  const { room, id } = ws;
  if (!room) return;
  const members = rooms.get(room);
  const socks = members?.get(id);
  if (!socks) return;
  socks.delete(ws);
  if (socks.size === 0) members.delete(id);
  if (members.size === 0) rooms.delete(room);
  else presence(room);
}

const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG });

wss.on("connection", (ws) => {
  ws.alive = true;
  ws.on("pong", () => (ws.alive = true));
  ws.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (m.t === "join" && typeof m.room === "string" && typeof m.id === "string" && !ws.room) {
      const room = m.room.slice(0, 80);
      const id = m.id.slice(0, 80);
      ws.room = room;
      ws.id = id;
      if (!rooms.has(room)) rooms.set(room, new Map());
      const members = rooms.get(room);
      if (!members.has(id)) members.set(id, new Set());
      members.get(id).add(ws);
      ws.send(JSON.stringify({ t: "ready" }));
      presence(room);
      return;
    }
    if (m.t === "m" && ws.room) {
      const members = rooms.get(ws.room);
      if (!members) return;
      const data = JSON.stringify({ t: "m", msg: m.msg, from: ws.id });
      for (const [pid, socks] of members)
        if (pid !== ws.id) for (const s of socks) if (s.readyState === 1) s.send(data);
    }
  });
  ws.on("close", () => leave(ws));
  ws.on("error", () => leave(ws));
});

// نبضة كل 20 ثانية: تبقي الاتصال حياً خلف البروكسي وتطرد الاتصالات الميتة
setInterval(() => {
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
  if (path === "/ws") wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  else upgrade(req, socket, head);
});

server.listen(port, hostname, () => {
  console.log(`> جاهز على http://${hostname}:${port} (${dev ? "development" : "production"})`);
});
