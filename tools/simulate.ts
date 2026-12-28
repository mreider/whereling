/** Plays each record many times with different habits, to check that points reward judgment. */
import { load } from "./content";
import { bank, found, guess, newRound, RULES } from "../shared/engine";
import type { Specimen } from "../shared/schema";

// Chance that a guess is right, by how surprising the answer the player is reaching for is.
const SKILL = {
  beginner: [0, 0.85, 0.55, 0.3, 0.1],
  regular: [0, 0.95, 0.8, 0.55, 0.25],
  expert: [0, 0.99, 0.93, 0.8, 0.55],
};
const TRIES = 20_000;

function play(s: Specimen, skill: number[], stopAt: number, reach: boolean) {
  let r = newRound();
  while (r.status === "open") {
    const left = s.countries.filter((c) => !r.guesses.some((g) => g.code === c.code)).sort((a, b) => a.level - b.level);
    if (found(r).length >= stopAt) return bank(s, r).score;
    // A sole-country record looks no different to the player, so running out of answers is a miss.
    const target = reach ? left.at(-1) : left[0];
    if (!target || Math.random() > skill[target.level]!) return 0;
    r = guess(s, r, target.code).round;
  }
  return r.score;
}

const all = load();
const avg = (skill: number[], stop: number, reach: boolean) =>
  all.reduce((t, s) => t + Array.from({ length: TRIES / 10 }, () => play(s, skill, stop, reach)).reduce((a, b) => a + b, 0) / (TRIES / 10), 0) / all.length;

console.log("Average points per round. Rows stop after N countries.\n");
for (const reach of [false, true]) {
  console.log(reach ? "Reaching for surprises first" : "Safest answers first");
  console.log("stop at   " + Object.keys(SKILL).map((k) => k.padStart(9)).join(""));
  for (let n = 1; n <= RULES.maxCountries; n++)
    console.log(String(n).padEnd(10) + Object.values(SKILL).map((k) => avg(k, n, reach).toFixed(1).padStart(9)).join(""));
  console.log();
}
