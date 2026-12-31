import { bad, best, emit, range, shuffle } from "./util.mjs";

// رمز القطعة: لون (r أحمر، b أزرق، k أسود، y برتقالي) + رقم + نسخة (a/b). الجوكر: j1 و j2.
export const TILE_COLORS = ["r", "b", "k", "y"];
export const OPENING = 30;
export const isJoker = (id) => id[0] === "j";
const num = (id) => parseInt(id.slice(1), 10);
const handValue = (h) => h.reduce((x, id) => x + (isJoker(id) ? 30 : num(id)), 0);

/**
 * يتحقق من مجموعة على الطاولة. يرجع { kind, tiles (مرتبة), points } أو null إذا غير صحيحة.
 * ترتيب اللاعب محترم إذا كان تسلسلاً صحيحاً، حتى يبقى الجوكر حيث وضعه.
 */
export function readSet(ids) {
  const n = ids.length;
  if (n < 3 || n > 13) return null;
  const real = ids.filter((x) => !isJoker(x));
  const jokers = ids.filter(isJoker);
  if (!real.length) return null;
  const nums = real.map(num);
  if (n <= 4 && nums.every((v) => v === nums[0]) && new Set(real.map((x) => x[0])).size === real.length)
    return { kind: "group", tiles: ids, points: nums[0] * n };
  if (real.some((x) => x[0] !== real[0][0]) || new Set(nums).size !== nums.length) return null;
  const sum = (a) => (n * (2 * a + n - 1)) / 2;
  // حسب ترتيب اللاعب
  const k = ids.findIndex((x) => !isJoker(x));
  const base = num(ids[k]) - k;
  if (base >= 1 && base + n - 1 <= 13 && ids.every((x, i) => isJoker(x) || num(x) === base + i)) return { kind: "run", tiles: ids, points: sum(base) };
  // ترتيب تلقائي: الجوكر يسد الفراغات ثم الأطراف
  const sorted = [...real].sort((a, b) => num(a) - num(b));
  const out = [sorted[0]];
  const js = [...jokers];
  for (let i = 1; i < sorted.length; i++) {
    for (let gap = num(sorted[i]) - num(sorted[i - 1]) - 1; gap > 0; gap--) {
      if (!js.length) return null;
      out.push(js.pop());
    }
    out.push(sorted[i]);
  }
  let lo = num(sorted[0]);
  let hi = num(sorted[sorted.length - 1]);
  while (js.length) {
    if (hi < 13) {
      out.push(js.pop());
      hi++;
    } else if (lo > 1) {
      out.unshift(js.pop());
      lo--;
    } else return null;
  }
  return { kind: "run", tiles: out, points: sum(lo) };
}

const key = (set) => [...set].sort().join(",");

/** يفحص نقلة كاملة. يرجع { error } أو { table, used, points }. تستخدمه الواجهة أيضاً قبل الإرسال */
export function checkPlay(oldTable, hand, melded, table) {
  if (!Array.isArray(table) || table.length > 60) return { error: "حركة غير صحيحة" };
  const sets = table.filter((x) => Array.isArray(x) && x.length);
  const flat = sets.flat();
  if (flat.length > 106 || new Set(flat).size !== flat.length) return { error: "حركة غير صحيحة" };
  const old = new Set(oldTable.flat());
  const mine = new Set(hand);
  const used = flat.filter((x) => !old.has(x));
  if (used.some((x) => !mine.has(x))) return { error: "حركة غير صحيحة" };
  if (flat.length - used.length !== old.size) return { error: "كل قطع الطاولة لازم تبقى على الطاولة" };
  const read = sets.map(readSet);
  const wrong = read.findIndex((x) => !x);
  if (wrong >= 0) return { error: "فيه مجموعة غير صحيحة على الطاولة", wrong };
  if (!used.length) return { error: "نزّل قطعة واحدة على الأقل، أو اسحب" };
  let points = 0;
  if (!melded) {
    const before = new Set(oldTable.map(key));
    for (const r of read) {
      if (before.has(key(r.tiles))) continue;
      if (r.tiles.some((x) => old.has(x))) return { error: "النزول الأول يكون من قطعك فقط، بدون تغيير الطاولة" };
      points += r.points;
    }
    if (points < OPENING) return { error: "النزول الأول يحتاج {0} نقطة، عندك {1}", args: [OPENING, points], points };
  }
  return { table: read.map((x) => x.tiles), used, points };
}

