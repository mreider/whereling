import type { Specimen } from "./schema";

/** Tuned with tools/simulate.ts. */
export const RULES = {
  points: { 1: 5, 2: 15, 3: 40, 4: 100 } as Record<number, number>,
  maxCountries: 5,
  completeBonus: 25,
};
export const LEVELS = ["", "Familiar", "Lesser known", "Surprising", "Astonishing"];

export type GuessKind = "found" | "miss" | "disputed" | "repeat";
export interface Guess {
  code: string;
  kind: Exclude<GuessKind, "repeat">;
  level?: number;
  points?: number;
}
export interface Round {
  guesses: Guess[];
  status: "open" | "banked" | "lost";
  score: number;
}
export const newRound = (): Round => ({ guesses: [], status: "open", score: 0 });

export const found = (r: Round) => r.guesses.filter((g) => g.kind === "found");
export const pot = (r: Round) => found(r).reduce((t, g) => t + g.points!, 0);

export class RoundClosed extends Error {}

/** Bank the pot. Naming every country earns a bonus. */
export function bank(s: Specimen, r: Round): Round {
  if (r.status !== "open") throw new RoundClosed();
  const n = found(r).length;
  const bonus = n > 0 && n === s.countries.length ? RULES.completeBonus : 0;
  return { ...r, status: "banked", score: pot(r) + bonus };
}

/** Name a country. The pot banks itself at the limit; a miss loses it. */
export function guess(s: Specimen, r: Round, code: string): { round: Round; kind: GuessKind } {
  if (r.status !== "open") throw new RoundClosed();
  if (r.guesses.some((g) => g.code === code)) return { round: r, kind: "repeat" };
  const hit = s.countries.find((c) => c.code === code);
  const kind = hit ? "found" : s.disputed.some((c) => c.code === code) ? "disputed" : "miss";
  const g: Guess = hit ? { code, kind: "found", level: hit.level, points: RULES.points[hit.level]! } : { code, kind };
  const next: Round = { ...r, guesses: [...r.guesses, g] };
  if (kind === "miss") return { round: { ...next, status: "lost", score: 0 }, kind };
  if (kind === "found" && found(next).length >= RULES.maxCountries) return { round: bank(s, next), kind };
  return { round: next, kind };
}

/** What a player may see before the round ends. Never includes answers or how many there are. */
export const question = (s: Specimen) => ({
  id: s.id,
  specimen: s.specimen,
  wing: s.wing,
  name: s.name,
  scientific: s.scientific,
  question: s.question,
  tag: s.tag,
  rule: s.rule,
  // The credit and link wait for the reveal: file names often say where a picture is from.
  image: { file: s.image.file, alt: s.image.alt },
});
export type Question = ReturnType<typeof question>;

/** Everything shown after the round ends. */
export const reveal = (s: Specimen) => ({
  countries: s.countries,
  disputed: s.disputed,
  ruledOut: s.ruledOut,
  story: s.story,
  fact: s.fact,
  sources: s.sources,
  image: s.image,
});
export type Reveal = ReturnType<typeof reveal>;

export interface RoundView {
  question: Question;
  round: Round;
  reveal?: Reveal;
}
export const view = (s: Specimen, r: Round): RoundView =>
  r.status === "open" ? { question: question(s), round: r } : { question: question(s), round: r, reveal: reveal(s) };
