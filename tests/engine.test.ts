import assert from "node:assert/strict";
import { test } from "node:test";
import { matchExact, suggest } from "../shared/countries";
import { bank, guess, newRound, pot, RoundClosed, RULES, view } from "../shared/engine";
import { pickDay } from "../shared/daily";
import type { Specimen } from "../shared/schema";
import { load } from "../tools/content";

const spec = (n: number) =>
  ({
    id: "x", specimen: "x", wing: "animals",
    countries: ["KE", "TZ", "IN", "DK", "FR", "GB"].slice(0, n).map((code, i) => ({ code, level: Math.min(i + 1, 4), sources: ["s"] })),
    disputed: [{ code: "GH", why: "w", sources: [] }], ruledOut: [], sources: [],
  }) as unknown as Specimen;
const play = (s: Specimen, codes: string[]) => codes.reduce((r, c) => guess(s, r, c).round, newRound());

test("right answers add to the pot and banking keeps it", () => {
  const s = spec(6);
  const r = play(s, ["KE", "IN"]);
  assert.equal(pot(r), RULES.points[1]! + RULES.points[3]!);
  assert.equal(bank(s, r).score, 45);
});
test("a miss loses the pot and closes the round", () => {
  const s = spec(6);
  const r = play(s, ["KE", "IN", "US"]);
  assert.deepEqual([r.status, r.score], ["lost", 0]);
  assert.throws(() => guess(s, r, "TZ"), RoundClosed);
  assert.throws(() => bank(s, r), RoundClosed);
});
test("disputed and repeated countries cost nothing", () => {
  const s = spec(6);
  const r = play(s, ["KE", "GH"]);
  assert.deepEqual([r.status, pot(r)], ["open", 5]);
  const again = guess(s, r, "KE");
  assert.equal(again.kind, "repeat");
  assert.equal(again.round, r);
});
test("the fifth country banks by itself", () => {
  const r = play(spec(6), ["KE", "TZ", "IN", "DK", "FR"]);
  assert.deepEqual([r.status, r.score], ["banked", 5 + 15 + 40 + 100 + 100]);
});
test("naming every country earns the bonus, but only on banking", () => {
  const s = spec(1);
  const r = play(s, ["KE"]);
  assert.equal(r.status, "open");
  assert.equal(bank(s, r).score, 5 + RULES.completeBonus);
});
test("an open round never shows answers", () => {
  for (const s of load()) {
    const shown = JSON.stringify(view(s, newRound()));
    for (const key of ["countries", "disputed", "ruledOut", "story", "fact", "sources", "credit", "url"]) assert.ok(!shown.includes(`"${key}"`), `${s.id} shows ${key}`);
  }
});
test("country matching", () => {
  assert.equal(matchExact("uk")?.code, "GB");
  assert.equal(matchExact("the gambia")?.code, "GM");
  assert.equal(matchExact("Cote d'Ivoire")?.code, "CI");
  assert.equal(matchExact("St. Lucia")?.code, "LC");
  assert.deepEqual(matchExact("falkland islands"), { label: "Falkland Islands", code: "GB", place: "Falkland Islands" });
  assert.equal(matchExact("Atlantis"), null);
  assert.equal(matchExact(""), null);
  assert.equal(suggest("nig")[0]!.label, "Niger");
  assert.ok(suggest("guinea").some((c) => c.code === "PG"));
  assert.equal(suggest("united")[0]!.label, "United Arab Emirates");
});
test("a day has one record per wing, never the same specimen twice, and depends on the secret", async () => {
  const all = load();
  for (let d = 1; d < 29; d++) {
    const ids = await pickDay(all, `2027-02-${String(d).padStart(2, "0")}`, "a");
    const set = ids.map((id) => all.find((s) => s.id === id)!);
    assert.equal(new Set(set.map((s) => s.wing)).size, 5);
    assert.equal(new Set(set.map((s) => s.specimen)).size, 5);
  }
  assert.deepEqual(await pickDay(all, "2027-02-01", "a"), await pickDay(all, "2027-02-01", "a"));
  const seeds = await Promise.all(["a", "b", "c", "d", "e", "f"].map((s) => pickDay(all, "2027-02-01", s)));
  assert.ok(new Set(seeds.map(String)).size > 1);
});
