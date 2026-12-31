import { GAMES as RAW, LEVELS as RAW_LEVELS, WAITS } from "@/games/meta.mjs";
import type { GameId, GameMeta, Level } from "./types";

export const GAMES = RAW as unknown as GameMeta[];
export const LEVELS = RAW_LEVELS as unknown as { id: Level; name: string }[];
export { WAITS };
export const gameMeta = (id: string) => GAMES.find((g) => g.id === (id as GameId));

export const playersText = (g: GameMeta) => (g.min === g.max ? "لاعبان" : `${g.min} إلى ${g.max} لاعبين`);
export const countText = (n: number) => (n === 1 ? "لاعب واحد" : n === 2 ? "لاعبان" : n <= 10 ? `${n} لاعبين` : `${n} لاعباً`);
export const waitText = (s: number) => (s < 60 ? `${s} ثانية` : s === 60 ? "دقيقة" : s === 120 ? "دقيقتان" : `${s / 60} دقائق`);
