import assert from "node:assert/strict";
import { test } from "node:test";
import { LOGIC } from "../games/index.mjs";
import { GAMES } from "../games/meta.mjs";
import { movesFor } from "../games/jackaroo.mjs";
import { checkPlay, readSet } from "../games/rummy.mjs";
import { LV, play } from "./play.mjs";

for (const m of GAMES.filter((x) => !x.external))
  test(`${m.id}: مباريات كاملة بكل الأحجام والمستويات`, () => {
    let slow = 0;
    let moves = 0;
    let games = 0;
    for (const n of m.sizes)
      for (const opts of m.options ? [{}, { teams: true }] : [{}])
        for (let r = 0; r < 6; r++) {
          const x = play(m.id, n, r < 3 ? [LV[r]] : LV, opts);
          slow = Math.max(slow, x.slow);
          moves += x.k;
          games++;
        }
    console.log(`   ${m.id}: ${games} مباراة، متوسط ${Math.round(moves / games)} حركة، أبطأ تفكير ${slow.toFixed(0)}ms`);
    assert.ok(slow < 400, `بطيء ${slow}`);
  });

test("العرض لا يكشف أوراق الآخرين", () => {
  for (const id of ["uno", "rummy", "jackaroo"]) {
    const s = LOGIC[id].create({ n: 2 });
    const text = JSON.stringify(LOGIC[id].view(s, 0));
    const { top } = s;
    for (const c of s.hands[1]) assert.ok(c === top || !text.includes(`"${c}"`), `${id} كشف ${c}`);
    assert.ok(!("deck" in LOGIC[id].view(s, 0)) && !("pool" in LOGIC[id].view(s, 0)));
  }
});

test("رومي: صحة المجموعات", () => {
  const ok = [["r7a", "b7a", "k7a"], ["r8a", "r9a", "r10a"], ["k8a", "j1", "k10a"], ["r12a", "r13a", "j1"], ["j1", "j2", "r1a"], ["r7a", "r5a", "r6b"]];
  const no = [["r7a", "r7b", "b7a"], ["r12a", "r13a", "r1a"], ["r1a", "r2a"], ["r1a", "b2a", "r3a"], ["r7a", "b7a", "k7a", "y7a", "j1"], ["r1a", "r5a", "j1"]];
  for (const x of ok) assert.ok(readSet(x), x.join());
  for (const x of no) assert.equal(readSet(x), null, x.join());
  assert.equal(readSet(["r12a", "r13a", "j1"]).points, 36);
});

test("رومي: النزول الأول 30 ومن اليد فقط", () => {
  const T = [["r1a", "r2a", "r3a"]];
  assert.deepEqual(checkPlay(T, ["b1a", "b2a", "b3a"], false, [...T, ["b1a", "b2a", "b3a"]]).args, [30, 6]);
  assert.match(checkPlay(T, ["r4a"], false, [["r1a", "r2a", "r3a", "r4a"]]).error, /قطعك/);
  assert.ok(checkPlay(T, ["r4a"], true, [["r1a", "r2a", "r3a", "r4a"]]).table);
  assert.match(checkPlay(T, ["b10a", "b11a", "b12a"], true, [["b10a", "b11a", "b12a"]]).error, /تبقى/);
  assert.match(checkPlay(T, [], true, [...T, ["k1a", "k2a", "k3a"]]).error, /صحيحة/);
});

test("أونو: نسيان الزر يسحب ورقتين، والضغط يحمي", () => {
  const g = LOGIC.uno;
  const mk = () => ({ ...g.create({ n: 2 }), hands: [["r1a", "r2a"], ["r3a", "b4a"]], top: "r9a", color: "r", t: 0 });
  let s = mk();
  g.act(s, 0, { type: "play", card: "r1a" });
  assert.equal(s.pend.seat, 0);
  assert.ok(g.tick(s, Date.now() + 5000));
  assert.equal(s.hands[0].length, 3);
  s = mk();
  g.act(s, 0, { type: "play", card: "r1a" });
  g.act(s, 0, { type: "uno" });
  assert.equal(g.tick(s, Date.now() + 5000), false);
  assert.equal(s.hands[0].length, 1);
  s = mk();
  g.act(s, 0, { type: "uno" });
  g.act(s, 0, { type: "play", card: "r1a" });
  assert.equal(s.pend, null);
});

test("جاكارو: القواعد الأساسية", () => {
  const g = LOGIC.jackaroo;
  const s = g.create({ n: 4 });
  // حجر لاعب 1 على خانة خروجه محمي ويسد الطريق
  s.m = [[17, -1, -1, -1], [19, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];
  s.hands[0] = ["2S", "3S", "JS"];
  s.t = 0;
  assert.equal(movesFor(s, 0, "2S").length, 0);
  assert.equal(movesFor(s, 0, "3S").length, 0);
  assert.equal(movesFor(s, 0, "JS").length, 0);
  // K يقتل كل من في الطريق
  s.m[1][0] = -1;
  s.m[2] = [20, 25, 30, -1];
  s.hands[0] = ["KS"];
  const i = movesFor(s, 0, "KS").findIndex((m) => m.k === "move");
  g.act(s, 0, { type: "play", card: "KS", i });
  assert.deepEqual(s.m[2], [-1, -1, -1, -1]);
  // دخول البيت، والخطوة 4 للخلف
  s.m[0] = [73, -1, -1, -1];
  assert.deepEqual(movesFor(s, 0, "3S").map((m) => m.steps[0][2]).sort((a, b) => a - b), [0, 101]);
  assert.equal(movesFor(s, 0, "4S")[0].steps[0][2], 69);
  // لا يتخطى حجراً من لونه
  s.m[0] = [10, 12, -1, -1];
  assert.ok(!movesFor(s, 0, "3S").some((m) => m.steps[0][1] === 0));
});
