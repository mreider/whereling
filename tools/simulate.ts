/** Plays each record many times with different habits, to check that points reward knowledge. */
import { load } from "./content";
import { guess, newRound } from "../shared/engine";
import type { Specimen } from "../shared/schema";

// Chance that a guess is right, by how surprising the answer the player is reaching for is.
const SKILL = {
  beginner: [0, 0.85, 0.55, 0.3, 0.1],
  regular: [0, 0.95, 0.8, 0.55, 0.25],
  expert: [0, 0.99, 0.93, 0.8, 0.55],
};
const TRIES = 20_000;

/** Reaches for the least or most surprising country the player might know, and misses when they do not. */
function play(s: Specimen, skill: number[], reach: boolean) {
  let r = newRound();
  while (r.status === "open") {
    const left = s.countries.filter((c) => !r.guesses.some((g) => g.code === c.code)).sort((a, b) => a.level - b.level);
    const target = reach ? left.at(-1)! : left[0]!;
    r = guess(s, r, Math.random() < skill[target.level]! ? target.code : `miss${r.guesses.length}`).round;
  }
  return r.score;
}

const all = load();
const avg = (skill: number[], reach: boolean) =>
  all.reduce((t, s) => t + Array.from({ length: TRIES / 10 }, () => play(s, skill, reach)).reduce((a, b) => a + b, 0) / (TRIES / 10), 0) / all.length;

console.log("Average points per round\n" + "".padEnd(22) + Object.keys(SKILL).map((k) => k.padStart(9)).join(""));
for (const reach of [false, true])
  console.log((reach ? "Reaching for surprises" : "Safest first").padEnd(22) + Object.values(SKILL).map((k) => avg(k, reach).toFixed(1).padStart(9)).join(""));
