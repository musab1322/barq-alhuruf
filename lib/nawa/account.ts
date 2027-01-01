"use client";
import { t } from "./i18n";
import { backup, restore } from "./native";
import { APP_VERSION, SITE } from "./site";

/** حساب هذا الجهاز: رمز سري في التخزين المحلي، ونسخة منه في كوكي لا يقرأها إلا الخادم */
export interface Me {
  id: string;
  name: string;
  avatar: string;
  points: number;
}
export interface Session {
  token: string;
  me: Me | null;
  admin: boolean;
  adminNew: number;
  /** نسخة التطبيق لم تعد تعمل مع الخادم */
  old?: boolean;
}
const KEY = "nawa_token";
const read = () => {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
};
let token = "";

export class ApiError extends Error {
  constructor(
    msg: string,
    public status: number,
  ) {
    super(msg);
  }
}
export async function api<T>(method: string, path: string, body?: object | Blob, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${SITE}/n/${path}`, {
      method,
      signal,
      headers: { "x-nawa": "1", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body instanceof Blob ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(t("تعذر الاتصال، تأكد من الإنترنت وحاول مرة ثانية"), 0);
  }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new ApiError(t(d?.error || "حدث خطأ، حاول مرة ثانية"), r.status);
  return d as T;
}

let boot: Promise<Session> | null = null;
/** مرة واحدة لكل صفحة */
export function session(): Promise<Session> {
  return (boot ||= (async () => {
    token = read() || (await restore(KEY));
    let s: Session = { token: "", me: null, admin: false, adminNew: 0 };
    try {
      s = await api<Session>("POST", "session", { token: token || undefined, app: APP_VERSION }, AbortSignal.timeout(4000));
    } catch {}
    token = s.token || token || Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    try {
      localStorage.setItem(KEY, token);
    } catch {}
    backup(KEY, token);
    remember(s.me);
    return { ...s, token };
  })());
}
/** برق الحروف يقرأ الاسم والصورة من هنا */
export function remember(me: Me | null) {
  if (!me) return;
  try {
    localStorage.setItem("insan_name", me.name);
    localStorage.setItem("nawa_avatar", me.avatar);
  } catch {}
}
/** ينشئ الحساب لمن بدأ من برق الحروف مباشرة حتى تُحسب نقاطه */
export async function ensureAccount(name: string) {
  const s = await session();
  if (!s.me && name.trim())
    try {
      s.me = (await api<{ me: Me }>("POST", "profile", { name })).me;
      remember(s.me);
    } catch {}
}
export const avatarUrl = (av: string) => `${SITE}/n/avatar/${av.slice(2)}`;

/** يصغّر الصورة على الجهاز قبل الرفع. square يقص المنتصف */
export async function shrink(file: File, max: number, square = false): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    const side = Math.min(w, h);
    const [sw, sh] = square ? [side, side] : [w, h];
    const k = Math.min(1, max / Math.max(sw, sh));
    const cv = document.createElement("canvas");
    cv.width = Math.round(sw * k);
    cv.height = Math.round(sh * k);
    const x = cv.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, cv.width, cv.height);
    x.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
    return await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.86));
  } catch {
    throw new ApiError(t("ما قدرنا نفتح هذه الصورة، جرّب صورة ثانية"), 0);
  } finally {
    URL.revokeObjectURL(url);
  }
}
