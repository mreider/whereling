import type { Board } from "../shared/board";
import type { RoundView } from "../shared/engine";
import type { Wallet } from "../shared/wallet";

export interface DayView {
  day: string;
  rounds: RoundView[];
  score: number;
  /** The most anyone could score today. */
  best: number;
  finished: boolean;
  wallet: Wallet;
}
export interface Api {
  today(): Promise<DayView>;
  submit(day: string, id: string, codes: string[]): Promise<DayView>;
  /** Everyone's scores and answers. Only for a player who has finished the day. */
  board(day: string): Promise<Board>;
  wallet(action: "open" | "buy" | "wear" | "send" | "take" | "name", body?: Record<string, string>): Promise<Wallet>;
  /** Moves this browser to the wallet with that code. */
  enter(code: string): Promise<DayView>;
  /** Finds the player with a name. */
  who(name: string): Promise<{ name: string; avatar: string }>;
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
  wallet: (action, body = {}) => call<Wallet>(`/api/wallet/${action}`, body),
  enter: (code) => call("/api/wallet/enter", { code }),
  who: (name) => call(`/api/who?name=${encodeURIComponent(name)}`),
};
