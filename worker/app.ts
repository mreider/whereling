import { isCountry } from "../shared/countries";
import { dayOf, pickDay } from "../shared/daily";
import { bank, guess, newRound, view, type GuessKind, type Round } from "../shared/engine";
import type { Specimen } from "../shared/schema";

export interface Env {
  DB: D1Database;
  /** Secret that orders the daily sets. Set with `wrangler secret put DAILY_SEED`. */
  DAILY_SEED?: string;
  /** Caps requests per address. Left out in tests. */
  LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const COOKIE = "gp";
const YEAR = 31_536_000;

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const hash = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

interface RunRow {
  rounds: string;
  score: number;
  finished: number;
  version: number;
}

export function createApp(specimens: Specimen[], now: () => number = Date.now) {
  const byId = new Map(specimens.map((s) => [s.id, s]));

  async function known(req: Request, db: D1Database): Promise<string | null> {
    const token = req.headers.get("cookie")?.match(/(?:^|;\s*)gp=([0-9a-f]{64})/)?.[1];
    if (!token) return null;
    const row = await db.prepare("SELECT id FROM players WHERE token_hash = ?").bind(await hash(token)).first<{ id: string }>();
    return row?.id ?? null;
  }

  /** Players are saved on their first guess, so visits and bots write nothing. */
  async function join(db: D1Database): Promise<{ id: string; setCookie: string }> {
    const fresh = hex(crypto.getRandomValues(new Uint8Array(32)));
    const id = crypto.randomUUID();
    await db.prepare("INSERT INTO players (id, token_hash, created_at) VALUES (?, ?, ?)").bind(id, await hash(fresh), now()).run();
    return { id, setCookie: `${COOKIE}=${fresh}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax` };
  }

  async function setFor(day: string, env: Env): Promise<Specimen[]> {
    const read = () => env.DB.prepare("SELECT specimen_ids FROM days WHERE day = ?").bind(day).first<{ specimen_ids: string }>();
    let row = await read();
    if (!row) {
      if (!env.DAILY_SEED) throw new HttpError(500, "DAILY_SEED is not set");
      const ids = await pickDay(specimens, day, env.DAILY_SEED);
      await env.DB.prepare("INSERT OR IGNORE INTO days (day, specimen_ids) VALUES (?, ?)").bind(day, JSON.stringify(ids)).run();
      row = await read();
    }
    return (JSON.parse(row!.specimen_ids) as string[]).map((id) => {
      const s = byId.get(id);
      if (!s) throw new HttpError(500, `record ${id} is missing`);
      return s;
    });
  }

  const loadRun = (db: D1Database, playerId: string, day: string) =>
    db.prepare("SELECT rounds, score, finished, version FROM runs WHERE player_id = ? AND day = ?").bind(playerId, day).first<RunRow>();

  const dayView = (day: string, set: Specimen[], rounds: Round[]) => ({
    day,
    rounds: set.map((s, i) => view(s, rounds[i]!)),
    score: rounds.reduce((t, r) => t + r.score, 0),
    finished: rounds.every((r) => r.status !== "open"),
  });

  async function today(env: Env, playerId: string | null) {
    const day = dayOf(now());
    const set = await setFor(day, env);
    const run = playerId && (await loadRun(env.DB, playerId, day));
    return dayView(day, set, run ? JSON.parse(run.rounds) : set.map(newRound));
  }

  /** Applies one move. The version check makes a double tap or a second tab harmless. */
  async function move(env: Env, playerId: string, body: { day?: unknown; id?: unknown }, act: (s: Specimen, r: Round) => { round: Round; kind?: GuessKind }) {
    const { day, id } = body;
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || typeof id !== "string") throw new HttpError(400, "bad request");
    for (let attempt = 0; attempt < 4; attempt++) {
      const run = await loadRun(env.DB, playerId, day);
      // A run started before midnight can be finished after it. A new one must be for today.
      if (!run && day !== dayOf(now())) throw new HttpError(409, "That day is over.");
      const set = await setFor(day, env);
      const i = set.findIndex((s) => s.id === id);
      if (i < 0) throw new HttpError(404, "That specimen is not in this set.");
      const rounds: Round[] = run ? JSON.parse(run.rounds) : set.map(newRound);
      if (rounds[i]!.status !== "open") return { kind: undefined, ...dayView(day, set, rounds) };
      const { round, kind } = act(set[i]!, rounds[i]!);
      if (round === rounds[i]) return { kind, ...dayView(day, set, rounds) };
      rounds[i] = round;
      const next = dayView(day, set, rounds);
      const saved = run
        ? await env.DB.prepare("UPDATE runs SET rounds = ?, score = ?, finished = ?, version = version + 1 WHERE player_id = ? AND day = ? AND version = ?")
            .bind(JSON.stringify(rounds), next.score, Number(next.finished), playerId, day, run.version)
            .run()
        : await env.DB.prepare("INSERT OR IGNORE INTO runs (player_id, day, rounds, score, finished) VALUES (?, ?, ?, ?, ?)")
            .bind(playerId, day, JSON.stringify(rounds), next.score, Number(next.finished))
            .run();
      if (saved.meta.changes) return { kind, ...next };
    }
    throw new HttpError(409, "Please try again.");
  }

  async function route(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (req.method === "GET" && path === "/api/today") return json(await today(env, await known(req, env.DB)));
    if (req.method === "POST" && (path === "/api/guess" || path === "/api/bank")) {
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "send JSON");
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") throw new HttpError(400, "bad request");
      const playerId = await known(req, env.DB);
      if (path === "/api/bank") {
        if (!playerId) throw new HttpError(400, "Nothing to bank yet.");
        return json(await move(env, playerId, body, (s, r) => {
          if (!r.guesses.some((g) => g.kind === "found")) throw new HttpError(400, "Nothing to bank yet.");
          return { round: bank(s, r) };
        }));
      }
      const code = body.code;
      if (!isCountry(code)) throw new HttpError(400, "unknown country");
      const act = (s: Specimen, r: Round) => guess(s, r, code);
      if (playerId) return json(await move(env, playerId, body, act));
      if (typeof body.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.day)) throw new HttpError(400, "bad request");
      if (body.day !== dayOf(now())) throw new HttpError(409, "That day is over.");
      if (!(await setFor(body.day, env)).some((s) => s.id === body.id)) throw new HttpError(404, "That specimen is not in this set.");
      const fresh = await join(env.DB);
      return json(await move(env, fresh.id, body, act), 200, { "set-cookie": fresh.setCookie });
    }
    throw new HttpError(404, "not found");
  }

  return {
    async fetch(req: Request, env: Env): Promise<Response> {
      try {
        const from = req.headers.get("cf-connecting-ip") ?? "local";
        if (env.LIMIT && !(await env.LIMIT.limit({ key: from })).success) throw new HttpError(429, "Too many tries. Please wait a minute.");
        return await route(req, env);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status);
        console.error(e);
        return json({ error: "Something went wrong." }, 500);
      }
    },
  };
}
