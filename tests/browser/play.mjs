// Plays a whole set against the real Worker and local database, by keyboard, on a phone-sized screen.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const names = Object.fromEntries(JSON.parse(readFileSync("content/countries.json", "utf8")).countries.split(";").map((r) => r.split("|")).map((r) => [r[0], r[2]]));
const records = readdirSync("content/specimens", { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync("content/specimens/" + f, "utf8")));

const server = spawn("npx", ["vite", "--port", "4188", "--strictPort"], { stdio: ["ignore", "pipe", "inherit"], detached: true });
try {
  await new Promise((ok, no) => {
    server.stdout.on("data", (d) => String(d).includes("4188") && ok());
    setTimeout(() => no(new Error("the dev server did not start")), 60_000).unref();
  });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:4188/");

  let expected = 0;
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector("#country");
    const title = await page.textContent("h1");
    const s = records.find((r) => r.question === title);
    assert.ok(s, `no record asks "${title}"`);
    const say = async (code) => {
      await page.focus("#country");
      await page.keyboard.type(names[code]);
      await page.keyboard.press("Enter");
      await page.waitForFunction((n) => [...document.querySelectorAll(".chip")].some((c) => c.textContent.startsWith(n)), names[code], { timeout: 8000 }).catch(async () => {
        throw new Error(`${s.id}: named ${names[code]}, but the page says: ${await page.innerText("main")}`);
      });
    };
    const first = s.countries[0];
    await say(first.code);
    if (i === 1) {
      await say("KI"); // Kiribati: wrong for most records, disputed for one
      if (await page.$(".bank")) await page.click(".bank");
    } else {
      await page.focus(".bank");
      await page.keyboard.press("Enter");
    }
    await page.waitForSelector(".reveal");
    expected = Number((await page.textContent(".total")).match(/\d+/)[0]);
    if (i === 0) {
      await page.reload();
      await page.waitForSelector("#country");
      assert.equal(Number((await page.textContent(".total")).match(/\d+/)[0]), expected, "score survives a reload");
      continue;
    }
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, "no sideways scroll");
    await page.click(".next");
  }
  await page.waitForSelector(".cabinet");
  assert.match(await page.textContent("h1"), new RegExp(`^${expected} point`));
  const broken = await page.$$eval("img", (l) => l.filter((i) => !i.naturalWidth).map((i) => i.src));
  assert.deepEqual(broken, []);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`Played five rounds by keyboard for ${expected} points.`);
} finally {
  process.kill(-server.pid);
}
