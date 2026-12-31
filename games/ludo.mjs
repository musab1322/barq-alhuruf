import { bad, best, emit, pick, range, rint } from "./util.mjs";

// موضع القطعة نسبةً لصاحبها: -1 في القاعدة، 0-50 على الطريق، 51-55 ممر البيت، 56 وصلت.
export const TRACK = 52;
export const DONE = 56;
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
export const armsFor = (n) => (n === 2 ? [0, 2] : range(n));
export const cellOf = (arm, p) => (arm * 13 + p) % TRACK;

export function legal(s, seat) {
  if (!s.die) return [];
  return range(4).filter((i) => {
    const p = s.p[seat][i];
    return p === -1 ? s.die === 6 : p + s.die <= DONE;
  });
}
function pass(s) {
  s.t = (s.t + 1) % s.n;
  s.die = null;
  s.sixes = 0;
}
const victims = (s, seat, to) => {
  if (to < 0 || to > 50) return [];
  const cell = cellOf(s.arms[seat], to);
  if (SAFE.includes(cell)) return [];
  const out = [];
  s.p.forEach((ps, q) => {
    if (q !== seat) ps.forEach((x, j) => x >= 0 && x <= 50 && cellOf(s.arms[q], x) === cell && out.push([q, j]));
  });
  return out;
};

export default {
  create: ({ n, first = 0 }) => ({ n, arms: armsFor(n), p: range(n).map(() => [-1, -1, -1, -1]), t: first % n, die: null, sixes: 0, rollId: 0, roll: null }),
  turn: (s) => s.t,
  view: (s, seat) => ({ ...s, can: seat === s.t ? legal(s, seat) : [] }),
  act(s, seat, a) {
    if (a.type === "roll") {
      if (s.die) bad("رميت النرد، حرّك قطعة");
      const die = 1 + rint(6);
      s.roll = { seat, die };
      s.rollId++;
      s.sixes = die === 6 ? s.sixes + 1 : 0;
      emit(s, "roll", { seat, die });
      if (s.sixes === 3) {
        emit(s, "burn", { seat });
        return pass(s);
      }
      s.die = die;
      if (!legal(s, seat).length) {
        if (die === 6) s.die = null;
        else pass(s);
      }
      return;
    }
    if (a.type !== "move") bad("حركة غير صحيحة");
    if (!s.die) bad("ارمِ النرد أولاً");
    if (!legal(s, seat).includes(a.i)) bad("هذه القطعة لا تتحرك بهذا الرقم");
    const from = s.p[seat][a.i];
    const to = from === -1 ? 0 : from + s.die;
    s.p[seat][a.i] = to;
    s.moved = { seat, i: a.i, from, to };
    let again = s.die === 6;
    const hit = victims(s, seat, to);
    for (const [q, j] of hit) {
      s.p[q][j] = -1;
      emit(s, "kill", { seat: q, by: seat });
      again = true;
    }
    if (to === DONE) {
      emit(s, "home", { seat });
      again = true;
    } else if (!hit.length) emit(s, "move", { seat });
    if (again) s.die = null;
    else pass(s);
  },
  over(s) {
    const w = s.p.findIndex((ps) => ps.every((x) => x === DONE));
    return w < 0 ? null : { winners: [w], scores: s.p.map((ps) => ps.filter((x) => x === DONE).length) };
  },
  bot(s, seat, level) {
    if (!s.die) return { type: "roll" };
    const can = legal(s, seat);
    if (level === "easy") return { type: "move", i: pick(can) };
    // عدد الخصوم القادرين على أكل خانة في رمية واحدة
    const threat = (p) => {
      if (p < 0 || p > 50) return 0;
      const cell = cellOf(s.arms[seat], p);
      if (SAFE.includes(cell)) return 0;
      let k = 0;
      s.p.forEach((ps, q) => {
        if (q === seat) return;
        for (const x of ps) {
          if (x < 0 || x > 50) continue;
          const d = (cell - cellOf(s.arms[q], x) + TRACK) % TRACK;
          if (d >= 1 && d <= 6 && x + d <= 50) k++;
        }
      });
      return k;
    };
    return {
      type: "move",
      i: best(can, (i) => {
        const from = s.p[seat][i];
        const to = from === -1 ? 0 : from + s.die;
        let v = to * 0.3 + Math.random() * (level === "medium" ? 12 : 0.5);
        v += victims(s, seat, to).reduce((x, [q, j]) => x + 30 + s.p[q][j], 0);
        if (to === DONE) v += 35;
        else if (to > 50 && from <= 50) v += 22;
        if (from === -1) v += 28;
        if (from > 50 && to !== DONE) v -= 10;
        if (level === "hard") v += threat(from) * (8 + from * 0.5) - threat(to) * (8 + to * 0.5);
        return v;
      }),
    };
  },
};
