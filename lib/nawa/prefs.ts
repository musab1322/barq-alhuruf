"use client";
import { useSyncExternalStore } from "react";
import { apply } from "./boot";

/** المظهر واللغة: محفوظان على الجهاز، ويُطبّقان قبل أول رسم للصفحة عبر BOOT في app/layout.tsx */
export type Theme = "auto" | "light" | "dark";
export type Lang = "ar" | "en";

const subs = new Set<() => void>();
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
  refresh();
};
const refresh = () => {
  apply(document.documentElement, get("nawa_theme"), get("nawa_lang"));
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  const mq = matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", refresh);
  window.addEventListener("storage", refresh);
  return () => {
    subs.delete(f);
    mq.removeEventListener("change", refresh);
    window.removeEventListener("storage", refresh);
  };
};
export const setTheme = (t: Theme) => put("nawa_theme", t);
export const setLang = (l: Lang) => put("nawa_lang", l);
export const useTheme = () => useSyncExternalStore<Theme>(subscribe, () => (get("nawa_theme") as Theme) || "auto", () => "auto");
export const useLang = () => useSyncExternalStore<Lang>(subscribe, () => (get("nawa_lang") === "en" ? "en" : "ar"), () => "ar");
