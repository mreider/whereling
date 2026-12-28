import { boardOf, countsOf, initialsError, TOP, type Counts } from "../shared/board";
import { isCountry } from "../shared/countries";
import { dayOf, pickDay } from "../shared/daily";
import { resume, RULES, submit, view, type Round } from "../shared/engine";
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
  initials: string | null;
}
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
/** Adds one player's counts to the day's. It runs in one batch with the save, and only if that save changed something, so nobody counts twice. */
const TALLY = `INSERT INTO tallies (day, counts) SELECT ?1, ?2 WHERE changes() = 1
  ON CONFLICT (day) DO UPDATE SET counts = (SELECT json_group_object(key, n) FROM (SELECT key, SUM(value) AS n FROM
    (SELECT key, value FROM json_each(tallies.counts) UNION ALL SELECT key, value FROM json_each(excluded.counts)) GROUP BY key))`;

export function createApp(specimens: Specimen[], now: () => number = Date.now) {
  const byId = new Map(specimens.map((s) => [s.id, s]));

  async function known(req: Request, db: D1Database): Promise<string | null> {
    const token = req.headers.get("cookie")?.match(/(?:^|;\s*)gp=([0-9a-f]{64})/)?.[1];
    if (!token) return null;
    const row = await db.prepare("SELECT id FROM players WHERE token_hash = ?").bind(await hash(token)).first<{ id: string }>();
    return row?.id ?? null;
  }

  /** Players are saved when they first submit, so visits and bots write nothing. */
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
    db.prepare("SELECT rounds, score, finished, version, initials FROM runs WHERE player_id = ? AND day = ?").bind(playerId, day).first<RunRow>();

  const dayView = (day: string, set: Specimen[], rounds: Round[]) => ({
    day,
    rounds: set.map((s, i) => view(s, rounds[i]!)),
    score: rounds.reduce((t, r) => t + r.score, 0),
    finished: rounds.every((r) => r.status !== "open"),
  });

  const roundsOf = (run: RunRow | null | "", set: Specimen[]) => {
    const saved: Round[] = run ? JSON.parse(run.rounds) : [];
    return set.map((_, i) => resume(saved[i]));
  };

  async function today(env: Env, playerId: string | null) {
    const day = dayOf(now());
    const set = await setFor(day, env);
    const run = playerId && (await loadRun(env.DB, playerId, day));
    return dayView(day, set, roundsOf(run, set));
  }

  /** Scores one round. The version check makes a double tap or a second tab harmless. */
  async function play(env: Env, playerId: string, body: { day?: unknown; id?: unknown }, codes: string[]) {
    const { day, id } = body;
    if (!isDay(day) || typeof id !== "string") throw new HttpError(400, "bad request");
    for (let attempt = 0; attempt < 4; attempt++) {
      const run = await loadRun(env.DB, playerId, day);
      // A run started before midnight can be finished after it. A new one must be for today.
      if (!run && day !== dayOf(now())) throw new HttpError(409, "That day is over.");
      const set = await setFor(day, env);
      const i = set.findIndex((s) => s.id === id);
      if (i < 0) throw new HttpError(404, "That specimen is not in this set.");
      const rounds = roundsOf(run, set);
      if (rounds[i]!.status !== "open") return dayView(day, set, rounds);
      rounds[i] = submit(set[i]!, rounds[i]!, codes);
      const next = dayView(day, set, rounds);
      const save = run
        ? env.DB.prepare("UPDATE runs SET rounds = ?, score = ?, finished = ?, finished_at = ?, version = version + 1 WHERE player_id = ? AND day = ? AND version = ?")
            .bind(JSON.stringify(rounds), next.score, Number(next.finished), next.finished ? now() : null, playerId, day, run.version)
        : env.DB.prepare("INSERT OR IGNORE INTO runs (player_id, day, rounds, score, finished, finished_at) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(playerId, day, JSON.stringify(rounds), next.score, Number(next.finished), next.finished ? now() : null);
      const [saved] = await env.DB.batch(next.finished ? [save, env.DB.prepare(TALLY).bind(day, JSON.stringify(countsOf(rounds)))] : [save]);
      if (saved!.meta.changes) return next;
    }
    throw new HttpError(409, "Please try again.");
  }

  /** Scores and answers from everyone, but only for a player who has finished the day. */
  async function board(env: Env, playerId: string | null, day: unknown) {
    if (!isDay(day)) throw new HttpError(400, "bad request");
    const run = playerId && (await loadRun(env.DB, playerId, day));
    if (!run || !run.finished) throw new HttpError(403, "Finish the five first.");
    const [tally, top] = await env.DB.batch<any>([
      env.DB.prepare("SELECT counts FROM tallies WHERE day = ?").bind(day),
      env.DB.prepare("SELECT player_id, initials, score FROM runs WHERE day = ? AND initials IS NOT NULL ORDER BY score DESC, finished_at LIMIT ?").bind(day, TOP),
    ]);
    const counts: Counts = tally!.results[0] ? JSON.parse(tally!.results[0].counts) : {};
    const rows = top!.results.map((r) => ({ initials: r.initials as string, score: r.score as number, me: r.player_id === playerId }));
    return boardOf(counts, JSON.parse(run.rounds).length, rows, { initials: run.initials, score: run.score });
  }

  /** Puts three letters beside a finished score, once. */
  async function sign(env: Env, playerId: string | null, body: Record<string, unknown>) {
    const bad = initialsError(body.initials);
    if (bad) throw new HttpError(400, bad);
    if (!isDay(body.day)) throw new HttpError(400, "bad request");
    if (playerId)
      await env.DB.prepare("UPDATE runs SET initials = ? WHERE player_id = ? AND day = ? AND finished = 1 AND initials IS NULL").bind(body.initials, playerId, body.day).run();
    return board(env, playerId, body.day);
  }

  async function route(req: Request, env: Env): Promise<Response> {
    const { pathname: path, searchParams } = new URL(req.url);
    if (req.method === "GET" && path === "/api/today") return json(await today(env, await known(req, env.DB)));
    if (req.method === "GET" && path === "/api/board") return json(await board(env, await known(req, env.DB), searchParams.get("day")));
    if (req.method === "POST" && (path === "/api/submit" || path === "/api/sign")) {
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "send JSON");
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") throw new HttpError(400, "bad request");
      const playerId = await known(req, env.DB);
      if (path === "/api/sign") return json(await sign(env, playerId, body));
      const codes = body.codes;
      if (!Array.isArray(codes) || codes.length !== RULES.picks || new Set(codes).size !== codes.length || !codes.every(isCountry)) throw new HttpError(400, `Pick ${RULES.picks} different countries.`);
      if (playerId) return json(await play(env, playerId, body, codes));
      if (!isDay(body.day)) throw new HttpError(400, "bad request");
      if (body.day !== dayOf(now())) throw new HttpError(409, "That day is over.");
      if (!(await setFor(body.day, env)).some((s) => s.id === body.id)) throw new HttpError(404, "That specimen is not in this set.");
      const fresh = await join(env.DB);
      return json(await play(env, fresh.id, body, codes), 200, { "set-cookie": fresh.setCookie });
    }
    // Pages left open since the old rules still ask for this.
    if (path === "/api/guess") throw new HttpError(410, "The game has changed. Please reload the page.");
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
