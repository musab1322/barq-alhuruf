import assert from "node:assert/strict";
import { test } from "node:test";
import { play } from "./play.mjs";

/** الصعب لازم يغلب السهل في أغلب المباريات (كل طرف يبدأ نصفها) */
export const strength = (id, N) =>
  test(`${id}: الصعب أقوى من السهل`, () => {
    let hard = 0;
    let easy = 0;
    for (let r = 0; r < N; r++) {
      const w = play(id, 2, r % 2 ? ["hard", "easy"] : ["easy", "hard"]).o.winners;
      if (w.length !== 1) continue;
      if (w[0] === (r % 2 ? 0 : 1)) hard++;
      else easy++;
    }
    console.log(`   ${id}: صعب ${hard} - سهل ${easy}`);
    assert.ok(hard > easy);
  });
