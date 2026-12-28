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
/** Uses every try in a round on places that are wrong for it. */
async function finish(go: ReturnType<typeof client>, day: string, id: string) {
  const s = answers(id);
  const wrong = ["KI", "TV", "NR", "PW", "MH", "FM", "WS", "TO"].filter((w) => ![...s.countries, ...s.disputed].some((c) => c.code === w));
  let last: Awaited<ReturnType<typeof go>>;
  for (const code of wrong.slice(0, 5)) last = await go("guess", { day, id, code });
  return last!;
}
test("the answers appear only when a round ends, and only for that round", async () => {
  const go = client();
  const { data: t } = await go("today");
  const id = t.rounds[0].question.id;
  const g = await go("guess", { day: t.day, id, code: answers(id).countries[0]!.code });
  assert.equal(g.data.kind, "found");
  assert.equal(g.data.rounds[0].reveal, undefined);
  const b = await finish(go, t.day, id);
  assert.equal(b.data.rounds[0].round.status, "done");
  assert.ok(b.data.rounds[0].reveal.countries.length);
  assert.equal(b.data.rounds[1].reveal, undefined);
  assert.equal((await go("today")).data.score, b.data.score);
});
test("the same guess sent many times at once counts once", async () => {
  const go = client();
  const { data: t } = await go("today");
  await go("guess", { day: t.day, id: t.rounds[0].question.id, code: "KI" }); // now a saved player
  const id = t.rounds[1].question.id;
  const c = answers(id).countries[0]!;
  await Promise.all(Array.from({ length: 6 }, () => go("guess", { day: t.day, id, code: c.code })));
  const now = (await go("today")).data.rounds[1].round;
  assert.equal(now.guesses.length, 1);
});
test("a closed round cannot be reopened", async () => {
  const go = client();
  const { data: t } = await go("today");
  const id = t.rounds[2].question.id;
  await finish(go, t.day, id);
  const again = await go("guess", { day: t.day, id, code: answers(id).countries[0]!.code });
  assert.equal(again.data.rounds[2].round.guesses.length, 5);
  assert.equal(again.data.rounds[2].round.score, 0);
});
test("players do not share runs", async () => {
  const a = client(), b = client();
  const { data: t } = await a("today");
  await a("guess", { day: t.day, id: t.rounds[0].question.id, code: "KI" });
  assert.equal((await b("today")).data.rounds[0].round.guesses.length, 0);
});
test("a started day can be finished after midnight, but not started", async () => {
  const early = client(), late = client();
  const { data: t } = await early("today");
  const id = t.rounds[0].question.id, code = answers(id).countries[0]!.code;
  await early("guess", { day: t.day, id, code });
  clock += 86_400_000 / 2 + 1000;
  assert.equal((await early("guess", { day: t.day, id, code: "KI" })).status, 200);
  assert.equal((await late("guess", { day: t.day, id, code })).status, 409);
  assert.equal((await early("today")).data.day, "2027-01-11");
  assert.equal((await late("guess", { day: "2027-03-01", id, code })).status, 409);
});
test("looking or sending nonsense saves no player, a first guess saves one", async () => {
  const count = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM players").first<{ n: number }>())!.n;
  const go = client(), start = await count();
  const { data: t } = await go("today");
  await go("nothing");
  await go("guess", { day: t.day, id: "nope", code: "KE" });
  assert.equal(await count(), start);
  await go("guess", { day: t.day, id: t.rounds[0].question.id, code: "KI" });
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
  assert.equal((await go("guess", { day: t.day, id, code: "XX" })).status, 400);
  assert.equal((await go("guess", { day: t.day, id: "nope", code: "KE" })).status, 404);
  assert.equal((await go("guess", { day: "x", id, code: "KE" })).status, 400);
  assert.equal((await go("nothing")).status, 404);
});
