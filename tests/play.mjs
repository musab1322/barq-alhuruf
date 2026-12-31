import assert from "node:assert/strict";
import { LOGIC } from "../games/index.mjs";
import { HOME } from "../games/jackaroo.mjs";
import { readSet } from "../games/rummy.mjs";

export const LV = ["easy", "medium", "hard"];

function invariants(id, s) {
  if (id === "uno") {
    const all = [...s.deck, ...s.pile, s.top, ...s.hands.flat()];
    assert.equal(all.length, 108);
    assert.equal(new Set(all).size, 108);
  }
  if (id === "rummy") {
    const all = [...s.pool, ...s.table.flat(), ...s.hands.flat()];
    assert.equal(all.length, 106);
    assert.equal(new Set(all).size, 106);
    assert.ok(s.table.every(readSet));
  }
  if (id === "jackaroo") {
    const track = s.m.flat().filter((x) => x >= 0 && x < HOME);
    assert.equal(new Set(track).size, track.length, "حجران في نفس الخانة");
    for (const ms of s.m) {
      const h = ms.filter((x) => x >= HOME);
      assert.equal(new Set(h).size, h.length);
      assert.ok(ms.every((x) => x === -1 || (x >= 0 && x < s.L) || (x >= HOME && x <= HOME + 3)));
    }
    assert.ok(s.hands[s.t].length > 0, "صاحب الدور بلا أوراق");
  }
}

export function play(id, n, levels, opts) {
  const g = LOGIC[id];
  let s = g.create({ n, first: n - 1, opts });
  let slow = 0;
  for (let k = 0; k < 20000; k++) {
    const o = g.over(s);
    if (o) return { o, k, slow, s };
    const seat = g.turn(s);
    const t0 = performance.now();
    const a = g.bot(s, seat, levels[seat % levels.length]);
    slow = Math.max(slow, performance.now() - t0);
    g.act(s, seat, JSON.parse(JSON.stringify(a)));
    if (g.tick) g.tick(s, Date.now() + (k % 3 ? 0 : 1e6));
    invariants(id, s);
    if (k % 25 === 0) s = JSON.parse(JSON.stringify(s)); // الحالة تصمد بعد الحفظ والاسترجاع
  }
  assert.fail(`${id} ${n} لم تنته`);
}