// ---------- لاعب الكمبيوتر ----------
/** كل المجموعات الممكنة من قطع معيّنة (مع جوكر واحد لكل مجموعة إذا سُمح) */
function candidates(tiles, useJokers) {
  const have = {};
  for (const t of tiles) if (!isJoker(t)) (have[t[0] + num(t)] ||= []).push(t);
  const out = [];
  const push = (keys, joker = 0) => out.push({ keys, joker, size: keys.length + joker });
  for (let v = 1; v <= 13; v++) {
    const cs = TILE_COLORS.filter((c) => have[c + v]).map((c) => c + v);
    if (cs.length === 4) push(cs);
    if (cs.length >= 3) for (let skip = 0; skip < cs.length; skip++) if (cs.length === 3 ? skip === 0 : true) push(cs.length === 3 ? cs : cs.filter((_, i) => i !== skip));
    if (useJokers) for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) push([cs[a], cs[b]], 1);
  }
  for (const c of TILE_COLORS)
    for (let a = 1; a <= 11; a++) {
      for (let len = 3; a + len - 1 <= 13; len++) {
        const ks = range(len).map((i) => c + (a + i));
        if (!ks.every((k) => have[k])) break;
        push(ks);
      }
      if (useJokers) {
        const ks = range(3).map((i) => c + (a + i));
        const got = ks.filter((k) => have[k]);
        if (got.length === 2) push(got, 1);
      }
    }
  return { have, list: out.sort((x, y) => y.size - x.size) };
}

/** أفضل تغطية: أكبر عدد قطع (أو أعلى مجموع) بمجموعات غير متداخلة، ضمن حد للبحث */
export function bestSets(tiles, { useJokers = false, value = false, budget = 6000 } = {}) {
  const { have, list } = candidates(tiles, useJokers);
  const count = Object.fromEntries(Object.entries(have).map(([k, v]) => [k, v.length]));
  let jokers = useJokers ? tiles.filter(isJoker).length : 0;
  const worth = (c) => (value ? c.keys.reduce((x, k) => x + num(k), 0) : c.keys.length - c.joker * 0.5);
  let top = [];
  let topV = 0;
  let nodes = 0;
  const cur = [];
  const go = (from, v) => {
    if (v > topV) {
      topV = v;
      top = [...cur];
    }
    for (let i = from; i < list.length && nodes < budget; i++) {
      const c = list[i];
      if (c.joker > jokers || !c.keys.every((k) => count[k] > 0)) continue;
      nodes++;
      c.keys.forEach((k) => count[k]--);
      jokers -= c.joker;
      cur.push(c);
      go(i, v + worth(c));
      cur.pop();
      jokers += c.joker;
      c.keys.forEach((k) => count[k]++);
    }
  };
  go(0, 0);
  const pool = Object.fromEntries(Object.entries(have).map(([k, v]) => [k, [...v]]));
  const js = tiles.filter(isJoker);
  return top.map((c) => readSet([...c.keys.map((k) => pool[k].pop()), ...range(c.joker).map(() => js.pop())]).tiles);
}

const minus = (hand, sets) => {
  const gone = new Set(sets.flat());
  return hand.filter((x) => !gone.has(x));
};

/** يضيف قطعة من اليد لمجموعة موجودة، أو يقسم تسلسلاً طويلاً حولها */
function attach(table, tile) {
  for (let i = 0; i < table.length; i++) {
    const r = readSet([...table[i], tile]) || readSet([tile, ...table[i]]);
    if (r) return table.map((x, k) => (k === i ? r.tiles : x));
    const set = table[i];
    if (isJoker(tile) || set.some(isJoker) || readSet(set).kind !== "run") continue;
    const at = set.findIndex((x) => num(x) === num(tile));
    if (at < 2 || set.length - at < 3 || set[0][0] !== tile[0]) continue;
    return [...table.filter((_, k) => k !== i), [...set.slice(0, at), tile], set.slice(at)];
  }
  return null;
}

