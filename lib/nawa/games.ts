import { GAMES as RAW, LEVELS as RAW_LEVELS, WAITS } from "@/games/meta.mjs";
import { lang } from "./i18n";
import type { GameId, GameMeta, Level } from "./types";

export const GAMES = RAW as unknown as GameMeta[];
export const LEVELS = RAW_LEVELS as unknown as { id: Level; name: string }[];
export { WAITS };
export const gameMeta = (id: string) => GAMES.find((g) => g.id === (id as GameId));

const en = () => lang() === "en";
export const playersText = (g: GameMeta) => (en() ? (g.min === g.max ? "2 players" : `${g.min} to ${g.max} players`) : g.min === g.max ? "لاعبان" : `${g.min} إلى ${g.max} لاعبين`);
export const countText = (n: number) => (en() ? `${n} player${n === 1 ? "" : "s"}` : n === 1 ? "لاعب واحد" : n === 2 ? "لاعبان" : n <= 10 ? `${n} لاعبين` : `${n} لاعباً`);
export const waitText = (s: number) => (en() ? (s < 60 ? `${s} sec` : `${s / 60} min`) : s < 60 ? `${s} ثانية` : s === 60 ? "دقيقة" : s === 120 ? "دقيقتان" : `${s / 60} دقائق`);
/** 1 نقطة، 2 نقطتان، 3 إلى 10 نقاط، ثم نقطة */
export const pointsText = (n: number) => (en() ? `${n.toLocaleString("en")} point${n === 1 ? "" : "s"}` : n === 2 ? "نقطتان" : n % 100 >= 3 && n % 100 <= 10 ? `${n.toLocaleString("en")} نقاط` : `${n.toLocaleString("en")} نقطة`);
