import assert from "node:assert/strict";
import { test } from "node:test";
import { matchExact, suggest } from "../shared/countries";
import { guess, newRound, RoundClosed, RULES, view } from "../shared/engine";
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

test("right countries score by how surprising they are", () => {
  const r = play(spec(6), ["KE", "IN"]);
  assert.deepEqual([r.status, r.score], ["open", 45]);
});
test("a wrong country uses a try and keeps the points", () => {
  const r = play(spec(6), ["KE", "IN", "US"]);
  assert.deepEqual([r.status, r.score], ["open", 45]);
});
test("the round ends after five tries, right or wrong", () => {
  const s = spec(6);
  const r = play(s, ["KE", "US", "IN", "CA", "BR"]);
  assert.deepEqual([r.status, r.score], ["done", 45]);
  assert.throws(() => guess(s, r, "TZ"), RoundClosed);
});
test("disputed and repeated countries use no try", () => {
  const s = spec(6);
  const r = play(s, ["KE", "GH", "US", "CA", "BR"]);
  assert.equal(r.status, "open");
  const again = guess(s, r, "KE");
  assert.equal(again.kind, "repeat");
  assert.equal(again.round, r);
});
test("naming every country ends the round with the bonus", () => {
  const r = play(spec(1), ["US", "KE"]);
  assert.deepEqual([r.status, r.score], ["done", 5 + RULES.completeBonus]);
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
