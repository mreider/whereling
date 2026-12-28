import type { GuessKind, RoundView } from "../shared/engine";

export interface DayView {
  day: string;
  rounds: RoundView[];
  score: number;
  finished: boolean;
  kind?: GuessKind;
}
export interface Api {
  today(): Promise<DayView>;
  guess(day: string, id: string, code: string): Promise<DayView>;
  bank(day: string, id: string): Promise<DayView>;
  /** Only in the solo build, where you can move between the pilot sets. */
  solo?: { label(): string; next(): void; restart(): void };
}

async function call(path: string, body?: unknown): Promise<DayView> {
  const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const data = (await res.json().catch(() => ({}))) as DayView & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Could not reach the game. Please try again.");
  return data;
}

export const httpApi: Api = {
  today: () => call("/api/today"),
  guess: (day, id, code) => call("/api/guess", { day, id, code }),
  bank: (day, id) => call("/api/bank", { day, id }),
};
