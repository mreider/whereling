/** Plays each record many times with different habits, to check that points reward knowledge. */
import { load } from "./content";
import { newRound, RULES, submit } from "../shared/engine";
import type { Specimen } from "../shared/schema";

// Chance that a guess is right, by how surprising the answer the player is reaching for is.
const SKILL = {
  beginner: [0, 0.85, 0.55, 0.3, 0.1],
  regular: [0, 0.95, 0.8, 0.55, 0.25],
  expert: [0, 0.99, 0.93, 0.8, 0.55],
};
const TRIES = 20_000;

/** Picks the least or most surprising countries the player might know, and misses when they do not. */
function play(s: Specimen, skill: number[], reach: boolean) {
  const by = [...s.countries].sort((a, b) => (reach ? b.level - a.level : a.level - b.level));
  const codes = Array.from({ length: RULES.picks }, (_, i) => (by[i] && Math.random() < skill[by[i].level]! ? by[i].code : `miss${i}`));
  return submit(s, newRound(), codes).score;
}

const all = load();
const avg = (skill: number[], reach: boolean) =>
  all.reduce((t, s) => t + Array.from({ length: TRIES / 10 }, () => play(s, skill, reach)).reduce((a, b) => a + b, 0) / (TRIES / 10), 0) / all.length;

console.log("Average points per round\n" + "".padEnd(22) + Object.keys(SKILL).map((k) => k.padStart(9)).join(""));
for (const reach of [false, true])
  console.log((reach ? "Reaching for surprises" : "Safest first").padEnd(22) + Object.values(SKILL).map((k) => avg(k, reach).toFixed(1).padStart(9)).join(""));
