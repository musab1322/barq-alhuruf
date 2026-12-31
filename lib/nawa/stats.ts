"use client";
import type { GameId } from "./types";

/** نتائج هذا الجهاز لكل لعبة */
export interface Record_ {
  played: number;
  won: number;
}
const KEY = "nawa_stats";

export function readStats(): Partial<Record<GameId, Record_>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
}
/** roundKey يمنع حساب نفس الجولة مرتين عند تحديث الصفحة */
export function addResult(game: GameId, won: boolean, roundKey: string) {
  try {
    const last = "nawa_last_result";
    if (localStorage.getItem(last) === roundKey) return;
    localStorage.setItem(last, roundKey);
    const all = readStats();
    const r = all[game] || { played: 0, won: 0 };
    all[game] = { played: r.played + 1, won: r.won + (won ? 1 : 0) };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}