/** يستعير قطعة من الطاولة تكمل زوجاً في اليد، بشرط تبقى مجموعتها صحيحة */
function borrow(table, hand) {
  for (let i = 0; i < table.length; i++) {
    const set = table[i];
    if (set.length < 4) continue;
    for (let k = 0; k < set.length; k++) {
      if (isJoker(set[k])) continue;
      const run = readSet(set).kind === "run";
      const rest = run ? [set.slice(0, k), set.slice(k + 1)].filter((x) => x.length) : [set.filter((_, j) => j !== k)];
      if (!rest.every(readSet)) continue;
      const need = bestSets([...hand.filter((x) => !isJoker(x)), set[k]], { budget: 400 }).find((x) => x.includes(set[k]));
      if (need) return [...table.filter((_, j) => j !== i), ...rest, need];
    }
  }
  return null;
}

function think(s, seat, level) {
  let hand = [...s.hands[seat]];
  let table = s.table.map((x) => [...x]);
  if (!s.melded[seat]) {
    for (const useJokers of [false, true]) {
      const sets = bestSets(hand, { useJokers, value: true });
      if (sets.reduce((x, y) => x + readSet(y).points, 0) >= OPENING) return [...table, ...sets];
    }
    return null;
  }
  const start = hand.length;
  for (let round = 0; round < 30; round++) {
    const before = hand.length;
    const sets = bestSets(hand, { useJokers: hand.length <= 7 || level === "easy" });
    table.push(...sets);
    hand = minus(hand, sets);
    if (level !== "easy") {
      for (const t of [...hand]) {
        if (isJoker(t) && hand.length > 2) continue;
        const nt = attach(table, t);
        if (nt) {
          table = nt;
          hand = hand.filter((x) => x !== t);
        }
      }
      if (level === "hard" && hand.length) {
        const nt = borrow(table, hand);
        if (nt) {
          table = nt;
          hand = minus(hand, nt);
        }
      }
    } else break;
    if (!hand.length || hand.length === before) break;
  }
  return hand.length < start ? table : null;
}

export default {
  create({ n, first = 0 }) {
    const pool = ["j1", "j2"];
    for (const c of TILE_COLORS) for (let v = 1; v <= 13; v++) pool.push(`${c}${v}a`, `${c}${v}b`);
    shuffle(pool);
    return { n, hands: range(n).map(() => pool.splice(0, 14)), pool, table: [], melded: Array(n).fill(false), t: first % n, passes: 0 };
  },
  turn: (s) => s.t,
  view(s, seat) {
    const { hands, pool, ...pub } = s;
    return { ...pub, hand: hands[seat] || [], counts: hands.map((h) => h.length), poolCount: pool.length, hands: this.over(s) ? hands : undefined };
  },
  act(s, seat, a) {
    if (a.type === "draw") {
      const c = s.pool.pop();
      if (c) {
        s.hands[seat].push(c);
        s.passes = 0;
      } else s.passes++;
      s.fresh = [];
      emit(s, c ? "draw" : "pass", { seat });
      s.t = (seat + 1) % s.n;
      return;
    }
    if (a.type !== "play") bad("حركة غير صحيحة");
    const r = checkPlay(s.table, s.hands[seat], s.melded[seat], a.table);
    if (r.error) bad(r.error, r.args);
    s.table = r.table;
    s.fresh = r.used;
    s.hands[seat] = s.hands[seat].filter((x) => !r.used.includes(x));
    s.melded[seat] = true;
    s.passes = 0;
    emit(s, "meld", { seat, k: r.used.length });
    s.t = (seat + 1) % s.n;
  },
  over(s) {
    const out = s.hands.findIndex((h) => !h.length);
    const left = s.hands.map(handValue);
    if (out < 0 && s.passes < s.n) return null;
    const low = Math.min(...left);
    const winners = out >= 0 ? [out] : range(s.n).filter((i) => left[i] === low);
    const total = left.reduce((x, y) => x + y - (out >= 0 ? 0 : low), 0);
    return { winners, scores: left.map((v, i) => (winners.includes(i) ? Math.floor(total / winners.length) : -(v - (out >= 0 ? 0 : low)))) };
  },
  /** عند انتهاء الوقت: سحب قطعة */
  timeout: () => ({ type: "draw" }),
  bot(s, seat, level) {
    if (level === "easy" && s.melded[seat] && Math.random() < 0.25) return { type: "draw" };
    const table = think(s, seat, level);
    return table ? { type: "play", table } : { type: "draw" };
  },
};
