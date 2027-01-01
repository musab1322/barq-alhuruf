import { bad, best, emit, pick, range, shuffle } from "./util.mjs";

// رمز الورقة: لون + قيمة + رقم نسخة. الألوان r/y/g/b، والقيم 0-9 و s تخطي و v عكس و d سحب 2. الأوراق السوداء: ww تغيير اللون، wf سحب 4.
export const COLORS = ["r", "y", "g", "b"];
export const UNO_GRACE_MS = 4000;

function newDeck() {
  const d = [];
  for (const c of COLORS) {
    d.push(`${c}0a`);
    for (const v of "123456789svd") d.push(`${c}${v}a`, `${c}${v}b`);
  }
  for (const k of "abcd") d.push(`ww${k}`, `wf${k}`);
  return d; // 108
}
const isWild = (c) => c[0] === "w";
export const playable = (s, c) => isWild(c) || c[0] === s.color || c[1] === s.top[1];

const next = (s, from, k = 1) => (((from + s.dir * k) % s.n) + s.n) % s.n;

function drawCards(s, seat, k) {
  let got = 0;
  for (; got < k; got++) {
    if (!s.deck.length) {
      s.deck = shuffle(s.pile);
      s.pile = [];
    }
    if (!s.deck.length) break;
    s.hands[seat].push(s.deck.pop());
  }
  if (s.hands[seat].length > 1) s.uno[seat] = false;
  return got;
}
function penalty(s) {
  const seat = s.pend.seat;
  s.pend = null;
  drawCards(s, seat, 2);
  emit(s, "penalty", { seat });
}

export default {
  create({ n, first = 0 }) {
    const deck = shuffle(newDeck());
    const hands = range(n).map(() => deck.splice(0, 7));
    const k = deck.findIndex((c) => /\d/.test(c[1]));
    const [top] = deck.splice(k, 1);
    return { n, hands, deck, pile: [], top, color: top[0], dir: 1, t: first % n, drawn: null, uno: Array(n).fill(false), pend: null };
  },
  turn: (s) => s.t,
  view(s, seat) {
    const { hands, deck, pile, drawn, ...pub } = s;
    const mine = hands[seat] || [];
    return {
      ...pub,
      deckCount: deck.length,
      counts: hands.map((h) => h.length),
      hand: mine,
      drawn: seat === s.t ? drawn : null,
      can: seat === s.t ? mine.filter((c) => (drawn ? c === drawn : playable(s, c))) : [],
    };
  },
  /** ضغط زر أونو مسموح خارج الدور */
  free: (a) => a.type === "uno",
  act(s, seat, a) {
    const hand = s.hands[seat];
    if (a.type === "uno") {
      const ok = s.pend?.seat === seat || (hand.length === 2 && s.t === seat && hand.some((c) => playable(s, c)));
      if (!ok) bad("اضغط «آخر ورقة» لما يبقى معك ورقة واحدة");
      if (s.uno[seat]) return;
      s.uno[seat] = true;
      if (s.pend?.seat === seat) s.pend = null;
      emit(s, "uno", { seat });
      return;
    }
    // تصرّف قبل ما يقول أونو: يعاقب أولاً
    if (s.pend?.seat === seat) penalty(s);
    if (a.type === "draw") {
      if (s.drawn) bad("سحبت ورقة، العبها أو مرر");
      const got = drawCards(s, seat, 1);
      const c = got ? hand[hand.length - 1] : null;
      emit(s, "draw", { seat, k: got });
      if (c && playable(s, c)) s.drawn = c;
      else s.t = next(s, seat);
      return;
    }
    if (a.type === "pass") {
      if (!s.drawn) bad("اسحب ورقة أولاً");
      s.drawn = null;
      s.t = next(s, seat);
      return;
    }
    if (a.type !== "play") bad("حركة غير صحيحة");
    const i = hand.indexOf(a.card);
    if (i < 0) bad("هذه الورقة ليست معك");
    if (s.drawn && a.card !== s.drawn) bad("تقدر تلعب الورقة اللي سحبتها فقط");
    if (!playable(s, a.card)) bad("الورقة لا تطابق اللون ولا الرقم");
    if (isWild(a.card) && !COLORS.includes(a.color)) bad("اختر لوناً");
    if (a.uno && hand.length === 2) s.uno[seat] = true;
    hand.splice(i, 1);
    s.pile.push(s.top);
    s.top = a.card;
    s.color = isWild(a.card) ? a.color : a.card[0];
    s.drawn = null;
    emit(s, "play", { seat, card: a.card, color: s.color });
    if (!hand.length) {
      s.winner = seat;
      return;
    }
    if (hand.length === 1) {
      if (s.uno[seat]) emit(s, "uno", { seat });
      else s.pend = { seat, until: Date.now() + UNO_GRACE_MS };
    }
    const v = a.card[1];
    let skip = 1;
    if (v === "v") {
      s.dir = -s.dir;
      if (s.n === 2) skip = 2;
    }
    if (v === "s") skip = 2;
    if (v === "d" || v === "f") {
      const victim = next(s, seat);
      const k = v === "d" ? 2 : 4;
      if (s.pend?.seat === victim) penalty(s);
      drawCards(s, victim, k);
      emit(s, "hit", { seat: victim, by: seat, k });
      skip = 2;
    } else if (skip === 2) emit(s, "skip", { seat: next(s, seat) });
    s.t = next(s, seat, skip);
  },
  tick(s, now) {
    if (s.winner == null && s.pend && now >= s.pend.until) {
      penalty(s);
      return true;
    }
    return false;
  },
  over(s) {
    if (s.winner == null) return null;
    const val = (c) => (isWild(c) ? 50 : /\d/.test(c[1]) ? +c[1] : 20);
    const pts = s.hands.map((h) => h.reduce((x, c) => x + val(c), 0));
    return { winners: [s.winner], scores: pts.map((p, i) => (i === s.winner ? pts.reduce((x, y) => x + y, 0) : 0)) };
  },
  bot(s, seat, level) {
    const hand = s.hands[seat];
    const can = s.drawn ? [s.drawn] : hand.filter((c) => playable(s, c));
    if (!can.length) return { type: s.drawn ? "pass" : "draw" };
    const count = Object.fromEntries(COLORS.map((c) => [c, hand.filter((x) => x[0] === c).length]));
    const color = level === "easy" ? pick(COLORS) : best(COLORS, (c) => count[c]);
    const danger = s.hands[next(s, seat)].length <= 2;
    const score = (c) => {
      let v = Math.random() * (level === "medium" ? 3 : 0.5);
      if (isWild(c)) v -= danger && c[1] === "f" ? -8 : hand.length <= 2 ? 0 : 6;
      else {
        v += count[c[0]] * 0.8;
        if ("svd".includes(c[1])) v += danger ? 6 : level === "hard" ? 0.5 : 1;
        else v += +c[1] * 0.1;
      }
      return v;
    };
    const card = level === "easy" ? pick(can) : best(can, score);
    const remembers = { easy: 0.6, medium: 0.85, hard: 1 }[level] ?? 1;
    return { type: "play", card, color, uno: hand.length === 2 && Math.random() < remembers };
  },
};
