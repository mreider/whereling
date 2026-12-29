import { boardOf, countsOf, TOP, type Counts } from "../shared/board";
import { isCountry } from "../shared/countries";
import { dayOf } from "../shared/day";
import { pickDay } from "../shared/daily";
import { best, resume, RULES, submit, view, type Round } from "../shared/engine";
import type { Specimen } from "../shared/schema";
import { buyError, MOST_GIFTS, nameError, nameKey, newCode, NOBODY, owns, randomName, readCode, sendError, type Wallet } from "../shared/wallet";
import { STARTER, whereling } from "../shared/wherelings";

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
interface PlayerRow {
  id: string;
  /** Missing for players from before wallets, until they play or open theirs. */
  name: string | null;
  bucks: number;
  owned: string;
  avatar: string;
  used_at: number;
}
/** A player with the code from their own cookie. It is never read from the database, which does not have it. */
type Player = PlayerRow & { code: string };
interface Opened { player: Player; headers: Record<string, string> }
const PLAYER = "SELECT id, name, bucks, owned, avatar, used_at FROM players";
const HAS = "EXISTS (SELECT 1 FROM json_each(owned) WHERE value = ?1)";
const NAMELESS = "Mystery Player";
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
/** Adds one player's counts to the day's. It runs in one batch with the save, and only if that save changed something, so nobody counts twice. */
const TALLY = `INSERT INTO tallies (day, counts) SELECT ?1, ?2 WHERE changes() = 1
  ON CONFLICT (day) DO UPDATE SET counts = (SELECT json_group_object(key, n) FROM (SELECT key, SUM(value) AS n FROM
    (SELECT key, value FROM json_each(tallies.counts) UNION ALL SELECT key, value FROM json_each(excluded.counts)) GROUP BY key))`;

