"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { sounds } from "@/lib/sound";
import { type Me, remember, session } from "./account";
import { t } from "./i18n";
import type { GameId, LobbyInfo, Room } from "./types";

/** اتصال واحد بالخادم (/hub) لكل صفحات المنصة. الواجهة تعرض آخر حالة وصلت وترسل الأوامر فقط. */

export interface ToastItem {
  id: number;
  text: string;
  kind: "info" | "success" | "error";
}
export interface Snapshot {
  status: "connecting" | "ready" | "offline";
  name: string;
  me: Me | null;
  /** صاحب الموقع مسجّل دخوله على هذا الجهاز، وعدد البلاغات الجديدة */
  admin: boolean;
  adminNew: number;
  room: Room | null;
  lobby: LobbyInfo | null;
  toasts: ToastItem[];
  /** سبب رفض الدخول لغرفة */
  joinError: string | null;
  phrases: string[];
  /** فرق ساعة الخادم عن الجهاز */
  offset: number;
}

const randomToken = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};
const read = (s: "localStorage" | "sessionStorage", k: string) => {
  try {
    return window[s].getItem(k) || "";
  } catch {
    return "";
  }
};
const write = (s: "localStorage" | "sessionStorage", k: string, v: string) => {
  try {
    window[s].setItem(k, v);
  } catch {}
};

/** نفس الهوية لكل الجهاز، إلا إذا فتح تبويباً ثانياً فيكون لاعباً مستقلاً */
async function claimToken(device: string): Promise<string> {
  const hold = (id: string) =>
    new Promise<boolean>((ok) => {
      navigator.locks.request(`nawa-${id}`, { ifAvailable: true }, (lock) => {
        ok(!!lock);
        return lock ? new Promise(() => {}) : undefined; // يبقى محجوزاً حتى يُغلق التبويب
      });
    });
  const mine = read("sessionStorage", "nawa_token") || device;
  if (!navigator.locks) return mine;
  for (let k = 0; k < 3; k++) {
    if (await hold(mine)) {
      write("sessionStorage", "nawa_token", mine);
      return mine;
    }
    await new Promise((r) => setTimeout(r, 150)); // التحديث السريع: الصفحة السابقة لم تترك القفل بعد
  }
  const other = randomToken();
  await hold(other);
  write("sessionStorage", "nawa_token", other);
  return other;
}

class Client {
  snap: Snapshot = { status: "connecting", name: "", me: null, admin: false, adminNew: 0, room: null, lobby: null, toasts: [], joinError: null, phrases: [], offset: 0 };
  private subs = new Set<() => void>();
  private ws: WebSocket | null = null;
  private token = "";
  private device = "";
  private queue: object[] = [];
  private attempt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private wantLobby = false;

