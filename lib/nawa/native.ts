"use client";
// داخل تطبيق الجوال (مجلد mobile/) يضيف Capacitor الكائن window.Capacitor قبل الصفحة. في المتصفح لا يعمل شيء هنا.
import { OLD_HOST, site } from "./site";

type Bridge = { isNativePlatform?: () => boolean };

export const isNative = () => typeof window !== "undefined" && !!(window as unknown as { Capacitor?: Bridge }).Capacitor?.isNativePlatform?.();

/** أندرويد بمحرك أقدم من 140: الساعة فوق شريط داكن من التطبيق نفسه، لا فوق الصفحة */
const framed = () => Number(/; wv\).*Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 999) < 140;

/** لون ساعة الجوال وبطاريته: فاتح فوق الصفحات الداكنة */
export function setBars(page: boolean) {
  if (!isNative()) return;
  const dark = page || framed();
  import("@capacitor/core").then(({ SystemBars, SystemBarsStyle }) => SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })).catch(() => {});
}

/** زر الرجوع في أندرويد: يغلق المفتوح، ثم يضغط زر الرجوع الظاهر في الصفحة (وهو يسأل أثناء اللعب)، ثم يصغّر التطبيق */
function goBack(minimize: () => void) {
  const modal = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].pop();
  if (modal) return modal.close();
  if (document.querySelector(".nw-chat")) return void dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  // Next يُبقي الصفحات السابقة مخفية، فنأخذ الزر الظاهر فقط
  const back = [...document.querySelectorAll<HTMLElement>("[data-back]")].find((x) => x.offsetParent);
  if (back) return back.click();
  if (location.pathname === "/") return minimize();
  location.href = "/";
}

/** رابط دعوة فُتح بالتطبيق */
function openLink(url?: string) {
  if (!url) return;
  const u = new URL(url);
  const path = u.pathname + u.search;
  if ([new URL(site()).host, OLD_HOST].includes(u.host) && path !== location.pathname + location.search) location.href = path;
}

/** نسخة ثانية من رمز الحساب في تخزين التطبيق، لأن الجوال قد يمسح تخزين الصفحات إذا امتلأ */
export async function backup(key: string, value: string) {
  if (isNative()) await import("@capacitor/preferences").then(({ Preferences }) => Preferences.set({ key, value })).catch(() => {});
}
export async function restore(key: string): Promise<string> {
  if (!isNative()) return "";
  return import("@capacitor/preferences").then(async ({ Preferences }) => (await Preferences.get({ key })).value || "").catch(() => "");
}
export async function forget(key: string) {
  if (isNative()) await import("@capacitor/preferences").then(({ Preferences }) => Preferences.remove({ key })).catch(() => {});
}

let ready = false;
/** مرة واحدة لكل صفحة، وقبل رسم الأزرار لأنها تسأل عن navigator.share */
export function setupNative() {
  if (ready || !isNative()) return;
  ready = true;
  document.documentElement.dataset.native = "";
  const fill = (k: string, value: unknown) => k in navigator || Object.defineProperty(navigator, k, { value, configurable: true });
  // أندرويد لا يدعم المشاركة داخل التطبيقات، وآيفون لا يدعم الاهتزاز
  fill("share", async (x: ShareData) => {
    const { Share } = await import("@capacitor/share");
    await Share.share({ title: x.title, text: x.text, url: x.url });
  });
  fill("vibrate", (p: number | number[]) => {
    const ms = Array.isArray(p) ? p[0] : p;
    import("@capacitor/haptics").then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ms > 50 ? ImpactStyle.Medium : ImpactStyle.Light })).catch(() => {});
    return true;
  });
  import("@capacitor/app")
    .then(async ({ App }) => {
      await App.addListener("backButton", () => goBack(() => App.minimizeApp()));
      await App.addListener("appUrlOpen", (e) => openLink(e.url));
      // الرابط الذي فتح التطبيق يبقى نفسه مع كل صفحة، فنستعمله مرة
      if (sessionStorage.getItem("nawa_opened")) return;
      sessionStorage.setItem("nawa_opened", "1");
      openLink((await App.getLaunchUrl())?.url);
    })
    .catch(() => {});
}
