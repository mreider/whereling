import { WINGS, type Specimen } from "./schema";

export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dayNumber = (day: string) => Math.floor(Date.parse(day + "T00:00:00Z") / 86_400_000);

/** Orders records by a hash of the secret, so the public repo does not reveal what comes next. */
async function rank(secret: string, id: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${secret}|${id}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * One record per wing for a day. The same specimen never appears twice in one day.
 * A wing goes through all its records, then through them again in a new order, so sets do not repeat.
 * Its two halves are shuffled apart, so a record rests for at least half a cycle before it returns.
 */
export async function pickDay(all: Specimen[], day: string, secret: string): Promise<string[]> {
  const n = dayNumber(day);
  const used = new Set<string>();
  const picked: string[] = [];
  for (const wing of WINGS) {
    const pool = await sorted(all.filter((s) => s.wing === wing), secret);
    if (!pool.length) continue;
    const half = Math.ceil(pool.length / 2);
    const cycle = `${secret}|${Math.floor(n / pool.length)}`;
    const order = [...(await sorted(pool.slice(0, half), cycle)), ...(await sorted(pool.slice(half), cycle))];
    const at = n % pool.length;
    const choice = [...order.slice(at), ...order.slice(0, at)].find((s) => !used.has(s.specimen)) ?? order[at]!;
    used.add(choice.specimen);
    picked.push(choice.id);
  }
  return picked;
}

async function sorted(list: Specimen[], secret: string): Promise<Specimen[]> {
  const ranked = await Promise.all(list.map(async (s) => ({ s, r: await rank(secret, s.id) })));
  return ranked.sort((a, b) => (a.r < b.r ? -1 : 1)).map((x) => x.s);
}
