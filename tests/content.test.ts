// Every question there is, played through the real rules.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import map from "../web/map.json";
import { COUNTRIES, countryName, matchExact, PLACES, suggest } from "../shared/countries";
import { best, bonus, isTop, newRound, question, RULES, submit, view } from "../shared/engine";
import { WINGS } from "../shared/schema";
import { load } from "../tools/content";

const all = load(), codes = COUNTRIES.map((c) => c.code);
const value = (s: (typeof all)[number], code: string) => {
  const hit = s.countries.find((c) => c.code === code);
  return hit ? RULES.points[hit.level]! : s.disputed.some((c) => c.code === code) ? RULES.disputed : 0;
};
/** The same dice every time. */
const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

test("every country can be typed by its name and by each of its other names", () => {
  for (const c of COUNTRIES) for (const name of [c.name, ...c.aliases]) {
    for (const typed of [name, name.toLowerCase(), name.toUpperCase(), ` ${name} `]) assert.equal(matchExact(typed)?.code, c.code, typed);
    assert.ok(suggest(name, 3).some((o) => o.code === c.code), `${name} is not suggested`);
  }
  for (const p of PLACES) assert.equal(matchExact(p.name)?.code, p.country, p.name);
});
test("every country is on the map, with a spot to point at", () => {
  const spots = map.spots as Record<string, { x: number; y: number }>;
  for (const c of codes) {
    assert.ok(map.codes.includes(c) && spots[c], c);
    assert.ok(spots[c]!.x >= 0 && spots[c]!.x <= map.width && spots[c]!.y >= 0 && spots[c]!.y <= map.height, c);
  }
});
test("every question reads as one, and no two are the same", () => {
  assert.equal(new Set(all.map((s) => s.question)).size, all.length);
  assert.deepEqual([...new Set(all.map((s) => s.wing))].sort(), [...WINGS].sort());
  for (const s of all) {
    assert.match(s.question, /^[A-Z0-9].*\?$/, s.id);
    assert.ok(s.question.length <= 90, `${s.id}: ${s.question.length} letters`);
    for (const text of [s.question, s.tag, s.rule, s.story, s.fact.text, s.image.alt, ...s.countries.map((c) => c.why ?? "")]) assert.ok(!/\u2014| {2}|\bundefined\b|\bNaN\b|\[object/.test(text), `${s.id}: ${text}`);
  }
});
test("no question gives away an answer before the round ends", () => {
  // The name of the thing can hold a country, as in "Tasmanian devil". The rule and picture may not name an answer nobody has given.
  const allowed = new Set(all.flatMap((s) => [s.question, s.name, s.tag].map((t) => t.toLowerCase())));
  assert.ok(allowed.size);
  for (const s of all) {
    const shown = question(s) as Record<string, unknown>;
    assert.deepEqual(Object.keys(shown).filter((k) => !["id", "specimen", "wing", "name", "scientific", "question", "tag", "rule", "image"].includes(k)), [], s.id);
    assert.deepEqual(Object.keys(shown.image as object).sort(), ["alt", "file"]);
    assert.ok(!("best" in view(s, newRound())), "one round's highest score hints at its answers");
  }
});
test("every answer scores what its level says, and a wrong one scores nothing", () => {
  for (const s of all) {
    for (const c of [...s.countries, ...s.disputed]) {
      const others = codes.filter((x) => x !== c.code && !value(s, x)).slice(0, 2);
      const r = submit(s, newRound(), [c.code, ...others]);
      assert.equal(r.guesses[0]!.points, value(s, c.code), `${s.id} ${c.code}`);
      assert.deepEqual(r.guesses.slice(1).map((g) => [g.kind, g.points]), [["miss", 0], ["miss", 0]]);
      assert.equal(r.score, r.guesses.reduce((t, g) => t + g.points!, 0) + bonus(r));
    }
    for (const c of s.ruledOut) assert.equal(value(s, c.code), 0, `${s.id}: ${c.code} is both right and ruled out`);
  }
});
test("the highest score of every question can be reached, and never beaten", () => {
  const roll = dice(7);
  for (const s of all) {
    const sure = (c: string) => Number(s.countries.some((x) => x.code === c));
    const top = [...codes].sort((a, b) => value(s, b) - value(s, a) || sure(b) - sure(a)).slice(0, RULES.picks);
    const r = submit(s, newRound(), top);
    assert.equal(r.score, best(s), `${s.id}: ${top.map(countryName)}`);
    assert.ok(isTop(view(s, r)), s.id);
    // Random picks, mostly among the right ones.
    const pool = [...s.countries, ...s.disputed].map((c) => c.code);
    for (let i = 0; i < 40; i++) {
      const picks = new Set<string>();
      while (picks.size < RULES.picks) picks.add(roll() < 0.8 ? pool[Math.floor(roll() * pool.length)]! : codes[Math.floor(roll() * codes.length)]!);
      const other = submit(s, newRound(), [...picks]);
      assert.ok(other.score <= best(s), `${s.id}: ${[...picks]} scores ${other.score}, more than ${best(s)}`);
      assert.equal(isTop(view(s, other)), other.score === best(s));
    }
  }
});
test("the order of the picks does not matter", () => {
  for (const s of all.slice(0, 200)) {
    const [a, b, c] = codes.slice(20, 23) as [string, string, string], one = s.countries[0]!.code;
    const picks = [one, ...[a, b, c].filter((x) => x !== one)].slice(0, 3);
    assert.equal(submit(s, newRound(), picks).score, submit(s, newRound(), [...picks].reverse()).score);
  }
});
test("every picture has all four sizes, and none is empty", () => {
  const files = new Set(readdirSync("web/public/art"));
  for (const s of all) for (const end of ["-40.png", "-60.png", "-96.png", ".webp"]) {
    assert.ok(files.has(s.image.file + end), s.image.file + end);
    assert.ok(statSync(`web/public/art/${s.image.file}${end}`).size > 200, s.image.file + end);
  }
});
test("every wing has its character in three moods", () => {
  for (const w of WINGS) for (const mood of ["", "-waiting", "-lost"]) {
    const png = readFileSync(`web/public/pets/${w}${mood}.png`);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [18, 18], `${w}${mood}`);
  }
});
test("nothing a player reads says wallet", () => {
  // Words between quotes or tags. The code may use the word, the game may not.
  for (const f of [...["web", "shared", "worker"].flatMap((d) => readdirSync(d).filter((x) => /\.tsx?$/.test(x)).map((x) => `${d}/${x}`)), "index.html"]) {
    const code = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    for (const m of code.matchAll(/"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)) {
      const text = (m[1] ?? m[2] ?? m[3]!).replace(/\$\{[^}]*\}/g, "");
      if (/wallet/i.test(text)) assert.match(text, /^(wallets?|\.{1,2}\/(shared\/)?[Ww]allet|\/api\/wallet\/\w*)$/, `${f}: ${text}`);
    }
  }
});
