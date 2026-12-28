// Plays a whole day against the real Worker and local database, by keyboard, on phone and desktop screens.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const names = Object.fromEntries(JSON.parse(readFileSync("content/countries.json", "utf8")).countries.split(";").map((r) => r.split("|")).map((r) => [r[0], r[2]]));
const records = readdirSync("content/specimens", { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync("content/specimens/" + f, "utf8")));
const PORT = 4188;

let players = 0;
async function play(browser, viewport, calm) {
  // Each player has an address, because the server limits requests from any one.
  const extraHTTPHeaders = { "cf-connecting-ip": `192.0.2.${++players}` };
  const page = await (await browser.newContext({ viewport, extraHTTPHeaders, reducedMotion: calm ? "reduce" : "no-preference" })).newPage();
  const where = `${viewport.width}x${viewport.height}`;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto(`http://localhost:${PORT}/`);
  const onScreen = async (...parts) => {
    for (const p of parts) {
      const b = await page.locator(p).first().boundingBox();
      assert.ok(b && b.x >= -1 && b.y >= -1 && b.x + b.width <= viewport.width + 1 && b.y + b.height <= viewport.height + 1, `${p} is off screen at ${where}: ${JSON.stringify(b)}`);
    }
  };

  const focused = (part) => page.waitForFunction((x) => document.activeElement.matches(x), part, { timeout: 4000 }).catch(() => { throw new Error(`${part} does not take the focus at ${where}`); });

  let expected = 0;
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector("#country");
    const title = await page.textContent("#question");
    const s = records.find((r) => r.question === title);
    assert.ok(s, `no record asks "${title}"`);
    if (viewport.height > 430) await onScreen(".hud"); // a phone on its side has no room for it
    await onScreen(".bubble", ".tag", ".plate", ".slots", "#country");
    const picked = (n) => page.waitForFunction((n) => document.querySelectorAll(".slots .picked").length === n, n, { timeout: 8000 });
    const say = async (code, n) => {
      await page.focus("#country");
      await page.keyboard.type(names[code]);
      await page.keyboard.press("Enter");
      await picked(n).catch(() => { throw new Error(`${s.id}: ${names[code]} was not accepted at ${where}`); });
    };
    if (i === 0) {
      await page.waitForTimeout(800); // the camera settles
      await onScreen(".land"); // the whole world is in view
      await page.focus("#country");
      await page.keyboard.type("a");
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(".slots .picked").count(), 0, "one letter must not name a country");
      await page.keyboard.press("Escape");
    }
    // Right countries first, then wrong ones. Later rounds have more right ones.
    const right = s.countries.slice(0, Math.min(i + 1, 3));
    const wrong = Object.keys(names).filter((c) => ![...s.countries, ...s.disputed].some((x) => x.code === c));
    const codes = [...right.map((c) => c.code), ...wrong].slice(0, 3);
    if (i === 1) {
      // Fill up with a mistake, then change it.
      for (const [n, c] of [wrong[5], codes[1], codes[2]].entries()) await say(c, n + 1);
      await page.waitForSelector(".submit");
      await page.focus(".slots .picked button");
      await page.keyboard.press("Enter");
      await picked(2);
      assert.equal(await page.locator(".submit").count(), 0, "no submitting with an empty place");
      await say(codes[1], 2).catch(() => {}); // a repeat adds nothing
      assert.equal(await page.locator(".slots .picked").count(), 2);
      await say(codes[0], 3);
    } else for (const [n, c] of codes.entries()) {
      await say(c, n + 1);
      if (i === 0 && n === 1) {
        await page.reload(); // picks survive
        await picked(2);
      }
    }
    assert.equal(await page.locator(".cards, .fact").count(), 0, "nothing is given away before submitting");
    await onScreen(".submit", ".slots");
    await focused(".submit"); // Enter submits
    await page.keyboard.press("Enter");
    const round = right.reduce((t, c) => t + [0, 5, 15, 40, 100][c.level], 0) + (right.length === s.countries.length ? 25 : 0);
    await page.waitForFunction(() => ![undefined, "Skip"].includes(document.querySelector(".onto")?.textContent), null, { timeout: 12000 });
    await page.waitForTimeout(600); // the total runs up
    assert.equal(await page.textContent(".onto"), right.length === s.countries.length ? "Tell me more" : "Where else?");
    await onScreen(".bank", ".hero img", ".hero .score", ".cards", ".show .key", ".onto");
    assert.equal(Number(await page.textContent(".hero .score b")), round, `${s.id} points at ${where}`);
    expected += round;
    assert.equal(Number(await page.textContent(".bank b")), expected);
    await focused(".onto"); // Enter goes to the map
    await page.keyboard.press("Enter");
    await page.waitForSelector(".fact");
    await onScreen(".slots", ".showing .key");
    await onScreen(".plate", ".fact", ".read", ".next");
    await focused(".next"); // Enter moves on
    if (i === 0) {
      await page.focus(".read");
      await page.keyboard.press("Enter");
      await page.waitForSelector("dialog[open] h3");
      assert.equal(await page.locator("dialog .yours li").count(), 3, "it starts with the player's own answers");
      await page.keyboard.press("Escape");
      await page.waitForSelector("dialog", { state: "detached" });
      await page.reload(); // progress survives
    } else {
      await page.focus(".next");
      await page.keyboard.press("Enter");
    }
  }
  await page.waitForSelector(".end");
  assert.equal(Number(await page.textContent(".end h1")), expected);
  await onScreen(".end h1", ".card", ".end .share");
  assert.deepEqual(await page.$$eval("img", (l) => l.filter((i) => !i.naturalWidth).map((i) => i.src)), []);
  assert.deepEqual(errors, []);
  return `${where}: ${expected} points`;
}

const server = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { stdio: ["ignore", "pipe", "inherit"], detached: true });
try {
  await new Promise((ok, no) => {
    server.stdout.on("data", (d) => String(d).includes(String(PORT)) && ok());
    setTimeout(() => no(new Error("the dev server did not start")), 60_000).unref();
  });
  const browser = await chromium.launch();
  await play(browser, { width: 390, height: 844 }, true); // first, so the dev server has warmed up
  const done = await Promise.all([
    play(browser, { width: 390, height: 844 }),
    play(browser, { width: 390, height: 508 }), // keyboard open
    play(browser, { width: 360, height: 640 }),
    play(browser, { width: 1280, height: 800 }),
    play(browser, { width: 1000, height: 498 }), // short, wide window
    play(browser, { width: 844, height: 390 }, true), // phone on its side
  ]);
  await browser.close();
  console.log(done.join("\n"));
} finally {
  process.kill(-server.pid);
}
