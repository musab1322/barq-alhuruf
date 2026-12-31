// غرف «برق الحروف»: الخادم يمرّر الرسائل (Broadcast) وقائمة المتصلين (Presence) فقط، وحالة اللعبة عند المضيف في المتصفح.
import { WebSocketServer } from "ws";

export function createRelay() {
  /** @type {Map<string, Map<string, Set<import("ws").WebSocket>>>} room -> playerId -> sockets */
  const rooms = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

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

  wss.on("connection", (ws) => {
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

  return { wss, has: (code) => rooms.has(`insan-${code}`) };
}
