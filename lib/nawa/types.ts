export type GameId = "barq" | "xo" | "connect4" | "uno" | "jackaroo" | "rummy" | "ludo";
export type Level = "easy" | "medium" | "hard";
export type RoomKind = "bot" | "private" | "public";

export interface GameMeta {
  id: GameId;
  name: string;
  en: string;
  tagline: string;
  min: number;
  max: number;
  sizes: number[];
  defaultSize: number;
  bots: boolean;
  external?: boolean;
  turnMs: number;
  rules: string[];
  options?: { id: string; name: string; sizes: number[] }[];
}

export interface Seat {
  name: string;
  av?: string;
  /** معرّف الحساب، لمراسلته */
  acc?: string;
  bot: boolean;
  on: boolean;
  auto: boolean; // الكمبيوتر يلعب عنه مؤقتاً
  gone: boolean;
  wins: number;
}

/** حدث داخل اللعبة. الحقول حسب النوع في ملف قواعد اللعبة */
export interface GameEvent {
  id: number;
  t: string;
  seat?: number;
  by?: number;
  k?: number;
  die?: number;
  card?: string;
  color?: string;
}

export interface Room<V = unknown> {
  code: string;
  game: GameId;
  kind: RoomKind;
  level: Level;
  size: number;
  opts: { teams: boolean };
  phase: "lobby" | "playing" | "over";
  host: number;
  waitUntil: number | null;
  expired: boolean;
  round: number;
  draws: number;
  you: number;
  seats: Seat[];
  again: number[];
  chat: { id: number; mine: boolean; acc?: string; name: string; text: string }[];
  over: { winners: number[] | null; scores?: number[]; reason?: string; points?: Record<string, number> } | null;
  turn?: number | null;
  turnEndsAt?: number | null;
  turnMs?: number;
  view?: V & { log?: GameEvent[]; evId?: number };
}

export interface OpenRoom {
  code: string;
  game: GameId;
  host: string;
  count: number;
  size: number;
  waitUntil: number | null;
}
export interface LobbyInfo {
  online: number;
  open: OpenRoom[];
  playing: Partial<Record<GameId, number>>;
}

export interface BoardProps<V> {
  view: V;
  room: Room<V>;
  /** دوري الآن واللعبة مستمرة */
  my: boolean;
  act: (a: Record<string, unknown>) => void;
}
