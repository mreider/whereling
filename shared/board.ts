import type { Guess, Reveal, Round } from "./engine";

/**
 * What everyone did on one day, as flat counts that can simply be added up:
 * n players who finished, t points in total, h<score> players with that score, and for round i
 * p<i> points in total, a<i> players with every pick right, <i><country> players who picked it.
 */
export type Counts = Record<string, number>;
export function countsOf(rounds: Round[]): Counts {
  const total = rounds.reduce((t, r) => t + r.score, 0);
  const c: Counts = { n: 1, t: total, [`h${total}`]: 1 };
  rounds.forEach((r, i) => {
    c[`p${i}`] = r.score;
    if (r.guesses.length && r.guesses.every((g) => g.kind !== "miss")) c[`a${i}`] = 1;
    for (const g of r.guesses) c[`${i}${g.code}`] = 1;
  });
  return c;
}

export const TOP = 10;
export interface Row { initials: string; score: number; me: boolean }
/** The end of a day, for a player who has finished it. */
export interface Board {
  top: Row[];
  me: { initials: string | null; score: number; rank: number; /** Percent of the other players with fewer points, or null when there are none. */ beat: number | null };
  players: number;
  average: number;
  rounds: { average: number; allRight: number; picks: Record<string, number> }[];
}
export function boardOf(counts: Counts, rounds: number, top: Row[], me: { initials: string | null; score: number }): Board {
  // Someone who finished just before the first count was kept is not in it.
  const players = Math.max(1, counts.n ?? 0);
  let above = 0, below = 0;
  for (const [k, v] of Object.entries(counts)) {
    if (k[0] !== "h") continue;
    if (Number(k.slice(1)) > me.score) above += v;
    else if (Number(k.slice(1)) < me.score) below += v;
  }
  return {
    top,
    me: { ...me, rank: above + 1, beat: players > 1 ? Math.floor((below / (players - 1)) * 100) : null },
    players,
    average: counts.n ? Math.round(counts.t! / counts.n) : me.score,
    rounds: Array.from({ length: rounds }, (_, i) => ({
      average: Math.round((counts[`p${i}`] ?? 0) / players),
      allRight: counts[`a${i}`] ?? 0,
      picks: Object.fromEntries(Object.entries(counts).filter(([k]) => new RegExp(`^${i}[A-Z]{2}$`).test(k)).map(([k, v]) => [k.slice(1), v])),
    })),
  };
}

/** Percentages of a handful of people say little, so small groups are shown as they are. */
export const shareOf = (count: number, players: number) =>
  players < 10 ? `${count}/${players}` : count && count / players < 0.01 ? "<1%" : `${Math.round((count / players) * 100)}%`;

/** Three letters can still be rude. */
const RUDE = new Set("ASS AZZ ARS BUM CUM COK COC COQ DIK DIC DIX DYK FAG FAP FUC FUK FUQ FUX FCK FKU GAY GOK GUK HOE HOR JAP JEW JIZ JIS KKK KIK KYK KNT KUM LIK NAZ NGR NIG NGA NIP PAK PIS PEE POO PUS RAP SEX SHT SHI SLT SUK SUC TIT TWT VAG WOG WTF WNK XXX CNT KUK KYS".split(" "));
export const initialsError = (s: unknown): string | null =>
  typeof s !== "string" || !/^[A-Z]{3}$/.test(s) ? "Use three letters." : RUDE.has(s) ? "Try other letters." : null;

export interface Entry {
  code: string;
  kind: Guess["kind"];
  level?: number;
  count: number;
  mine: boolean;
  /** Why it is worth a look. */
  note?: "Top answer" | "Top mistake" | "Rare find" | "Nobody said it";
}
/** The answers worth showing from one round, most named first: the player's own, the favorite, the usual mistake, and one that few or none thought of. */
export function highlights(reveal: Pick<Reveal, "countries" | "disputed">, round: Round, picks: Record<string, number>, most = 6): Entry[] {
  const mine = new Set(round.guesses.map((g) => g.code));
  const entry = (code: string): Entry => {
    const hit = reveal.countries.find((c) => c.code === code);
    const kind = hit ? "found" : reveal.disputed.some((d) => d.code === code) ? "disputed" : "miss";
    return { code, kind, level: hit?.level, count: Math.max(picks[code] ?? 0, mine.has(code) ? 1 : 0), mine: mine.has(code) };
  };
  const list: Entry[] = [...mine].map(entry);
  const add = (e: Entry | undefined, note?: Entry["note"]) => {
    if (!e) return;
    const old = list.find((x) => x.code === e.code);
    if (old) old.note ??= note;
    else if (list.length < most) list.push({ ...e, note });
  };
  const right = reveal.countries.map((c) => entry(c.code)).sort((a, b) => b.count - a.count || a.level! - b.level!);
  const said = right.filter((e) => e.count);
  add(said[0], "Top answer");
  add(Object.keys(picks).map(entry).filter((e) => e.kind === "miss").sort((a, b) => b.count - a.count || (a.code < b.code ? -1 : 1))[0], "Top mistake");
  const unsaid = right.filter((e) => !e.count).sort((a, b) => b.level! - a.level!)[0];
  if (unsaid) add(unsaid, "Nobody said it");
  else if (said.length > 3) add([...said].sort((a, b) => a.count - b.count || b.level! - a.level!)[0], "Rare find");
  for (const e of said) add(e);
  return list.sort((a, b) => b.count - a.count || Number(b.mine) - Number(a.mine));
}
