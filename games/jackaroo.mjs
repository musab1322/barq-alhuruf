import { bad, best, emit, pick, range, rint, shuffle } from "./util.mjs";

/*
 * اللوحة: أذرع، كل ذراع 19 خانة (4 أذرع حتى 4 لاعبين، و6 أذرع لأكثر).
 * موضع الحجر: -1 قاعدة، 0..L-1 خانة على الطريق، 100..103 خانات البيت (103 الأعمق).
 * الحركة المسموحة = { card, k, steps: [[لاعب, حجر, الوجهة], ...], hit: [[لاعب, حجر], ...] }
 */
export const ARM = 19;
export const HOME = 100;
export const armsCount = (n) => (n <= 4 ? 4 : 6);
export const seatArms = (n) => (n === 2 ? [0, 2] : range(n));
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["S", "H", "D", "C"];
export const rankOf = (card) => card.slice(0, -1);

const startOf = (s, p) => s.arms[p] * ARM;
const entryOf = (s, p) => (startOf(s, p) - 2 + s.L) % s.L;
const isDone = (m) => m.every((x) => x >= HOME);
const partner = (s, p) => (p + s.n / 2) % s.n;
/** لون الأحجار التي يلعب بها المقعد (أحجار الشريك بعد ما يخلص أحجاره) */
export const colorOf = (s, seat) => (s.teams && isDone(s.m[seat]) ? partner(s, seat) : seat);
const mates = (s, a, b) => a === b || (s.teams && partner(s, a) === b);

function occupant(m, cell) {
  for (let p = 0; p < m.length; p++) for (let i = 0; i < 4; i++) if (m[p][i] === cell) return [p, i];
  return null;
}
const isProtected = (s, [p, i], m) => m[p][i] === startOf(s, p);

/** مسارات المشي للأمام: على الطريق، وإلى البيت إذا سمح العدد */
function paths(s, p, pos, steps, home) {
  if (pos >= HOME) return pos + steps <= HOME + 3 ? [range(steps).map((k) => pos + k + 1)] : [];
  const out = [range(steps).map((k) => (pos + k + 1) % s.L)];
  const d = (entryOf(s, p) - pos + s.L) % s.L;
  if (home && steps > d && steps - d <= 4) out.push([...range(d).map((k) => (pos + k + 1) % s.L), ...range(steps - d).map((k) => HOME + k)]);
  return out;
}

/** يفحص المسار ويرجع الأحجار المقتولة، أو null إذا الطريق مسدود */
function checkPath(s, m, p, path, killAll) {
  const hit = [];
  for (let k = 0; k < path.length; k++) {
    const last = k === path.length - 1;
    const cell = path[k];
    if (cell >= HOME) {
      if (m[p].includes(cell)) return null;
      continue;
    }
    const o = occupant(m, cell);
    if (!o) continue;
    if (o[0] === p || isProtected(s, o, m)) return null;
    if (last || killAll) hit.push(o);
  }
  return hit;
}

function walk(s, m, p, i, steps, { home = true, killAll = false } = {}) {
  const pos = m[p][i];
  if (pos < 0) return [];
  const list = steps < 0 ? (pos >= HOME ? [] : [range(-steps).map((k) => (pos - k - 1 + s.L) % s.L)]) : paths(s, p, pos, steps, home);
  const out = [];
  for (const path of list) {
    const hit = checkPath(s, m, p, path, killAll);
    if (hit) out.push({ to: path[path.length - 1], hit });
  }
  return out;
}

