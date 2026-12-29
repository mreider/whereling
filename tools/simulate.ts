/** Plays each record many times with different habits, to check that points reward knowledge. */
import { load } from "./content";
import { newRound, RULES, submit } from "../shared/engine";
import { RESTING } from "../shared/resting";
import { NATURE, WORLD, type Specimen } from "../shared/schema";

// Chance that a guess is right, by how surprising the answer the player is reaching for is.
const SKILL = {
  beginner: [0, 0.85, 0.55, 0.3, 0.1],
  regular: [0, 0.95, 0.8, 0.55, 0.25],
  expert: [0, 0.99, 0.93, 0.8, 0.55],
};
const TRIES = 4_000;

/** Picks the least or most surprising countries the player might know, and misses when they do not. */
function play(s: Specimen, skill: number[], reach: boolean) {
  const by = [...s.countries].sort((a, b) => (reach ? b.level - a.level : a.level - b.level));
  const codes = Array.from({ length: RULES.picks }, (_, i) => (by[i] && Math.random() < skill[by[i].level]! ? by[i].code : `miss${i}`));
  return submit(s, newRound(), codes).score;
}

const every = load().filter((s) => !RESTING.has(s.id));
const avg = (all: Specimen[], skill: number[], reach: boolean) =>
  all.reduce((t, s) => t + Array.from({ length: TRIES / 10 }, () => play(s, skill, reach)).reduce((a, b) => a + b, 0) / (TRIES / 10), 0) / all.length;

const groups: [string, readonly string[]][] = [["Older wings", NATURE], ["Newer wings", WORLD], ...WORLD.map((w): [string, string[]] => [w, [w]])];
for (const [name, wings] of groups) {
  const all = every.filter((s) => wings.includes(s.wing));
  console.log(`Average points per round: ${name}`.padEnd(46) + Object.keys(SKILL).map((k) => k.padStart(9)).join(""));
  for (const reach of [false, true])
    console.log((reach ? "  Reaching for surprises" : "  Safest first").padEnd(46) + Object.values(SKILL).map((k) => avg(all, k, reach).toFixed(1).padStart(9)).join(""));
}