export function createApp(specimens: Specimen[], now: () => number = Date.now) {
  const byId = new Map(specimens.map((s) => [s.id, s]));

  async function known(req: Request, db: D1Database): Promise<Player | null> {
    // The long kind is from before wallets had codes.
    const token = req.headers.get("cookie")?.match(/(?:^|;\s*)gp=([0-9a-f]{64}|WB(?:-[0-9A-Z]{4}){4})(?:;|$)/)?.[1];
    if (!token) return null;
    const row = await db.prepare(`${PLAYER} WHERE token_hash = ?`).bind(await hash(token)).first<PlayerRow>();
    return row && { ...row, code: token.startsWith("WB") ? token : "" };
  }
  const remember = (code: string) => ({ "set-cookie": `${COOKIE}=${code}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax` });

  /** Notes that a wallet is in use, at most once a day, so that it is not cleared away. */
  async function touch(db: D1Database, p: PlayerRow) {
    if (p.used_at < now() - 20 * 3_600_000) await db.prepare("UPDATE players SET used_at = ? WHERE id = ?").bind(now(), p.id).run();
  }

  /**
   * Gives the player a wallet with a code and a name, if they have none yet. This happens when they first submit
   * or open the wallet, so visits and bots write nothing.
   */
  async function open(db: D1Database, player: Player | null): Promise<Opened> {
    if (player?.code) return await touch(db, player), { player, headers: remember(player.code) };
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = newCode(), name = randomName(attempt > 1), id = player?.id ?? crypto.randomUUID(), secret = await hash(code);
      const { meta } = await (player
        ? db.prepare("UPDATE OR IGNORE players SET token_hash = ?, name = ?, name_key = ?, used_at = ? WHERE id = ? AND name IS NULL").bind(secret, name, nameKey(name), now(), id)
        : db.prepare("INSERT OR IGNORE INTO players (id, token_hash, created_at, used_at, name, name_key) VALUES (?, ?, ?, ?, ?, ?)").bind(id, secret, now(), now(), name, nameKey(name))
      ).run();
      if (meta.changes) return { player: { bucks: 0, owned: "[]", avatar: STARTER, used_at: now(), ...player, id, name, code }, headers: remember(code) };
    }
    throw new HttpError(409, "Please try again.");
  }

  /** The wallet as its owner sees it. */
  async function walletOf(db: D1Database, player: Player | null): Promise<Wallet> {
    if (!player) return NOBODY;
    const [row, gifts] = await db.batch<any>([
      db.prepare(`${PLAYER} WHERE id = ?`).bind(player.id),
      db.prepare("SELECT gifts.id, item, name, avatar FROM gifts LEFT JOIN players ON players.id = sender_id WHERE receiver_id = ? ORDER BY gifts.created_at LIMIT ?").bind(player.id, MOST_GIFTS),
    ]);
    const p = row!.results[0] as PlayerRow;
    return {
      code: player.code, name: p.name ?? "", bucks: p.bucks, avatar: p.avatar, owned: JSON.parse(p.owned),
      gifts: gifts!.results.map((g) => ({ id: g.id, item: g.item, from: g.name ?? NAMELESS, avatar: g.avatar ?? STARTER })),
    };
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
    // Only the whole day's, never one round's: that would hint at its answers.
    best: set.reduce((t, s) => t + best(s), 0),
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
      const [saved] = await env.DB.batch(
        next.finished
          ? [save, env.DB.prepare(TALLY).bind(day, JSON.stringify(countsOf(rounds))), env.DB.prepare("UPDATE players SET bucks = bucks + ? WHERE id = ? AND changes() = 1").bind(next.score, playerId)]
          : [save],
      );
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
      env.DB.prepare("SELECT player_id, name, avatar, score FROM runs JOIN players ON players.id = player_id WHERE day = ? AND finished = 1 ORDER BY score DESC, finished_at LIMIT ?").bind(day, TOP),
    ]);
    const counts: Counts = tally!.results[0] ? JSON.parse(tally!.results[0].counts) : {};
    const rows = top!.results.map((r) => ({ name: (r.name as string | null) ?? NAMELESS, avatar: r.avatar as string, score: r.score as number, me: r.player_id === playerId }));
    return boardOf(counts, JSON.parse(run.rounds).length, rows, run.score);
  }

  const byName = (db: D1Database, name: unknown) =>
    db.prepare("SELECT id, name, avatar FROM players WHERE name_key = ?").bind(typeof name === "string" ? nameKey(name) || "-" : "-").first<{ id: string; name: string; avatar: string }>();

  /** Everything a player does with their own wallet. Each one is a single step in the database, so a double tap cannot pay or spend twice. */
  const actions: Record<string, (db: D1Database, p: Player, body: Record<string, unknown>) => Promise<unknown>> = {
    async open() {},
    async buy(db, p, { item }) {
      const bad = buyError(await walletOf(db, p), item);
      if (bad) throw new HttpError(409, bad);
      await db.prepare(`UPDATE players SET bucks = bucks - ?2, owned = json_insert(owned, '$[#]', ?1) WHERE id = ?3 AND bucks >= ?2 AND NOT ${HAS}`).bind(item, whereling(item)!.price, p.id).run();
    },
    async wear(db, p, { item }) {
      if (!whereling(item)) throw new HttpError(400, "bad request");
      const { meta } = await db.prepare(`UPDATE players SET avatar = ?1 WHERE id = ?2 AND (?1 = '${STARTER}' OR ${HAS})`).bind(item, p.id).run();
      if (!meta.changes) throw new HttpError(409, "You don't have that one.");
    },
    async name(db, p, { name }) {
      const bad = nameError(name);
      if (bad) throw new HttpError(400, bad);
      const { meta } = await db.prepare("UPDATE OR IGNORE players SET name = ?, name_key = ? WHERE id = ?").bind(name, nameKey(name as string), p.id).run();
      if (!meta.changes) throw new HttpError(409, "Someone has that name.");
    },
    async send(db, p, { item, to }) {
      const other = await byName(db, to);
      if (!other) throw new HttpError(404, "Nobody has that name.");
      const bad = sendError(await walletOf(db, p), item, other.name);
      if (bad) throw new HttpError(409, bad);
      const [gone] = await db.batch([
        db.prepare(`UPDATE players SET owned = (SELECT json_group_array(value) FROM json_each(players.owned) WHERE value <> ?1), avatar = CASE avatar WHEN ?1 THEN '${STARTER}' ELSE avatar END
          WHERE id = ?2 AND ${HAS} AND (SELECT COUNT(*) FROM gifts WHERE receiver_id = ?3) < ${MOST_GIFTS}`).bind(item, p.id, other.id),
        db.prepare("INSERT INTO gifts (id, sender_id, receiver_id, item, created_at) SELECT ?, ?, ?, ?, ? WHERE changes() = 1").bind(crypto.randomUUID(), p.id, other.id, item, now()),
      ]);
      if (!gone!.meta.changes) throw new HttpError(409, `${other.name} has too many gifts waiting.`);
    },
    /** Keeps a gift, or turns it into what it costs in the shop. */
    async take(db, p, { id, as }) {
      if (typeof id !== "string" || (as !== "keep" && as !== "bucks")) throw new HttpError(400, "bad request");
      const gift = await db.prepare("SELECT item FROM gifts WHERE id = ? AND receiver_id = ?").bind(id, p.id).first<{ item: string }>();
      if (!gift) return;
      const { item } = gift, taken = db.prepare("DELETE FROM gifts WHERE id = ? AND receiver_id = ?").bind(id, p.id);
      if (as === "keep" && owns(await walletOf(db, p), item)) throw new HttpError(409, "You already have that one.");
      await db.batch([
        taken,
        as === "bucks"
          ? db.prepare("UPDATE players SET bucks = bucks + ? WHERE id = ? AND changes() = 1").bind(whereling(item)?.price ?? 0, p.id)
          : // Someone still in the free one puts the present on right away.
            db.prepare(`UPDATE players SET owned = CASE WHEN ${HAS} THEN owned ELSE json_insert(owned, '$[#]', ?1) END, avatar = CASE avatar WHEN '${STARTER}' THEN ?1 ELSE avatar END WHERE id = ?2 AND changes() = 1`).bind(item, p.id),
      ]);
    },
  };

  async function route(req: Request, env: Env): Promise<Response> {
    const { pathname: path, searchParams } = new URL(req.url);
    const db = env.DB;
    const all = async (player: Player | null, day = today(env, player?.id ?? null)) => ({ ...(await day), wallet: await walletOf(db, player) });
    if (req.method === "GET" && path === "/api/today") return json(await all(await known(req, db)));
    if (req.method === "GET" && path === "/api/board") return json(await board(env, (await known(req, db))?.id ?? null, searchParams.get("day")));
    if (req.method === "GET" && path === "/api/who") {
      const who = await byName(db, searchParams.get("name"));
      if (!who) throw new HttpError(404, "Nobody has that name.");
      return json({ name: who.name, avatar: who.avatar });
    }
    const action = path.match(/^\/api\/wallet\/([a-z]+)$/)?.[1];
    if (req.method === "POST" && (path === "/api/submit" || action)) {
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "send JSON");
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") throw new HttpError(400, "bad request");
      if (action === "enter") {
        // Another wallet, and with it that wallet's day. A wrong code changes nothing.
        const code = readCode(body.code);
        const row = code && (await db.prepare(`${PLAYER} WHERE token_hash = ?`).bind(await hash(code)).first<PlayerRow>());
        if (!row) throw new HttpError(404, "Nobody has that wherecode. You still have your own.");
        await touch(db, row);
        return json(await all({ ...row, code }), 200, remember(code));
      }
      const player = await known(req, db);
      if (action) {
        if (!Object.hasOwn(actions, action)) throw new HttpError(404, "not found");
        // Only opening makes a new wallet.
        if (!player && action !== "open") throw new HttpError(401, "Your wherecode is missing. Please reload the page.");
        const mine = await open(db, player);
        await actions[action]!(db, mine.player, body);
        return json(await walletOf(db, mine.player), 200, mine.headers);
      }
      const codes = body.codes;
      if (!Array.isArray(codes) || codes.length !== RULES.picks || new Set(codes).size !== codes.length || !codes.every(isCountry)) throw new HttpError(400, `Pick ${RULES.picks} different countries.`);
      if (!player) {
        if (!isDay(body.day)) throw new HttpError(400, "bad request");
        if (body.day !== dayOf(now())) throw new HttpError(409, "That day is over.");
        if (!(await setFor(body.day, env)).some((s) => s.id === body.id)) throw new HttpError(404, "That specimen is not in this set.");
      }
      const mine = await open(db, player);
      return json(await all(mine.player, play(env, mine.player.id, body, codes)), 200, mine.headers);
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