export function movesFor(s, seat, card) {
  const c = colorOf(s, seat);
  const m = s.m;
  const r = rankOf(card);
  const out = [];
  const add = (k, steps, hit = []) => out.push({ card, k, steps, hit });
  const walkAll = (n, opt) => {
    for (let i = 0; i < 4; i++) for (const w of walk(s, m, c, i, n, opt)) add("move", [[c, i, w.to]], w.hit);
  };
  if (r === "A" || r === "K") {
    const i = m[c].indexOf(-1);
    const o = occupant(m, startOf(s, c));
    if (i >= 0 && o?.[0] !== c) add("exit", [[c, i, startOf(s, c)]], o ? [o] : []);
  }
  if (r === "A") {
    walkAll(1);
    walkAll(11);
  } else if (r === "K") walkAll(13, { killAll: true });
  else if (r === "Q") walkAll(12);
  else if (r === "J") {
    walkAll(11);
    for (let i = 0; i < 4; i++) {
      if (m[c][i] < 0 || m[c][i] >= HOME) continue;
      m.forEach((ms, q) => {
        if (q === c) return;
        ms.forEach((x, j) => {
          if (x >= 0 && x < HOME && !isProtected(s, [q, j], m)) add("swap", [[c, i, x]]);
        });
      });
    }
  } else if (r === "10") {
    walkAll(10);
    if (s.hands[(seat + 1) % s.n].length) add("burn", []);
  } else if (r === "4") walkAll(-4);
  else if (r === "5") {
    walkAll(5);
    m.forEach((ms, q) => {
      if (q === c) return;
      ms.forEach((x, j) => {
        if (x < 0 || x >= HOME || isProtected(s, [q, j], m)) return;
        for (const w of walk(s, m, q, j, 5, { home: false })) add("move", [[q, j, w.to]], w.hit);
      });
    });
  } else if (r === "7") {
    walkAll(7);
    for (let i = 0; i < 4; i++)
      for (let n = 1; n < 7; n++)
        for (const w of walk(s, m, c, i, n)) {
          const m2 = applySteps(s, m, { k: "move", steps: [[c, i, w.to]], hit: w.hit });
          for (let j = 0; j < 4; j++) {
            if (j === i) continue;
            for (const w2 of walk(s, m2, c, j, 7 - n)) add("seven", [[c, i, w.to], [c, j, w2.to]], [...w.hit, ...w2.hit]);
          }
        }
  } else walkAll(+r);
  return out;
}

function applySteps(s, m, mv) {
  const out = m.map((x) => [...x]);
  if (mv.k === "swap") {
    const [[p, i, to]] = mv.steps;
    const [q, j] = occupant(m, to);
    out[q][j] = m[p][i];
    out[p][i] = to;
    return out;
  }
  for (const [q, j] of mv.hit) out[q][j] = -1;
  for (const [p, i, to] of mv.steps) out[p][i] = to;
  return out;
}

export const allMoves = (s, seat) => s.hands[seat].flatMap((c) => movesFor(s, seat, c));

function deal(s) {
  const size = s.dealNo % 3 === 0 ? 5 : 4;
  s.dealNo++;
  if (s.deck.length < s.n * size) s.deck = shuffle(RANKS.flatMap((r) => SUITS.map((u) => r + u)));
  s.hands = range(s.n).map(() => s.deck.splice(0, size));
  emit(s, "deal", {});
}

function advance(s, skip = false) {
  s.t = (s.t + (skip ? 2 : 1)) % s.n;
  if (s.hands.every((h) => !h.length)) return deal(s);
  // من انحرقت ورقته تنتهي أوراقه قبل غيره
  for (let k = 0; k < s.n && !s.hands[s.t].length; k++) s.t = (s.t + 1) % s.n;
}

function progress(s, p, x) {
  if (x < 0) return 0;
  if (x >= HOME) return 95 + (x - HOME) * 4;
  const d = (x - startOf(s, p) + s.L) % s.L;
  return d === s.L - 1 ? 14 : 16 + (d / s.L) * 64;
}
/** تقييم الوضع من منظور المقعد */
function evaluate(s, m, seat, careful) {
  let v = 0;
  m.forEach((ms, p) => {
    const side = mates(s, seat, p) ? 1 : -0.55;
    for (const x of ms) {
      let k = progress(s, p, x);
      if (careful && side > 0 && x >= 0 && x < HOME && x !== startOf(s, p)) {
        // خطر القتل: خصم خلفي بمسافة ورقة واحدة
        let risk = 0;
        m.forEach((os, q) => {
          if (mates(s, p, q)) return;
          for (const o of os) {
            if (o === -1 && x === startOf(s, q)) risk += 0.15;
            if (o < 0 || o >= HOME) continue;
            const d = (x - o + s.L) % s.L;
            if (d >= 1 && d <= 13) risk += 0.08;
          }
        });
        k -= k * Math.min(0.5, risk);
      }
      v += side * k;
    }
  });
  return v;
}
const KEEP = { A: 9, K: 10, J: 5, 7: 4, 10: 3, 4: 3, 5: 2, Q: 1 };

