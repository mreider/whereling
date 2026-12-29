import assert from "node:assert/strict";
import { test } from "node:test";
import { matchExact, suggest } from "../shared/countries";
import { best, bonus, isTop, newRound, resume, RoundClosed, RULES, submit, view, type Round, type RoundView } from "../shared/engine";
import { dayNumber, dayOf, endOf } from "../shared/day";
import { pickDay } from "../shared/daily";
import { RESTING } from "../shared/resting";
import { NATURE, WINGS, type Specimen } from "../shared/schema";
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
const dateOf = (n: number) => new Date(Date.UTC(2026, 11, 28 + n)).toISOString().slice(0, 10);
const group = (s: Specimen) => ((NATURE as readonly string[]).includes(s.wing) ? "nature" : "world");
test("a day has two questions about nature and three about the world, and depends on the secret", async () => {
  const all = load();
  for (let d = 0; d < 28; d++) {
    const ids = await pickDay(all, dateOf(d * 13), "a");
    const set = ids.map((id) => all.find((s) => s.id === id)!);
    assert.equal(new Set(set.map((s) => s.wing)).size, 5);
    assert.equal(new Set(set.map((s) => s.specimen)).size, 5);
    assert.equal(set.filter((s) => group(s) === "nature").length, 2);
  }
  assert.deepEqual(await pickDay(all, "2027-02-01", "a"), await pickDay(all, "2027-02-01", "a"));
  const seeds = await Promise.all(["a", "b", "c", "d", "e", "f"].map((s) => pickDay(all, "2027-02-01", s)));
  assert.ok(new Set(seeds.map(String)).size > 1);
});
test("sets do not repeat, and every question rests before it returns", async () => {
  // Uneven on purpose, and with things that two wings share.
  const size: Record<string, number> = { animals: 20, plants: 16, earth: 12, gone: 18, invaders: 14, extremes: 14, made: 24, power: 12, people: 16, food: 22, culture: 14, language: 18 };
  const all = WINGS.flatMap((wing) => Array.from({ length: size[wing]! }, (_, i) => ({ id: `${wing}-${i}`, specimen: i < 3 ? `shared-${i}` : `${wing}-${i}`, wing }) as Specimen));
  const seen = new Map<string, number>(), times = new Map<string, number>();
  const sets = new Set<string>();
  for (let d = 0; d < 360; d++) {
    const ids = await pickDay(all, dateOf(d), "a");
    assert.equal(new Set(ids.map((id) => all.find((s) => s.id === id)!.specimen)).size, 5);
    sets.add(String([...ids].sort()));
    for (const id of ids) {
      if (seen.has(id)) assert.ok(d - seen.get(id)! > 8, `${id} came back after ${d - seen.get(id)!} days`);
      seen.set(id, d);
      times.set(id, (times.get(id) ?? 0) + 1);
    }
  }
  assert.equal(sets.size, 360);
  assert.equal(seen.size, all.length);
  assert.deepEqual([...new Set(times.values())], [9]);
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
test("all 900 questions come up once in the first 180 days, and the resting ones never", async () => {
  const all = load(), seen = new Map<string, number>();
  const things = new Map(all.map((s) => [s.id, s.specimen]));
  for (let d = 0; d < 180; d++) {
    const ids = await pickDay(all, dateOf(d), "a");
    assert.equal(new Set(ids.map((id) => things.get(id))).size, 5, String(ids));
    for (const id of ids) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  for (const id of RESTING) assert.ok(all.some((s) => s.id === id) && !seen.has(id), id);
  assert.equal(seen.size, all.length - RESTING.size);
  assert.equal(seen.size, 900);
  assert.ok([...seen.values()].every((n) => n === 1));
});
test("the highest score is the three most surprising countries, with the extra when there are no more", () => {
  assert.equal(best(spec(6)), 300);
  assert.equal(best(spec(3)), 5 + 15 + 40 + RULES.completeBonus);
  assert.equal(best(spec(1)), 5 + RULES.disputed + RULES.completeBonus);
  const seen = (round: Round) => ({ round, reveal: round.status === "open" ? undefined : spec(3) }) as unknown as RoundView;
  assert.equal(isTop(seen(play(spec(3), ["KE", "TZ", "IN"]))), true);
  assert.equal(isTop(seen(play(spec(3), ["KE", "TZ", "US"]))), false);
  assert.equal(isTop(seen(newRound())), false);
});
test("after 180 days the same questions come back in other company", async () => {
  const all = load(), lap = async (from: number) => (await Promise.all(Array.from({ length: 180 }, (_, d) => pickDay(all, dateOf(from + d), "a")))).map((ids) => [...ids].sort());
  const [first, second, third] = [await lap(0), await lap(180), await lap(360)];
  for (const l of [second, third]) assert.deepEqual(new Set(l.flat()), new Set(first.flat()));
  assert.equal(new Set([...first, ...second, ...third].map(String)).size, 540, "no set of five comes twice");
  // And each one has had a rest.
  const days = new Map<string, number[]>();
  [...first, ...second, ...third].forEach((ids, d) => ids.forEach((id) => days.set(id, [...(days.get(id) ?? []), d])));
  const gaps = [...days.values()].flatMap((l) => l.slice(1).map((d, i) => d - l[i]!));
  assert.ok(Math.min(...gaps) > 60, `the shortest rest is ${Math.min(...gaps)} days`);
});
