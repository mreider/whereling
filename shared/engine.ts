import type { Specimen } from "./schema";

/** Check changes with tools/simulate.ts. */
export const RULES = {
  points: { 1: 5, 2: 15, 3: 40, 4: 100 } as Record<number, number>,
  /** Countries a player picks before submitting. */
  picks: 3,
  /** Sources disagree on these, so they earn the least a right answer can. */
  disputed: 5,
  completeBonus: 25,
};
export const LEVELS = ["", "Familiar", "Lesser known", "Surprising", "Astonishing"];

export interface Guess {
  code: string;
  kind: "found" | "miss" | "disputed";
  level?: number;
  points?: number;
}
export interface Round {
  /** Empty until the player submits. */
  guesses: Guess[];
  /** The first rounds ever saved say "banked" or "lost". Anything but "open" is over. */
  status: "open" | "done";
  score: number;
}
export const newRound = (): Round => ({ guesses: [], status: "open", score: 0 });
/** Rounds left half played under the old rules, one guess at a time, start again. */
export const resume = (r: Round | undefined): Round => (r && r.status !== "open" ? r : newRound());

export const found = (r: Round) => r.guesses.filter((g) => g.kind === "found");
/** Points for naming every country there is, on top of what each one earned. */
export const bonus = (r: Round) => r.score - r.guesses.reduce((t, g) => t + (g.points ?? 0), 0);

/** The most a round can bring: its three most surprising countries, and the extra when that is all of them. */
export function best(s: Pick<Specimen, "countries" | "disputed">): number {
  const top = s.countries.map((c) => RULES.points[c.level]!).sort((a, b) => b - a).slice(0, RULES.picks);
  const spare = Math.min(RULES.picks - top.length, s.disputed.length);
  return top.reduce((t, p) => t + p, 0) + spare * RULES.disputed + (s.countries.length <= RULES.picks ? RULES.completeBonus : 0);
}
/** Nothing could have scored more. Only known once the round is over. */
export const isTop = (v: RoundView) => !!v.reveal && v.round.score >= best(v.reveal);

export class RoundClosed extends Error {}

/** Score all of a player's picks at once. This ends the round. */
export function submit(s: Specimen, r: Round, codes: string[]): Round {
  if (r.status !== "open") throw new RoundClosed();
  if (codes.length !== RULES.picks || new Set(codes).size !== codes.length) throw new Error(`pick ${RULES.picks} different countries`);
  const guesses = codes.map((code): Guess => {
    const hit = s.countries.find((c) => c.code === code);
    if (hit) return { code, kind: "found", level: hit.level, points: RULES.points[hit.level]! };
    return s.disputed.some((c) => c.code === code) ? { code, kind: "disputed", points: RULES.disputed } : { code, kind: "miss", points: 0 };
  });
  const all = guesses.filter((g) => g.kind === "found").length === s.countries.length;
  return { guesses, status: "done", score: guesses.reduce((t, g) => t + g.points!, 0) + (all ? RULES.completeBonus : 0) };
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