export default {
  create({ n, first = 0, opts = {} }) {
    const s = {
      n,
      arms: seatArms(n),
      L: armsCount(n) * ARM,
      teams: !!opts.teams && (n === 4 || n === 6),
      m: range(n).map(() => [-1, -1, -1, -1]),
      hands: [],
      deck: [],
      top: null,
      dealNo: 0,
      t: first % n,
    };
    deal(s);
    return s;
  },
  turn: (s) => s.t,
  view(s, seat) {
    const { hands, deck, ...pub } = s;
    return {
      ...pub,
      counts: hands.map((h) => h.length),
      deckCount: deck.length,
      hand: hands[seat] || [],
      color: seat >= 0 ? colorOf(s, seat) : null,
      moves: seat === s.t ? allMoves(s, seat) : [],
    };
  },
  act(s, seat, a) {
    const hand = s.hands[seat];
    if (a.type === "discard") {
      if (!hand.includes(a.card)) bad("هذه الورقة ليست معك");
      if (allMoves(s, seat).length) bad("عندك حركة ممكنة، لازم تلعبها");
      hand.splice(hand.indexOf(a.card), 1);
      s.top = a.card;
      emit(s, "discard", { seat, card: a.card });
      return advance(s);
    }
    if (a.type !== "play" || !Number.isInteger(a.i)) bad("حركة غير صحيحة");
    const mv = allMoves(s, seat)[a.i];
    if (!mv || mv.card !== a.card) bad("هذه الحركة غير متاحة");
    hand.splice(hand.indexOf(mv.card), 1);
    s.top = mv.card;
    if (mv.k === "burn") {
      const q = (seat + 1) % s.n;
      const [c] = s.hands[q].splice(rint(s.hands[q].length), 1);
      s.top = c;
      emit(s, "burn", { seat: q, by: seat, card: c });
      return advance(s, true);
    }
    s.m = applySteps(s, s.m, mv);
    s.moved = mv.steps.map(([p, i]) => [p, i]);
    emit(s, mv.k === "swap" ? "swap" : mv.k === "exit" ? "exit" : "move", { seat, card: mv.card });
    for (const [q] of mv.hit) emit(s, "kill", { seat: q, by: seat });
    if (mv.steps.some((x) => x[2] >= HOME)) emit(s, "home", { seat });
    advance(s);
  },
  over(s) {
    const scores = s.m.map((ms) => ms.filter((x) => x >= HOME).length);
    for (let p = 0; p < s.n; p++) {
      if (!isDone(s.m[p])) continue;
      if (!s.teams) return { winners: [p], scores };
      if (isDone(s.m[partner(s, p)])) return { winners: [p, partner(s, p)], scores };
    }
    return null;
  },
  bot(s, seat, level) {
    const moves = allMoves(s, seat);
    if (!moves.length) {
      const card = best(s.hands[seat], (c) => -(KEEP[rankOf(c)] || 0) + Math.random() * 0.1);
      return { type: "discard", card };
    }
    let i;
    if (level === "easy" && Math.random() < 0.55) i = rint(moves.length);
    else {
      const careful = level === "hard";
      const noise = level === "hard" ? 0.3 : level === "medium" ? 5 : 12;
      const now = evaluate(s, s.m, seat, careful);
      i = best(range(moves.length), (k) => {
        const mv = moves[k];
        const gain = mv.k === "burn" ? 6 : evaluate(s, applySteps(s, s.m, mv), seat, careful) - now;
        return gain - (KEEP[rankOf(mv.card)] || 0) * (careful ? 0.9 : 0.4) + Math.random() * noise;
      });
    }
    return { type: "play", i, card: moves[i].card };
  },
};
