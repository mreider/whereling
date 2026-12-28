import type { Board } from "../shared/board";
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
  /** Everyone's scores and answers. Only for a player who has finished the day. */
  board(day: string): Promise<Board>;
  /** Puts three letters beside the player's score, once. */
  sign(day: string, initials: string): Promise<Board>;
  /** Only in the solo build, where you can move between the pilot sets. */
  solo?: { label(): string; other(): number; next(): void };
}

async function call<T = DayView>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Could not reach the game. Please try again.");
  return data;
}

export const httpApi: Api = {
  today: () => call("/api/today"),
  submit: (day, id, codes) => call("/api/submit", { day, id, codes }),
  board: (day) => call<Board>(`/api/board?day=${day}`),
  sign: (day, initials) => call<Board>("/api/sign", { day, initials }),
};
