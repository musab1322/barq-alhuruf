// غرف «برق الحروف»: الخادم يمرّر الرسائل (Broadcast) وقائمة المتصلين (Presence) فقط، وحالة اللعبة عند المضيف في المتصفح.
import { WebSocketServer } from "ws";
import { PER_EXTRA_PLAYER, WIN_POINTS } from "../games/points.mjs";

export function createRelay({ store = null, onScore = () => {} } = {}) {
  /** ألعاب احتُسبت نقاطها: معرّف أول جولة */
  const counted = new Map();
  /** المضيف يعلن الفائزين عند نهاية اللعبة. نحسبها مرة واحدة، بين حسابين مختلفين على الأقل، وبعد لعب فعلي */
  function score(ws, d) {
    if (!store || d?.phase !== "final" || d.hostId !== ws.id || !Array.isArray(d.winners) || !Array.isArray(d.rounds) || d.rounds.length < 2) return;
    const game = `${ws.room}:${d.rounds[0]?.id}`;
    const members = rooms.get(ws.room);
    if (counted.has(game) || !members || Date.now() - members.at < 60e3) return;
    counted.set(game, Date.now());
    for (const [k, at] of counted) if (Date.now() - at > 6 * 3600e3) counted.delete(k);
    const acc = (id) => store.byToken([...(members.get(id) || [])][0]?.device)?.id;
    const all = new Set([...members.keys()].map(acc).filter(Boolean));
    for (const id of new Set(d.winners.slice(0, 3))) {
      const a = acc(id);
      if (!a || all.size < 2) continue;
      const pts = store.addScore(a, "barq", "private", WIN_POINTS.barq + PER_EXTRA_PLAYER * (Math.min(all.size, 12) - 2));
      if (pts) onScore(a);
    }
  }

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
        if (typeof m.device === "string") ws.device = m.device;
        if (!rooms.has(room)) rooms.set(room, Object.assign(new Map(), { at: Date.now() }));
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
        if (m.msg?.t === "state") score(ws, m.msg.d);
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
