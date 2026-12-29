import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { getPlatformProxy } from "wrangler";
import { best } from "../shared/engine";
import { MOST_GIFTS } from "../shared/wallet";
import { WHERELINGS } from "../shared/wherelings";
import { load } from "../tools/content";
import { createApp, type Env } from "../worker/app";

const specimens = load();
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
let env: Env;
let clock = Date.parse("2027-01-10T12:00:00Z");
const app = createApp(specimens, () => clock);

before(async () => {
  proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
  env = { DB: proxy.env.DB, DAILY_SEED: "test" };
  for (const f of readdirSync("migrations").sort())
    for (const sql of readFileSync(`migrations/${f}`, "utf8").replace(/--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean)) await env.DB.prepare(sql).run();
});
after(() => proxy.dispose());
beforeEach(() => { clock = Date.parse("2027-01-10T12:00:00Z"); });

function client() {
  let cookie = "";
  return async (path: string, body?: unknown) => {
    const res = await app.fetch(
      new Request("https://game.test/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { cookie, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      }), env);
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return { status: res.status, data: (await res.json()) as any };
  };
}
const answers = (id: string) => specimens.find((s) => s.id === id)!;

test("the first look shows five questions and no answers", async () => {
  const { data } = await client()("today");
  assert.equal(data.rounds.length, 5);
  for (const r of data.rounds) assert.deepEqual(Object.keys(r).sort(), ["question", "round"]);
  assert.ok(!/"(countries|disputed|ruledOut|story)"/.test(JSON.stringify(data)));
});
/** Three places that are wrong for a question. */
const wrong = (id: string) => ["VA", "SM", "LI", "AD", "MC", "TM", "KG", "LU", "KI", "TV", "NR", "PW", "MH", "FM", "WS", "TO"].filter((w) => ![...answers(id).countries, ...answers(id).disputed].some((c) => c.code === w)).slice(0, 3);

test("the answers appear only when a round is submitted, and only for that round", async () => {
  const go = client();
  const { data: t } = await go("today");
  const id = t.rounds[0].question.id, first = answers(id).countries[0]!;
  const b = await go("submit", { day: t.day, id, codes: [first.code, ...wrong(id).slice(0, 2)] });
  assert.deepEqual(b.data.rounds[0].round.guesses.map((g: any) => g.kind), ["found", "miss", "miss"]);
  assert.equal(b.data.rounds[0].round.status, "done");
  assert.ok(b.data.rounds[0].reveal.countries.length);
  assert.equal(b.data.rounds[1].reveal, undefined);
  assert.equal((await go("today")).data.score, b.data.score);
});
test("a round sent many times at once counts once, and cannot be changed after", async () => {
  const go = client();
  const { data: t } = await go("today");
  await go("submit", { day: t.day, id: t.rounds[0].question.id, codes: wrong(t.rounds[0].question.id) }); // now a saved player
  const id = t.rounds[1].question.id, codes = wrong(id);
  await Promise.all(Array.from({ length: 6 }, () => go("submit", { day: t.day, id, codes })));
  const again = await go("submit", { day: t.day, id, codes: [answers(id).countries[0]!.code, ...codes.slice(0, 2)] });
  assert.deepEqual(again.data.rounds[1].round.guesses.map((g: any) => g.code), codes);
  assert.equal(again.data.rounds[1].round.score, 0);
  assert.equal((await env.DB.prepare("SELECT MAX(version) AS v FROM runs").first<{ v: number }>())!.v, 1);
});
test("a day begun under the old rules can still be played", async () => {
  const go = client();
  const { data: t } = await go("today");
  await go("submit", { day: t.day, id: t.rounds[0].question.id, codes: wrong(t.rounds[0].question.id) });
  const row = (await env.DB.prepare("SELECT r.player_id, r.rounds FROM runs r JOIN players p ON p.id = r.player_id ORDER BY p.rowid DESC").first<{ player_id: string; rounds: string }>())!;
  const rounds = JSON.parse(row.rounds);
  rounds[1] = { guesses: [{ code: "KI", kind: "miss" }], status: "open", score: 0 };
  await env.DB.prepare("UPDATE runs SET rounds = ? WHERE player_id = ?").bind(JSON.stringify(rounds), row.player_id).run();
  assert.deepEqual((await go("today")).data.rounds[1].round.guesses, []);
  const id = t.rounds[1].question.id;
  assert.equal((await go("submit", { day: t.day, id, codes: wrong(id) })).data.rounds[1].round.status, "done");
});
test("players do not share runs", async () => {
  const a = client(), b = client();
  const { data: t } = await a("today");
  await a("submit", { day: t.day, id: t.rounds[0].question.id, codes: wrong(t.rounds[0].question.id) });
  assert.equal((await b("today")).data.rounds[0].round.guesses.length, 0);
});
test("a started day can be finished after midnight, but not started", async () => {
  const early = client(), late = client();
  const { data: t } = await early("today");
  const send = (go: ReturnType<typeof client>, n: number, day = t.day) => go("submit", { day, id: t.rounds[n].question.id, codes: wrong(t.rounds[n].question.id) });
  await send(early, 0);
  clock = Date.parse("2027-01-11T05:00:01Z"); // midnight in New York
  assert.equal((await send(early, 1)).status, 200);
  assert.equal((await send(late, 0)).status, 409);
  assert.equal((await early("today")).data.day, "2027-01-11");
  assert.equal((await send(late, 0, "2027-03-01")).status, 409);
});
test("looking or sending nonsense saves no player, a first round saves one", async () => {
  const count = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM players").first<{ n: number }>())!.n;
  const go = client(), start = await count();
  const { data: t } = await go("today");
  await go("nothing");
  await go("submit", { day: t.day, id: "nope", codes: ["KE", "UG", "TZ"] });
  assert.equal(await count(), start);
  await go("submit", { day: t.day, id: t.rounds[0].question.id, codes: wrong(t.rounds[0].question.id) });
  await go("today");
  assert.equal(await count(), start + 1);
});
test("too many requests are turned away", async () => {
  const res = await app.fetch(new Request("https://game.test/api/today"), { ...env, LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal(res.status, 429);
});
test("bad requests are refused", async () => {
  const go = client();
  const { data: t } = await go("today");
  const id = t.rounds[0].question.id;
  const codes = ["KE", "UG", "TZ"];
  for (const bad of [["KE", "UG", "XX"], ["KE", "UG"], ["KE", "KE", "UG"], [...codes, "FR"], "KE", undefined]) assert.equal((await go("submit", { day: t.day, id, codes: bad })).status, 400);
  assert.equal((await go("submit", { day: t.day, id: "nope", codes })).status, 404);
  assert.equal((await go("submit", { day: "x", id, codes })).status, 400);
  assert.equal((await go("nothing")).status, 404);
  assert.equal((await go("guess", { day: t.day, id, code: "KE" })).status, 410);
});

/** Plays the whole day with right answers in the first `good` rounds. */
async function finish(go: ReturnType<typeof client>, good: number) {
  let { data } = await go("today");
  for (const [i, r] of data.rounds.entries()) {
    const id = r.question.id;
    const res = await go("submit", { day: data.day, id, codes: i < good ? [answers(id).countries[0]!.code, ...wrong(id).slice(0, 2)] : wrong(id) });
    assert.equal(res.status, 200, `${id}: ${JSON.stringify(res.data)}`);
    data = res.data;
  }
  return data;
}
test("the scores and what others said wait until the day is finished", async () => {
  clock = Date.parse("2027-02-01T12:00:00Z");
  const go = client();
  const { data: t } = await go("today");
  assert.equal((await go(`board?day=${t.day}`)).status, 403);
  await go("submit", { day: t.day, id: t.rounds[0].question.id, codes: wrong(t.rounds[0].question.id) });
  assert.equal((await go(`board?day=${t.day}`)).status, 403);
  assert.equal((await go("board?day=x")).status, 400);
  await finish(go, 0);
  assert.equal((await go(`board?day=${t.day}`)).status, 200);
});
test("the board lists the day's best, and counts every player once", async () => {
  clock = Date.parse("2027-02-02T12:00:00Z");
  const people = Array.from({ length: 12 }, client);
  const done = [];
  for (const [i, go] of people.entries()) { clock += 1000; done.push(await finish(go, i % 6)); }
  const day = done[0].day;
  // Six copies of the last round at once still count once.
  const last = client();
  let { data: t } = await last("today");
  for (const r of t.rounds.slice(0, 4)) await last("submit", { day, id: r.question.id, codes: wrong(r.question.id) });
  await Promise.all(Array.from({ length: 6 }, () => last("submit", { day, id: t.rounds[4].question.id, codes: wrong(t.rounds[4].question.id) })));
  for (const [i, go] of people.entries()) assert.equal((await go("wallet/name", { name: `Player ${"ABCDEFGHIJKL"[i]}` })).status, 200);
  const { data: b } = await people[5]!(`board?day=${day}`);
  assert.equal(b.players, 13, JSON.stringify(b).slice(0, 300));
  assert.equal(b.top.length, 10);
  assert.deepEqual(b.top.map((r: any) => r.score), done.map((d) => d.score).sort((x, y) => y - x).slice(0, 10));
  assert.deepEqual(b.top.slice(0, 2).map((r: any) => [r.name, r.avatar, r.me]), [["Player F", "bear", true], ["Player L", "bear", false]], "of two equal scores, the earlier one is first");
  assert.equal(b.me.rank, 1);
  assert.equal(b.me.beat, Math.floor((11 / 12) * 100));
  assert.equal(b.average, Math.round(done.reduce((n, d) => n + d.score, 0) / 13));
  const first = answers(t.rounds[0].question.id).countries[0]!.code;
  assert.equal(b.rounds[0].picks[first], 10);
  assert.equal((await last(`board?day=${day}`)).data.me.beat, 0);
  assert.ok(!JSON.stringify(b).includes("player_id"));
});

/** A finished player with a known balance. */
async function rich(name: string, bucks: number) {
  const go = client();
  const { data } = await go("wallet/open", {});
  await env.DB.prepare("UPDATE players SET bucks = ?, name = ?, name_key = ? WHERE name = ?").bind(bucks, name, name.toLowerCase(), data.name).run();
  return go;
}
test("looking saves nobody, and finishing a day pays its points once", async () => {
  clock = Date.parse("2027-03-01T12:00:00Z");
  const count = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM players").first<{ n: number }>())!.n;
  const go = client(), before = await count();
  assert.deepEqual((await go("today")).data.wallet, { code: "", name: "", bucks: 0, avatar: "bear", owned: [], gifts: [] });
  assert.equal(await count(), before);
  assert.equal((await go("wallet/buy", { item: "frog" })).status, 401);
  const { data: t } = await go("today");
  for (const r of t.rounds.slice(0, 4)) assert.equal((await go("submit", { day: t.day, id: r.question.id, codes: [answers(r.question.id).countries[0]!.code, ...wrong(r.question.id).slice(0, 2)] })).data.wallet.bucks, 0);
  const id = t.rounds[4].question.id;
  await Promise.all(Array.from({ length: 6 }, () => go("submit", { day: t.day, id, codes: wrong(id) })));
  const { data } = await go("today");
  assert.ok(data.score > 0);
  assert.equal(data.wallet.bucks, data.score);
  assert.equal(await count(), before + 1);
});
test("a code brings the wallet and its day to another browser, and a wrong one changes nothing", async () => {
  clock = Date.parse("2027-03-02T12:00:00Z");
  const a = client(), b = client();
  const { wallet } = await finish(a, 2);
  assert.match(wallet.code, /^WB(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
  const own = (await b("wallet/open", {})).data;
  assert.notEqual(own.code, wallet.code);
  for (const code of ["", "WB-0000-0000-0000-0000", wallet.name, wallet.code.slice(0, -1), 7]) assert.equal((await b("wallet/enter", { code })).status, 404);
  assert.equal((await b("today")).data.wallet.code, own.code);
  const { data } = await b("wallet/enter", { code: ` ${wallet.code.toLowerCase().replaceAll("-", " ")}\n` });
  assert.deepEqual([data.wallet.name, data.wallet.bucks, data.finished], [wallet.name, wallet.bucks, true]);
  assert.equal((await b("today")).data.score, data.score);
});
test("no code can be read from the database or from what others see", async () => {
  clock = Date.parse("2027-03-03T12:00:00Z");
  const go = client();
  const { wallet, day } = await finish(go, 1);
  const bare = wallet.code.slice(3), tables = ["players", "runs", "gifts", "tallies", "days"];
  for (const t of tables) assert.ok(!JSON.stringify((await env.DB.prepare(`SELECT * FROM ${t}`).all()).results).includes(bare.slice(0, 9)), t);
  // What the database does hold opens nothing.
  const { token_hash } = (await env.DB.prepare("SELECT token_hash FROM players WHERE name = ?").bind(wallet.name).first<{ token_hash: string }>())!;
  assert.equal((await client()("wallet/enter", { code: token_hash })).status, 404);
  const thief = (h: string) => app.fetch(new Request("https://game.test/api/today", { headers: { cookie: `gp=${h}` } }), env).then((r) => r.json() as any);
  assert.equal((await thief(token_hash)).wallet.name, "");
  const other = client();
  await finish(other, 0);
  assert.ok(!/WB-/.test(JSON.stringify([(await other(`board?day=${day}`)).data, (await other(`who?name=${encodeURIComponent(wallet.name)}`)).data])));
});
test("a player from before wallets keeps their day and is given a code", async () => {
  clock = Date.parse("2027-03-04T12:00:00Z");
  const old = "ab".repeat(32), digest = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(old))).toString("hex");
  await env.DB.prepare("INSERT INTO players (id, token_hash, created_at, bucks) VALUES ('old', ?, 1, 340)").bind(digest).run();
  const ask = (body?: object) => app.fetch(new Request(`https://game.test/api/${body ? "wallet/open" : "today"}`, { method: body ? "POST" : "GET", headers: { cookie: `gp=${old}`, "content-type": "application/json" }, body: body && "{}" }), env);
  assert.equal(((await (await ask()).json()) as any).wallet.bucks, 340);
  const res = await ask({}), w = (await res.json()) as any;
  assert.equal(w.bucks, 340);
  assert.ok(w.name && w.code && res.headers.get("set-cookie")!.includes(w.code));
});
test("buying takes the price once, and never more than there is", async () => {
  const go = await rich("Buyer", 450);
  await Promise.all(Array.from({ length: 5 }, () => go("wallet/buy", { item: "duck" })));
  let w = (await go("today")).data.wallet;
  assert.deepEqual([w.bucks, w.owned, w.avatar], [250, ["duck"], "bear"]);
  for (const item of ["duck", "trex", "bear", "nope", undefined]) assert.equal((await go("wallet/buy", { item })).status, 409, String(item));
  assert.equal((await go("wallet/wear", { item: "duck" })).data.avatar, "duck");
  assert.equal((await go("wallet/wear", { item: "trex" })).status, 409);
  await Promise.all(["cactus", "turnip", "slate"].map((item) => go("wallet/buy", { item })));
  w = (await go("today")).data.wallet;
  assert.deepEqual([w.bucks, w.owned.length], [50, 2]);
});
test("a gift leaves one wallet and waits for the other, which keeps it or takes its price", async () => {
  const ann = await rich("Ann", 1000), ben = await rich("Ben", 0);
  clock = Date.parse("2027-03-06T12:00:00Z");
  for (const item of ["duck", "frog"]) await ann("wallet/buy", { item });
  await ann("wallet/wear", { item: "duck" });
  assert.equal((await ann("wallet/send", { item: "duck", to: "Nobody Here" })).status, 404);
  assert.equal((await ann("wallet/send", { item: "duck", to: "ann" })).status, 409);
  assert.equal((await ann("wallet/send", { item: "bear", to: "Ben" })).status, 409);
  await Promise.all(Array.from({ length: 4 }, () => ann("wallet/send", { item: "duck", to: "b-e n" })));
  clock += 1000;
  const { data: left } = await ann("wallet/send", { item: "frog", to: "Ben" });
  assert.deepEqual([left.owned, left.avatar, left.bucks], [[], "bear", 700]);
  const { gifts } = (await ben("today")).data.wallet;
  assert.deepEqual(gifts.map((g: any) => [g.from, g.item]), [["Ann", "duck"], ["Ann", "frog"]]);
  assert.deepEqual((await ann("wallet/take", { id: gifts[0].id, as: "bucks" })).data.bucks, 700, "only the receiver can take it");
  await Promise.all(Array.from({ length: 4 }, () => ben("wallet/take", { id: gifts[0].id, as: "bucks" })));
  const { data: w } = await ben("wallet/take", { id: gifts[1].id, as: "keep" });
  assert.deepEqual([w.bucks, w.owned, w.avatar, w.gifts], [200, ["frog"], "frog", []]);
  // Something already owned can only be turned into wherebucks.
  await ann("wallet/buy", { item: "frog" });
  await ann("wallet/send", { item: "frog", to: "Ben" });
  const again = (await ben("today")).data.wallet.gifts[0].id;
  assert.equal((await ben("wallet/take", { id: again, as: "keep" })).status, 409);
  assert.equal((await ben("wallet/take", { id: again, as: "bucks" })).data.bucks, 300);
});
test("names are clean, and no two look the same", async () => {
  const go = await rich("Cleo", 0), other = await rich("Dan", 0);
  for (const name of ["ab", "", "x".repeat(17), "<b>hi</b>", "Sh1t Head", "F u c k", 4]) assert.equal((await go("wallet/name", { name })).status, 400, String(name));
  assert.equal((await go("wallet/name", { name: "Peacock Pete" })).data.name, "Peacock Pete");
  assert.equal((await other("wallet/name", { name: "PEACOCK-PETE" })).status, 409);
  assert.equal((await go("wallet/name", { name: "peacock pete" })).data.name, "peacock pete");
});

test("a wallet plays a day once, wherever it is opened", async () => {
  clock = Date.parse("2027-03-07T12:00:00Z");
  const a = client(), b = client();
  const { wallet, day, score, rounds } = await finish(a, 1);
  await b("wallet/enter", { code: wallet.code });
  const id = rounds[0].question.id;
  const { data } = await b("submit", { day, id, codes: answers(id).countries.length > 2 ? answers(id).countries.slice(0, 3).map((c) => c.code) : wrong(id) });
  assert.deepEqual([data.score, data.wallet.bucks, data.finished], [score, wallet.bucks, true]);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM runs JOIN players ON players.id = player_id WHERE name = ?").bind(wallet.name).first<{ n: number }>())!.n, 1);
});
test("only wallets nobody uses are cleared away", async () => {
  const sql = readFileSync("tools/reap.sql", "utf8").replace(/^--.*$/gm, ""), ago = (days: number) => Date.now() - days * 86_400_000;
  clock = Date.now();
  await env.DB.prepare("UPDATE players SET used_at = ?").bind(clock).run();
  const make = async (name: string, days: number, bucks: number) => { const go = await rich(name, bucks); await env.DB.prepare("UPDATE players SET used_at = ? WHERE name = ?").bind(ago(days), name).run(); return go; };
  const yearOld = await make("Oldest", 366, 500);
  for (const [n, days, bucks] of [["Empty Old", 31, 0], ["Empty New", 29, 0], ["Saver", 364, 5], ["Waiting", 31, 0]] as const) await make(n, days, bucks);
  await yearOld("wallet/buy", { item: "frog" });
  await yearOld("wallet/send", { item: "frog", to: "Waiting" });
  await env.DB.prepare("UPDATE players SET used_at = ? WHERE name = 'Oldest'").bind(ago(366)).run();
  await env.DB.prepare(sql).run();
  const left = (await env.DB.prepare("SELECT name FROM players WHERE name IN ('Oldest', 'Empty Old', 'Empty New', 'Saver', 'Waiting') ORDER BY name").all<{ name: string }>()).results.map((r) => r.name);
  assert.deepEqual(left, ["Empty New", "Saver", "Waiting"]);
  assert.equal((await yearOld("today")).data.wallet.name, "");
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM gifts WHERE sender_id IS NULL AND item = 'frog'").first<{ n: number }>())!.n, 1, "a gift outlives its sender");
});
test("using a wallet keeps it", async () => {
  const go = await rich("Regular", 0);
  await env.DB.prepare("UPDATE players SET used_at = 5 WHERE name = 'Regular'").run();
  await go("wallet/open", {});
  assert.equal((await env.DB.prepare("SELECT used_at FROM players WHERE name = 'Regular'").first<{ used_at: number }>())!.used_at, clock);
});

/** The picks that score the most. */
const perfect = (id: string) => {
  const s = answers(id), all = [...s.countries].sort((a, b) => b.level - a.level).map((c) => c.code);
  return [...all, ...s.disputed.map((c) => c.code), ...wrong(id)].slice(0, 3);
};
test("the day's highest score is the same for everyone, and says nothing about a single round", async () => {
  clock = Date.parse("2027-04-01T12:00:00Z");
  const a = client(), b = client();
  let { data } = await a("today");
  const most = data.best;
  assert.equal(most, data.rounds.reduce((t: number, r: any) => t + best(answers(r.question.id)), 0));
  assert.ok(!JSON.stringify(data.rounds).includes("best"));
  for (const [i, r] of data.rounds.entries()) {
    const before = data.score;
    data = (await a("submit", { day: data.day, id: r.question.id, codes: perfect(r.question.id) })).data;
    assert.equal(data.score - before, best(answers(r.question.id)), r.question.id);
    assert.equal(data.best, most);
    assert.equal(data.finished, i === 4);
  }
  assert.deepEqual([data.score, data.wallet.bucks], [most, most], "a perfect day fills the bar, and pays all of it");
  await finish(b, 5);
  assert.equal((await b("today")).data.best, most);
  const board = (await b(`board?day=${data.day}`)).data;
  assert.deepEqual([board.top[0].score, board.top[0].me, board.me.rank], [most, false, 2]);
});
test("points add up over many days, and each day is a new five", async () => {
  const go = client(), seen = new Set<string>();
  let sum = 0;
  for (let d = 0; d < 20; d++) {
    clock = Date.parse("2027-05-01T12:00:00Z") + d * 86_400_000;
    const { data: t } = await go("today");
    assert.deepEqual([t.score, t.finished, t.wallet.bucks], [0, false, sum], "a new day starts at nothing, and keeps the wherebucks");
    for (const r of t.rounds) { assert.ok(!seen.has(r.question.id), r.question.id); seen.add(r.question.id); }
    const done = await finish(go, d % 6);
    sum += done.score;
    assert.equal(done.wallet.bucks, sum);
  }
  assert.equal(seen.size, 100);
});
test("every whereling can be bought, worn, sent, and kept or sold by the one who gets it", async () => {
  const all = WHERELINGS.filter((w) => w.price), cost = all.reduce((t, w) => t + w.price, 0);
  const ann = await rich("Shopper", cost), ben = await rich("Collector", 0);
  let left = cost;
  for (const w of all) {
    const { status, data } = await ann("wallet/buy", { item: w.id });
    left -= w.price;
    assert.deepEqual([status, data.bucks, data.owned.at(-1)], [200, left, w.id], w.name);
    assert.equal((await ann("wallet/wear", { item: w.id })).data.avatar, w.id);
  }
  assert.equal(left, 0);
  let kept: string[] = [], bucks = 0;
  for (const [i, w] of all.entries()) {
    clock += 1000;
    assert.equal((await ann("wallet/send", { item: w.id, to: "collector" })).status, 200, w.name);
    const [gift] = (await ben("today")).data.wallet.gifts;
    assert.deepEqual([gift.item, gift.from], [w.id, "Shopper"]);
    const as = i % 2 ? "bucks" : "keep", { data } = await ben("wallet/take", { id: gift.id, as });
    if (as === "keep") kept.push(w.id); else bucks += w.price;
    assert.deepEqual([data.owned, data.bucks, data.gifts], [kept, bucks, []]);
  }
  assert.deepEqual((await ann("wallet/open", {})).data.owned, []);
  assert.equal((await ann("wallet/open", {})).data.avatar, "bear", "sending the one being worn leaves the first one");
});
test("a player can only have so many gifts waiting, and a refused one is not lost", async () => {
  const from = await rich("Generous", 100_000), to = await rich("Swamped", 0);
  const items = WHERELINGS.filter((w) => w.price).slice(0, MOST_GIFTS + 1);
  for (const w of items) await from("wallet/buy", { item: w.id });
  for (const w of items.slice(0, MOST_GIFTS)) assert.equal((await from("wallet/send", { item: w.id, to: "Swamped" })).status, 200);
  const { status, data } = await from("wallet/send", { item: items.at(-1)!.id, to: "Swamped" });
  assert.deepEqual([status, data.error], [409, "Swamped has too many gifts waiting."]);
  assert.deepEqual((await from("wallet/open", {})).data.owned, [items.at(-1)!.id]);
  assert.equal((await to("today")).data.wallet.gifts.length, MOST_GIFTS);
});
test("a new name and a new look show on the scores, and equal scores keep the order they came in", async () => {
  clock = Date.parse("2027-06-01T12:00:00Z");
  const a = client(), b = client();
  const { day } = await finish(a, 3);
  clock += 5000;
  await finish(b, 3);
  await a("wallet/name", { name: "First In" });
  await b("wallet/name", { name: "Second In" });
  const { name } = (await a("wallet/open", {})).data;
  await env.DB.prepare("UPDATE players SET bucks = 500 WHERE name = ?").bind(name).run();
  await a("wallet/buy", { item: "frog" });
  await a("wallet/wear", { item: "frog" });
  const { data } = await b(`board?day=${day}`);
  assert.deepEqual(data.top.map((r: any) => [r.name, r.avatar, r.me]), [["First In", "frog", false], ["Second In", "bear", true]]);
  assert.equal((await b("who?name=first-in")).data.avatar, "frog");
  assert.equal((await b("who?name=Nobody%20Such")).status, 404);
});
test("no message to a player says wallet", async () => {
  const go = client();
  const said = [await go("wallet/buy", { item: "frog" }), await go("wallet/enter", { code: "x" }), await go("wallet/nothing", {}), await go("board?day=2027-06-01")].map((r) => r.data.error);
  for (const s of said) assert.ok(s && !/wallet/i.test(s), s);
});