  constructor() {
    this.snap.name = read("localStorage", "insan_name"); // نفس اسم برق الحروف
    session()
      .then((s) => {
        this.device = s.token;
        this.set({ me: s.me, name: s.me?.name || this.snap.name, admin: s.admin, adminNew: s.adminNew });
        return claimToken(s.token);
      })
      .then((x) => {
        this.token = x;
        this.open();
      });
    const wake = () => {
      if (document.visibilityState !== "visible" || !this.token || (this.ws && this.ws.readyState <= 1)) return;
      this.attempt = 0;
      this.open();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
  }

  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  };
  get = () => this.snap;
  private set(p: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...p };
    this.subs.forEach((f) => f());
  }
  now() {
    return Date.now() + this.snap.offset;
  }

  private open() {
    if (this.timer) clearTimeout(this.timer);
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/hub`);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: "hello", token: this.token, device: this.device, name: this.snap.name || undefined }));
    ws.onmessage = (e) => {
      try {
        this.on(JSON.parse(e.data));
      } catch (err) {
        console.error(err);
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.attempt > 0) this.set({ status: "offline" });
      else this.set({ status: "connecting" });
      this.timer = setTimeout(() => this.open(), Math.min(8000, 400 * 2 ** this.attempt++));
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private on(m: any) {
    switch (m.t) {
      case "ready": {
        this.attempt = 0;
        this.set({ status: "ready", phrases: m.phrases, ...(m.room ? {} : { room: null }) });
        if (this.wantLobby) this.raw({ t: "lobby", on: true });
        const q = this.queue;
        this.queue = [];
        q.forEach((x) => this.raw(x));
        break;
      }
      case "room":
        this.set({ room: m.room, joinError: null, offset: m.now - Date.now() });
        break;
      case "me":
        if (!m.me) break;
        remember(m.me);
        this.set({ me: m.me, name: m.me.name });
        break;
      case "left":
        this.set({ room: null });
        break;
      case "nojoin":
        this.set({ joinError: t(m.text) });
        break;
      case "lobby":
        this.set({ lobby: { online: m.online, open: m.open, playing: m.playing }, offset: m.now - Date.now() });
        break;
      case "toast":
        this.toast(t(m.text, ...(m.args || [])), m.kind);
        if (m.kind === "error") sounds.error();
        break;
      case "handoff": {
        write("sessionStorage", "nawa_match", JSON.stringify({ code: m.code, host: m.host, count: m.count, at: Date.now() }));
        write("sessionStorage", "insan_name", this.snap.name);
        location.href = `/barq?r=${m.code}`;
        break;
      }
    }
  }
  private raw(m: object) {
    this.ws?.send(JSON.stringify(m));
  }
  send(m: { t: string; [k: string]: unknown }) {
    if (this.snap.status === "ready" && this.ws?.readyState === 1) this.raw(m);
    else if (m.t !== "act" && this.queue.length < 10) this.queue.push(m);
    else this.toast(t("الاتصال منقطع، نحاول الرجوع…"), "error");
  }
  toast(text: string, kind: ToastItem["kind"] = "info") {
    const item = { id: Math.random(), text, kind };
    this.set({ toasts: [...this.snap.toasts.filter((x) => x.text !== text), item].slice(-3) });
    setTimeout(() => this.set({ toasts: this.snap.toasts.filter((x) => x !== item) }), 2800);
  }
  setName(name: string) {
    const n = name.trim().slice(0, 16);
    write("localStorage", "insan_name", n);
    write("sessionStorage", "insan_name", n);
    this.set({ name: n });
    if (n) this.send({ t: "name", name: n });
  }
  /** بعد تعديل الحساب من الإعدادات */
  setMe(me: Me) {
    remember(me);
    this.set({ me, name: me.name });
  }
  setAdmin(admin: boolean, adminNew = 0) {
    this.set({ admin, adminNew });
  }
  lobby(on: boolean) {
    this.wantLobby = on;
    if (this.snap.status === "ready") this.raw({ t: "lobby", on });
  }
  join(code: string) {
    this.set({ joinError: null });
    this.send({ t: "join", code });
  }
  clearJoinError() {
    this.set({ joinError: null });
  }
  leave() {
    this.set({ room: null });
    this.send({ t: "leave" });
  }
  act = (a: Record<string, unknown>) => this.send({ t: "act", a });
}

let client: Client | null = null;
export type NawaClient = Client;

const EMPTY: Snapshot = { status: "connecting", name: "", me: null, admin: false, adminNew: 0, room: null, lobby: null, toasts: [], joinError: null, phrases: [], offset: 0 };
const noop = () => () => {};

/** null حتى يعمل المتصفح (الصفحات تُبنى مسبقاً على الخادم) */
export function useNawa(): { c: Client | null; s: Snapshot } {
  const [c, setC] = useState<Client | null>(null);
  useEffect(() => {
    client ||= new Client();
    setC(client);
  }, []);
  const s = useSyncExternalStore(c ? c.subscribe : noop, c ? c.get : () => EMPTY, () => EMPTY);
  return { c, s };
}

/** الثواني المتبقية حتى وقت بساعة الخادم */
export function useCountdown(c: Client | null, until: number | null | undefined): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!c || !until) return setLeft(null);
    const f = () => setLeft(Math.max(0, Math.ceil((until - c.now()) / 1000)));
    f();
    const i = setInterval(f, 250);
    return () => clearInterval(i);
  }, [c, until]);
  return left;
}

export const parseCode = (v: string) => v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
export const roomPath = (game: GameId, code: string) => `/play/${game}?room=${code}`;
