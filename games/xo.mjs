import { bad, emit, pick, range } from "./util.mjs";

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const lineOf = (b) => LINES.find(([x, y, z]) => b[x] != null && b[x] === b[y] && b[x] === b[z]) || null;
const free = (b) => range(9).filter((i) => b[i] == null);

function minimax(b, me, turn, depth) {
  const l = lineOf(b);
  if (l) return b[l[0]] === me ? 10 - depth : depth - 10;
  const f = free(b);
  if (!f.length) return 0;
  let v = turn === me ? -99 : 99;
  for (const i of f) {
    b[i] = turn;
    const k = minimax(b, me, 1 - turn, depth + 1);
    b[i] = null;
    v = turn === me ? Math.max(v, k) : Math.min(v, k);
  }
  return v;
}

export default {
  create: ({ first = 0 }) => ({ b: Array(9).fill(null), t: first % 2, first: first % 2, line: null }),
  turn: (s) => s.t,
  view: (s) => s,
  act(s, seat, a) {
    if (a.type !== "put" || !Number.isInteger(a.i) || a.i < 0 || a.i > 8) bad("حركة غير صحيحة");
    if (s.b[a.i] != null) bad("هذه الخانة مشغولة");
    s.b[a.i] = seat;
    s.last = a.i;
    s.line = lineOf(s.b);
    emit(s, "put", { seat });
    s.t = 1 - seat;
  },
  over(s) {
    if (s.line) return { winners: [s.b[s.line[0]]] };
    return free(s.b).length ? null : { winners: [] };
  },
  bot(s, seat, level) {
    const f = free(s.b);
    const wins = (p) => f.filter((i) => lineOf(s.b.map((x, k) => (k === i ? p : x))));
    if (level === "easy") return { type: "put", i: pick(Math.random() < 0.4 && wins(seat).length ? wins(seat) : f) };
    if (level === "medium") {
      const w = wins(seat);
      const d = wins(1 - seat);
      return { type: "put", i: w[0] ?? d[0] ?? (Math.random() < 0.5 && f.includes(4) ? 4 : pick(f)) };
    }
    if (f.length === 9) return { type: "put", i: pick([0, 2, 4, 6, 8]) }; // البداية محسومة، لا داعي للبحث
    const b = [...s.b];
    const scored = f.map((i) => {
      b[i] = seat;
      const v = minimax(b, seat, 1 - seat, 1);
      b[i] = null;
      return [i, v];
    });
    const top = Math.max(...scored.map((x) => x[1]));
    return { type: "put", i: pick(scored.filter((x) => x[1] === top))[0] };
  },
};
