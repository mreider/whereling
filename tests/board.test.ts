import assert from "node:assert/strict";
import { test } from "node:test";
import { boardOf, countsOf, highlights, shareOf } from "../shared/board";
import { newRound, submit } from "../shared/engine";
import type { Specimen } from "../shared/schema";

const s = {
  countries: [{ code: "KE", level: 1 }, { code: "TZ", level: 2 }, { code: "UG", level: 2 }, { code: "SO", level: 4 }],
  disputed: [{ code: "ET", why: "" }],
} as unknown as Specimen;

test("a round shows the player's answers, the favorite, the usual mistake and what nobody said", () => {
  const r = submit(s, newRound(), ["TZ", "ET", "FR"]);
  const list = highlights(s, r, { KE: 9, TZ: 4, ET: 1, FR: 1, IN: 6, CN: 2 });
  assert.deepEqual(list.map((e) => [e.code, e.kind, e.mine, e.note]), [
    ["KE", "found", false, "Top answer"], ["IN", "miss", false, "Top mistake"], ["TZ", "found", true, undefined],
    ["ET", "disputed", true, undefined], ["FR", "miss", true, undefined], ["SO", "found", false, "Nobody said it"],
  ]);
});
test("a player on their own still gets a board", () => {
  const r = submit(s, newRound(), ["KE", "TZ", "UG"]);
  const b = boardOf(countsOf([r]), 1, [], { initials: null, score: r.score });
  assert.deepEqual([b.players, b.me.rank, b.me.beat, b.average, b.rounds[0]!.allRight], [1, 1, null, r.score, 1]);
  assert.deepEqual(b.rounds[0]!.picks, { KE: 1, TZ: 1, UG: 1 });
  assert.equal(boardOf({}, 1, [], { initials: null, score: 5 }).players, 1);
});
test("shares are plain numbers for a few players, and percentages for many", () => {
  assert.deepEqual([shareOf(3, 7), shareOf(5, 10), shareOf(1, 400), shareOf(0, 400)], ["3/7", "50%", "<1%", "0%"]);
});
