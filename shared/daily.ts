import { dayNumber } from "./day";
import { RESTING } from "./resting";
import { NATURE, WORLD, type Specimen, type Wing } from "./schema";

/** What makes up a day: this many questions from each group, never two from the same wing. */
export const MIX: { wings: readonly Wing[]; a_day: number }[] = [
  { wings: NATURE, a_day: 3 },
  { wings: WORLD, a_day: 2 },
];

/** An endless row of numbers from 0 to 1 that nobody can guess without the secret. */
async function numbers(secret: string, count: number): Promise<() => number> {
  const parts = await Promise.all(
    Array.from({ length: Math.ceil(count / 16) }, (_, i) => crypto.subtle.digest("SHA-512", new TextEncoder().encode(`${secret}|${i}`))),
  );
  const row = parts.flatMap((p) => [...new Uint32Array(p)]);
  let at = 0;
  return () => row[at++ % row.length]! / 2 ** 32;
}
const shuffled = <T>(list: T[], next: () => number): T[] => list.map((x) => ({ x, r: next() })).sort((a, b) => a.r - b.r).map(({ x }) => x);

/**
 * Every day of one cycle, for one group of wings. All its questions come up once. Wings may hold different numbers of
 * them: each wing comes up as often as it needs to run out on the last day. The two halves of a wing are shuffled
 * apart, so a question rests for about half a cycle or more before it returns.
 * `taken` says which things another group already shows on a day.
 */
async function cycle(active: Specimen[], wings: readonly Wing[], a_day: number, days: number, turn: number, secret: string, taken: (n: number) => string[]) {
  const fixed = await numbers(`${secret}|${wings[0]}`, active.length);
  const next = await numbers(`${secret}|${wings[0]}|${turn}`, active.length + days * wings.length);
  const pools = wings.map((wing) => {
    const pool = shuffled(active.filter((s) => s.wing === wing), fixed);
    const half = Math.ceil(pool.length / 2);
    return [...shuffled(pool.slice(0, half), next), ...shuffled(pool.slice(half), next)];
  });
  const plan = Array.from({ length: days }, (_, d) => {
    const togo = days - d, used = new Set(taken(turn * days + d));
    const due = pools.map((pool) => ({ pool, due: pool.length >= togo ? 2 : pool.length ? pool.length / togo + next() * 0.4 : -1 }));
    return due.sort((a, b) => b.due - a.due).slice(0, a_day).filter((x) => x.pool.length).map(({ pool }) => {
      const [s] = pool.splice(Math.max(0, pool.findIndex((s) => !used.has(s.specimen))), 1);
      used.add(s!.specimen);
      return s!;
    });
  });
  // The same thing never appears twice in one day, such as coffee as a plant and coffee as a product. Near the end of a
  // cycle there may be nothing else left to pick, so that question trades places with one of the same wing on a day close by.
  const fits = (d: number, out: Specimen, into: Specimen) =>
    !taken(turn * days + d).includes(into.specimen) && plan[d]!.every((s) => s === out || s.specimen !== into.specimen);
  for (let d = 0; d < days; d++)
    for (const [i, s] of plan[d]!.entries()) {
      if (fits(d, s, s)) continue;
      const near = plan.map((_, o) => o).filter((o) => o !== d).sort((a, b) => Math.abs(a - d) - Math.abs(b - d));
      for (const o of near) {
        const j = plan[o]!.findIndex((t) => t.wing === s.wing && fits(d, s, t) && fits(o, t, s));
        if (j < 0) continue;
        [plan[d]![i], plan[o]![j]] = [plan[o]![j]!, s];
        break;
      }
    }
  return plan;
}

/** The questions for a day, in the order they are asked. The public repo has them all, so only the secret hides what comes next. */
export async function pickDay(all: Specimen[], day: string, secret: string): Promise<string[]> {
  const n = Math.max(0, dayNumber(day) - 1);
  const shown = new Map<number, Specimen[]>();
  let from = n, to = n;
  // The last group goes first to find which days its cycle covers, since it has to know what the others show then.
  const groups = MIX.map(({ wings, a_day }) => {
    const active = all.filter((s) => wings.includes(s.wing) && !RESTING.has(s.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const filled = wings.filter((w) => active.some((s) => s.wing === w)), each = Math.min(a_day, filled.length);
    return { active, filled, each, days: each ? Math.floor(active.length / each) : 0 };
  }).filter((g) => g.days);
  for (const g of [...groups].reverse()) { from = Math.floor(from / g.days) * g.days; to = Math.floor(to / g.days) * g.days + g.days - 1; }
  for (const { active, filled, each, days } of groups)
    for (let turn = Math.floor(from / days); turn * days <= to; turn++)
      for (const [d, set] of (await cycle(active, filled, each, days, turn, secret, (i) => (shown.get(i) ?? []).map((s) => s.specimen))).entries())
        shown.set(turn * days + d, [...(shown.get(turn * days + d) ?? []), ...set]);
  const today = (shown.get(n) ?? []).map((s) => s.id);
  return shuffled(today, await numbers(`${secret}|${day}`, today.length));
}
