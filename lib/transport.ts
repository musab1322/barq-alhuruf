"use client";
import { session } from "./nawa/account";
import type { Msg } from "./types";

/**
 * طبقة الاتصال اللحظي.
 * - الإنتاج: WebSocket إلى خادم اللعبة نفسه (server.mjs) على المسار /ws: بث الرسائل + قائمة المتصلين.
 * - التجربة المحلية (?local=1): BroadcastChannel بين تبويبات نفس المتصفح.
 */

export interface Transport {
  send(msg: Msg): void;
  close(): void;
}

export interface Handlers {
  onMsg(msg: Msg, from: string): void;
  onPresence(ids: string[]): void;
  onReady(): void;
  onReconnect?(): void;
  onStatus?(s: string): void;
}

/** عنوان خادم الغرف. افتراضياً نفس الموقع على المسار /ws (الخادم في server.mjs). */
function wsUrl(): string {
  const env = process.env.NEXT_PUBLIC_WS_URL;
  if (env) return env;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}

export function connect(room: string, myId: string, h: Handlers, local: boolean): Transport {
  if (local) return localTransport(room, myId, h);

  let ws: WebSocket | null = null;
  let closed = false;
  let ready = false;
  let joined = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const queue: string[] = [];

  const open = () => {
    if (closed) return;
    const sock = new WebSocket(wsUrl());
    ws = sock;
    joined = false;
    sock.onopen = async () => {
      const { token } = await session();
      if (sock.readyState === 1) sock.send(JSON.stringify({ t: "join", room: `insan-${room}`, id: myId, device: token }));
    };
    sock.onmessage = (e) => {
      let m: { t: string; msg?: Msg; from?: string; ids?: string[] };
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.t === "ready") {
        attempt = 0;
        joined = true;
        h.onStatus?.("SUBSCRIBED");
        while (queue.length) sock.send(queue.shift()!);
        if (!ready) {
          ready = true;
          h.onReady();
        } else h.onReconnect?.();
      } else if (m.t === "presence" && m.ids) {
        const ids = [...m.ids];
        if (!ids.includes(myId)) ids.push(myId);
        h.onPresence(ids);
      } else if (m.t === "m" && m.msg) h.onMsg(m.msg, m.from || "");
    };
    sock.onclose = () => {
      if (ws === sock) {
        ws = null;
        joined = false;
      }
      if (closed) return;
      h.onStatus?.(attempt >= 1 ? "CHANNEL_ERROR" : "CLOSED");
      const delay = Math.min(8000, 500 * 2 ** attempt++);
      timer = setTimeout(open, delay);
    };
    sock.onerror = () => sock.close();
  };

  // ارجع للاتصال فوراً لما يرجع الجوال من الخلفية أو يرجع النت
  const wake = () => {
    if (closed || (ws && ws.readyState <= 1)) return;
    if (timer) clearTimeout(timer);
    attempt = 0;
    open();
  };
  const onVis = () => document.visibilityState === "visible" && wake();
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", onVis);

  open();
  return {
    send(msg) {
      const data = JSON.stringify({ t: "m", msg });
      if (ws && joined && ws.readyState === 1) ws.send(data);
      else if (queue.length < 50) queue.push(data);
    },
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", onVis);
      ws?.close();
    },
  };
}

function localTransport(room: string, myId: string, h: Handlers): Transport {
  const bc = new BroadcastChannel(`insan-${room}`);
  const seen: Record<string, number> = {};
  const emit = () => {
    const now = Date.now();
    const ids = Object.keys(seen).filter((k) => now - seen[k] < 3500);
    ids.push(myId);
    h.onPresence(ids);
  };
  bc.onmessage = (e) => {
    const m = e.data;
    if (m.ping) {
      const isNew = !seen[m.from];
      seen[m.from] = Date.now();
      if (isNew) emit();
      return;
    }
    h.onMsg(m.msg, m.from);
  };
  const ping = () => bc.postMessage({ ping: true, from: myId });
  const iv = setInterval(() => {
    ping();
    emit();
  }, 1000);
  ping();
  setTimeout(() => h.onReady(), 50);
  return {
    send(msg) {
      bc.postMessage({ msg, from: myId });
    },
    close() {
      clearInterval(iv);
      bc.close();
    },
  };
}
