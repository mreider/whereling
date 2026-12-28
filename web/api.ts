import type { RoundView } from "../shared/engine";

export interface DayView {
  day: string;
  rounds: RoundView[];
  score: number;
  finished: boolean;
}
export interface Api {
  today(): Promise<DayView>;
  submit(day: string, id: string, codes: string[]): Promise<DayView>;
  /** Only in the solo build, where you can move between the pilot sets. */
  solo?: { label(): string; other(): number; next(): void };
}

async function call(path: string, body?: unknown): Promise<DayView> {
  const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const data = (await res.json().catch(() => ({}))) as DayView & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Could not reach the game. Please try again.");
  return data;
}

export const httpApi: Api = {
  today: () => call("/api/today"),
  submit: (day, id, codes) => call("/api/submit", { day, id, codes }),
};
