import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { getPlatformProxy } from "wrangler";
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
const wrong = (id: string) => ["KI", "TV", "NR", "PW", "MH", "FM", "WS", "TO"].filter((w) => ![...answers(id).countries, ...answers(id).disputed].some((c) => c.code === w)).slice(0, 3);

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
  clock += 86_400_000 / 2 + 1000;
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
    data = (await go("submit", { day: data.day, id, codes: i < good ? [answers(id).countries[0]!.code, ...wrong(id).slice(0, 2)] : wrong(id) })).data;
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
  assert.equal((await go("sign", { day: t.day, initials: "ABC" })).status, 403);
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
  for (const [i, go] of people.entries()) assert.equal((await go("sign", { day, initials: `AA${"ABCDEFGHIJKL"[i]}` })).status, 200);
  const { data: b } = await people[5]!(`board?day=${day}`);
  assert.equal(b.players, 13);
  assert.equal(b.top.length, 10);
  assert.deepEqual(b.top.map((r: any) => r.score), done.map((d) => d.score).sort((x, y) => y - x).slice(0, 10));
  assert.deepEqual(b.top.slice(0, 2).map((r: any) => [r.initials, r.me]), [["AAF", true], ["AAL", false]], "of two equal scores, the earlier one is first");
  assert.equal(b.me.rank, 1);
  assert.equal(b.me.beat, Math.floor((11 / 12) * 100));
  assert.equal(b.average, Math.round(done.reduce((n, d) => n + d.score, 0) / 13));
  const first = answers(t.rounds[0].question.id).countries[0]!.code;
  assert.equal(b.rounds[0].picks[first], 10);
  assert.equal((await last(`board?day=${day}`)).data.me.beat, 0);
  assert.ok(!JSON.stringify(b).includes("player_id"));
});
test("initials are three clean letters, and stay as first written", async () => {
  clock = Date.parse("2027-02-03T12:00:00Z");
  const go = client();
  const { day } = await finish(go, 1);
  for (const bad of ["AB", "ABCD", "abc", "A1C", "ASS", 5, undefined]) assert.equal((await go("sign", { day, initials: bad })).status, 400, String(bad));
  assert.equal((await go("sign", { day, initials: "MAT" })).data.me.initials, "MAT");
  assert.equal((await go("sign", { day, initials: "TAM" })).data.me.initials, "MAT");
});
