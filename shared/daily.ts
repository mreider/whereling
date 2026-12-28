import { WINGS, type Specimen } from "./schema";

export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const dayNumber = (day: string) => Math.floor(Date.parse(day + "T00:00:00Z") / 86_400_000);

/** Orders records by a hash of the secret, so the public repo does not reveal what comes next. */
async function rank(secret: string, id: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${secret}|${id}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** One record per wing for a day. The same specimen never appears twice in one day. */
export async function pickDay(all: Specimen[], day: string, secret: string): Promise<string[]> {
  const n = dayNumber(day);
  const used = new Set<string>();
  const picked: string[] = [];
  for (const wing of WINGS) {
    const ranked = await Promise.all(all.filter((s) => s.wing === wing).map(async (s) => ({ s, r: await rank(secret, s.id) })));
    if (!ranked.length) continue;
    ranked.sort((a, b) => (a.r < b.r ? -1 : 1));
    const order = ranked.map((_, i) => ranked[(n + i) % ranked.length]!.s);
    const choice = order.find((s) => !used.has(s.specimen)) ?? order[0]!;
    used.add(choice.specimen);
    picked.push(choice.id);
  }
  return picked;
}
