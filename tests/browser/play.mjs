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

  let expected = 0;
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector("#country");
    const title = await page.textContent("#question");
    const s = records.find((r) => r.question === title);
    assert.ok(s, `no record asks "${title}"`);
    if (viewport.height > 430) await onScreen(".hud"); // a phone on its side has no room for it
    await onScreen(".bubble", ".tag", ".plate", ".slots", "#country");
    const say = async (code) => {
      await page.focus("#country");
      await page.keyboard.type(names[code]);
      await page.keyboard.press("Enter");
      await page.waitForFunction((n) => [...document.querySelectorAll(".slots li")].some((c) => c.textContent.startsWith(n)), names[code], { timeout: 8000 }).catch(() => {
        throw new Error(`${s.id}: ${names[code]} was not accepted at ${where}`);
      });
    };
    if (i === 0) {
      await page.waitForTimeout(800); // the camera settles
      await onScreen(".land"); // the whole world is in view
      await page.focus("#country");
      await page.keyboard.type("a");
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(".slots li:not(.free)").count(), 0, "one letter must not name a country");
      await page.keyboard.press("Escape");
    }
    // Right countries first, then wrong ones until the tries run out.
    const right = s.countries.slice(0, i + 1);
    for (const c of right) await say(c.code);
    const wrong = Object.keys(names).filter((c) => ![...s.countries, ...s.disputed].some((x) => x.code === c));
    if (right.length < s.countries.length) for (const c of wrong.slice(0, 5 - right.length)) await say(c);
    expected += right.reduce((t, c) => t + [0, 5, 15, 40, 100][c.level], 0) + (right.length === s.countries.length ? 25 : 0);
    await page.waitForSelector(".fact");
    await onScreen(".plate", ".fact", ".info", ".next");
    assert.ok(await page.evaluate(() => document.activeElement.matches(".next")), "Enter moves on");
    if (i === 0) {
      await page.focus(".info");
      await page.keyboard.press("Enter");
      await page.waitForSelector("dialog[open] h3");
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
