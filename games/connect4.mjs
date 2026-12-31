import { bad, emit, pick, range } from "./util.mjs";

export const COLS = 7;
export const ROWS = 6;
const ORDER = [3, 2, 4, 1, 5, 0, 6];

// كل خطوط الأربعة الممكنة (69 خطاً)
const LINES = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++)
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const er = r + 3 * dr;
      const ec = c + 3 * dc;
      if (er < ROWS && ec >= 0 && ec < COLS) LINES.push(range(4).map((k) => (r + k * dr) * COLS + c + k * dc));
    }
const THROUGH = range(COLS * ROWS).map((i) => LINES.filter((l) => l.includes(i)));

/** الصف الذي يستقر فيه القرص (0 = الأعلى)، أو -1 إذا العمود ممتلئ */
export function dropRow(b, c) {
  for (let r = ROWS - 1; r >= 0; r--) if (b[r * COLS + c] == null) return r;
  return -1;
}
const wonAt = (b, i) => THROUGH[i].find((l) => l.every((k) => b[k] === b[i])) || null;

function evaluate(b, me) {
  let v = 0;
  for (const l of LINES) {
    let a = 0;
    let o = 0;
    for (const i of l) {
      if (b[i] === me) a++;
      else if (b[i] != null) o++;
    }
    if (a && !o) v += a === 3 ? 9 : a === 2 ? 3 : 1;
    else if (o && !a) v -= o === 3 ? 9 : o === 2 ? 3 : 1;
  }
  return v;
}

function search(b, me, turn, depth, alpha, beta) {
  if (depth === 0) return evaluate(b, me);
  let any = false;
  const mine = turn === me;
  for (const c of ORDER) {
    const r = dropRow(b, c);
    if (r < 0) continue;
    any = true;
    const i = r * COLS + c;
    b[i] = turn;
    const v = wonAt(b, i) ? (mine ? 1000 + depth : -1000 - depth) : search(b, me, 1 - turn, depth - 1, alpha, beta);
    b[i] = null;
    if (mine) alpha = Math.max(alpha, v);
    else beta = Math.min(beta, v);
    if (alpha >= beta) break;
  }
  return any ? (mine ? alpha : beta) : 0;
}

export default {
  create: ({ first = 0 }) => ({ b: Array(COLS * ROWS).fill(null), t: first % 2, first: first % 2, line: null }),
  turn: (s) => s.t,
  view: (s) => s,
  act(s, seat, a) {
    if (a.type !== "drop" || !Number.isInteger(a.c) || a.c < 0 || a.c >= COLS) bad("حركة غير صحيحة");
    const r = dropRow(s.b, a.c);
    if (r < 0) bad("هذا العمود ممتلئ");
    const i = r * COLS + a.c;
    s.b[i] = seat;
    s.last = i;
    s.line = wonAt(s.b, i);
    emit(s, "drop", { seat });
    s.t = 1 - seat;
  },
  over(s) {
    if (s.line) return { winners: [s.b[s.line[0]]] };
    return s.b.some((x) => x == null) ? null : { winners: [] };
  },
  bot(s, seat, level) {
    const cols = ORDER.filter((c) => dropRow(s.b, c) >= 0);
    if (level === "easy" && Math.random() < 0.5) return { type: "drop", c: pick(cols) };
    const depth = level === "easy" ? 1 : level === "medium" ? 3 : 6;
    const b = [...s.b];
    const scored = cols.map((c) => {
      const i = dropRow(b, c) * COLS + c;
      b[i] = seat;
      const v = wonAt(b, i) ? 5000 : search(b, seat, 1 - seat, depth - 1, -1e9, 1e9);
      b[i] = null;
      return [c, v];
    });
    const top = Math.max(...scored.map((x) => x[1]));
    return { type: "drop", c: pick(scored.filter((x) => x[1] === top))[0] };
  },
};
