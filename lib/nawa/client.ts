"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { sounds } from "@/lib/sound";
import { type Me, remember, session } from "./account";
import { t } from "./i18n";
import { isNative } from "./native";
import { wsSite } from "./site";
import type { GameId, LobbyInfo, Room } from "./types";

/** اتصال واحد بالخادم (/hub) لكل صفحات المنصة. الواجهة تعرض آخر حالة وصلت وترسل الأوامر فقط. */

export interface ToastItem {
  id: number;
  text: string;
  kind: "info" | "success" | "error";
}
export interface Person {
  id: string;
  name: string;
  av?: string;
  /** اللعبة التي يلعبها الآن */
  game?: GameId;
}
export interface Message {
  id: number;
  from: string;
  to: string | null;
  text: string;
  at: number;
  name: string;
  av: string;
}
export type ChatTab = "room" | "all" | "people" | "thread";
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
  /** نافذة الشات المفتوحة */
  chat: ChatTab | null;
  all: Message[];
  people: Person[];
  dms: (Person & { text: string; at: number; mine: number; unread: number; on: boolean })[];
  blocked: Person[];
  thread: (Person & { list: Message[] }) | null;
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
  snap: Snapshot = { status: "connecting", name: "", me: null, admin: false, adminNew: 0, room: null, lobby: null, toasts: [], joinError: null, phrases: [], offset: 0, chat: null, all: [], people: [], dms: [], blocked: [], thread: null };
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
    const ws = new WebSocket(`${wsSite()}/hub`);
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
        if (this.snap.chat) this.raw({ t: "social", on: true });
        if (this.snap.chat === "thread" && this.snap.thread) this.raw({ t: "thread", with: this.snap.thread.id });
        const q = this.queue;
        this.queue = [];
        q.forEach((x) => this.raw(x));
        break;
      }
      case "room":
        this.set({ room: m.room, joinError: null, offset: m.now - Date.now() });
        this.hearRoom();
        break;
      case "me":
        if (!m.me) break;
        remember(m.me);
        this.set({ me: m.me, name: m.me.name });
        break;
      case "left":
        this.set({ room: null, ...(this.snap.chat === "room" ? { chat: isNative() ? ("people" as const) : ("all" as const) } : {}) });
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
      case "all":
        this.set({ all: m.list });
        break;
      case "people":
        this.set({ people: m.list });
        break;
      case "dms":
        this.set({ dms: m.list, blocked: m.blocked });
        break;
      case "thread":
        if (this.snap.thread?.id === m.id) this.set({ thread: { id: m.id, name: m.name, av: m.av, list: m.list } });
        break;
      case "msg":
        this.hear(m.m);
        break;
      case "handoff": {
        write("sessionStorage", "nawa_match", JSON.stringify({ code: m.code, host: m.host, count: m.count, at: Date.now() }));
        write("sessionStorage", "insan_name", this.snap.name);
        location.href = `/barq?r=${m.code}`;
        break;
      }
    }
  }
  /** رسالة عامة أو خاصة وصلت الآن */
  private hear(m: Message) {
    if (!m.to) return this.set({ all: [...this.snap.all, m].slice(-100) });
    const mine = m.from === this.snap.me?.id;
    const other = mine ? m.to : m.from;
    const th = this.snap.thread;
    if (th?.id === other) this.set({ thread: { ...th, list: [...th.list, m] } });
    if (mine) return;
    sounds.chat();
    if (th?.id === other && this.snap.chat === "thread") this.raw({ t: "read", with: other });
    else this.toast(`${m.name}: ${m.text}`);
  }
  /** آخر رسالة سمعتها وآخر رسالة قرأتها في الغرفة الحالية */
  private mark = { code: "", heard: 0, seen: 0 };
  private hearRoom() {
    const r = this.snap.room;
    if (!r) return;
    const last = r.chat[r.chat.length - 1];
    if (this.mark.code !== r.code) this.mark = { code: r.code, heard: last?.id ?? 0, seen: last?.id ?? 0 };
    if (!last || last.id <= this.mark.heard) return;
    this.mark.heard = last.id;
    if (last.mine || this.snap.blocked.some((x) => x.id === last.acc)) return;
    sounds.chat();
    if (this.snap.chat !== "room") this.toast(`${last.name}: ${t(last.text)}`);
  }
  roomUnread() {
    const r = this.snap.room;
    if (!r || r.kind === "bot" || r.code !== this.mark.code) return 0;
    return r.chat.filter((m) => !m.mine && m.id > this.mark.seen && !this.snap.blocked.some((x) => x.id === m.acc)).length;
  }
  roomSeen() {
    const r = this.snap.room;
    const id = r?.chat[r.chat.length - 1]?.id ?? 0;
    if (id <= this.mark.seen) return;
    this.mark.seen = id;
    this.set({});
  }
  /** بدون قيمة: شات الغرفة إذا كنت فيها، وإلا العام. null يغلق */
  openChat(tab?: ChatTab | null) {
    const inRoom = this.snap.room && this.snap.room.kind !== "bot";
    const was = this.snap.chat;
    if (tab === undefined) tab = inRoom ? "room" : this.snap.dms.some((x) => x.unread) ? "people" : isNative() ? "people" : "all";
    this.set({ chat: tab, ...(tab === "thread" ? {} : { thread: null }) });
    if (!!was !== !!tab && this.snap.status === "ready") this.raw({ t: "social", on: !!tab });
  }
  openThread(id: string) {
    const x = [...this.snap.dms, ...this.snap.people].find((p) => p.id === id) || this.snap.room?.seats.find((p) => p.acc === id);
    this.openChat("thread");
    this.set({ thread: { id, name: x?.name ?? "", av: x?.av, list: [] } });
    this.send({ t: "thread", with: id });
  }
  say(text: string) {
    const { chat, thread } = this.snap;
    if (chat === "room") this.send({ t: "chat", text });
    else this.send({ t: "msg", text, to: chat === "thread" ? thread?.id : undefined });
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
    this.set({ room: null, ...(this.snap.chat === "room" ? { chat: isNative() ? ("people" as const) : ("all" as const) } : {}) });
    this.send({ t: "leave" });
  }
  act = (a: Record<string, unknown>) => this.send({ t: "act", a });
}

let client: Client | null = null;
export type NawaClient = Client;

const EMPTY: Snapshot = { status: "connecting", name: "", me: null, admin: false, adminNew: 0, room: null, lobby: null, toasts: [], joinError: null, phrases: [], offset: 0, chat: null, all: [], people: [], dms: [], blocked: [], thread: null };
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
