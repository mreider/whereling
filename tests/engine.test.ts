import assert from "node:assert/strict";
import { test } from "node:test";
import { matchExact, suggest } from "../shared/countries";
import { bonus, newRound, resume, RoundClosed, RULES, submit, view } from "../shared/engine";
import { dayNumber, dayOf, endOf } from "../shared/day";
import { pickDay } from "../shared/daily";
import type { Specimen } from "../shared/schema";
import { load } from "../tools/content";

const spec = (n: number) =>
  ({
    id: "x", specimen: "x", wing: "animals",
    countries: ["KE", "TZ", "IN", "DK", "FR", "GB"].slice(0, n).map((code, i) => ({ code, level: Math.min(i + 1, 4), sources: ["s"] })),
    disputed: [{ code: "GH", why: "w", sources: [] }], ruledOut: [], sources: [],
  }) as unknown as Specimen;
const play = (s: Specimen, codes: string[]) => submit(s, newRound(), codes);

test("right countries score by how surprising they are, and a wrong one takes nothing away", () => {
  const r = play(spec(6), ["KE", "US", "IN"]);
  assert.deepEqual([r.status, r.score, r.guesses.map((g) => g.points)], ["done", 45, [5, 0, 40]]);
});
test("a disputed country earns a little", () => {
  const r = play(spec(6), ["KE", "GH", "US"]);
  assert.deepEqual([r.score, r.guesses[1]!.kind], [5 + RULES.disputed, "disputed"]);
});
test("a round takes exactly three different countries, once", () => {
  const s = spec(6);
  assert.throws(() => play(s, ["KE", "IN"]));
  assert.throws(() => play(s, ["KE", "IN", "KE"]));
  assert.throws(() => submit(s, play(s, ["KE", "IN", "US"]), ["TZ", "DK", "FR"]), RoundClosed);
});
test("naming every country earns the bonus", () => {
  const r = play(spec(1), ["US", "KE", "GH"]);
  assert.deepEqual([r.score, bonus(r)], [5 + RULES.disputed + RULES.completeBonus, RULES.completeBonus]);
  assert.equal(bonus(play(spec(2), ["US", "KE", "GH"])), 0);
});
test("a round left half played under the old rules starts again, a finished one stays", () => {
  assert.deepEqual(resume({ guesses: [{ code: "KE", kind: "found", level: 1, points: 5 }], status: "open", score: 5 }), newRound());
  const old = { guesses: [], status: "banked", score: 12 } as never;
  assert.equal(resume(old), old);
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
test("sets do not repeat, and every question rests before it returns", async () => {
  const wings = ["animals", "plants", "earth", "gone", "invaders"] as const;
  const size = 30;
  const all = wings.flatMap((wing) => Array.from({ length: size }, (_, i) => ({ id: `${wing}-${i}`, specimen: `${wing}-${i}`, wing }) as Specimen));
  const seen = new Map<string, number>();
  const sets = new Set<string>();
  for (let d = 0; d < 365; d++) {
    const ids = await pickDay(all, new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10), "a");
    sets.add(String(ids));
    for (const id of ids) {
      if (seen.has(id)) assert.ok(d - seen.get(id)! > size / 2, `${id} came back after ${d - seen.get(id)!} days`);
      seen.set(id, d);
    }
  }
  assert.equal(sets.size, 365);
  assert.equal(seen.size, all.length);
});

test("the day changes at midnight in New York, in winter and summer", () => {
  assert.equal(dayOf(Date.parse("2027-01-10T04:59:59Z")), "2027-01-09");
  assert.equal(dayOf(Date.parse("2027-01-10T05:00:00Z")), "2027-01-10");
  assert.equal(dayOf(Date.parse("2027-07-10T04:00:00Z")), "2027-07-10");
  assert.equal(dayNumber("2026-12-28"), 1);
  for (let t = Date.parse("2027-01-01T12:00Z"), i = 0; i < 366; i++, t += 86_400_000) {
    const day = dayOf(t), end = endOf(day);
    assert.equal(dayOf(end - 1), day);
    assert.equal(dayNumber(dayOf(end)), dayNumber(day) + 1);
  }
});
test("no question comes back until all of them have been asked", async () => {
  const all = load(), days = all.length / 5, seen = new Set<string>();
  for (let d = 0; d < days; d++) for (const id of await pickDay(all, new Date(Date.UTC(2026, 11, 28 + d)).toISOString().slice(0, 10), "a")) seen.add(id);
  assert.ok(seen.size >= all.length - 5, `${seen.size} of ${all.length}`);
});
