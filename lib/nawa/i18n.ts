import { EN } from "./en";
import type { Lang } from "./prefs";

/** النص العربي هو المفتاح، والإنجليزي في en.ts. لغة الصفحة الحالية يضبطها <Prefs> قبل رسم ما بداخله */
let active: Lang = "ar";
export const useAs = (l: Lang) => {
  active = l;
};
export const lang = () => active;
export const dir = () => (active === "en" ? "ltr" : "rtl");
export const isAr = () => active === "ar";

export function t(text: string, ...args: unknown[]): string {
  const s = active === "en" ? (EN[text] ?? text) : text;
  return args.length ? s.replace(/\{(\d)\}/g, (_: string, i: string) => String(args[+i] ?? "")) : s;
}
