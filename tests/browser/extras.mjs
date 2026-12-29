// What a normal day does not reach: every country on the map, the wherecode when the browser says no, and
// the parts of the screen that only show up once in a while.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const names = Object.fromEntries(JSON.parse(readFileSync("content/countries.json", "utf8")).countries.split(";").map((r) => r.split("|")).map((r) => [r[0], r[2]]));
const map = JSON.parse(readFileSync("web/map.json", "utf8"));

let visits = 0;
async function visit(browser, url, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", extraHTTPHeaders: { "cf-connecting-ip": `203.0.113.${++visits}` }, ...options });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector("#country");
  return page;
}

/** Clicks every country on the map and reads the box each time. */
async function clickAll(browser, url) {
  const page = await visit(browser, url);
  await page.waitForTimeout(500);
  // A point well inside each country, that nothing covers.
  const points = await page.evaluate(({ codes, runs, spots, cell, cols }) => {
    const grid = [];
    for (let i = 0; i < runs.length; i += 2) for (let k = 0; k < runs[i]; k++) grid.push(runs[i + 1]);
    const r = document.querySelector(".land").getBoundingClientRect(), b = r.width / cols, best = new Map();
    const free = (X, Y) => document.elementFromPoint(X, Y)?.closest(".world");
    // Clicks near a tiny country go to it, so stay away from those.
    const tiny = Object.values(spots).filter((s) => s.small).map((s) => [r.x + (s.x / cell) * b, r.y + (s.y / cell) * b]);
    grid.forEach((id, i) => {
      if (!id) return;
      const x = i % cols, y = Math.floor(i / cols), X = r.x + (x + 0.5) * b, Y = r.y + (y + 0.5) * b;
      let n = 0;
      for (let d = 1; d < 5; d++) for (const j of [i - d, i + d, i - d * cols, i + d * cols]) if (grid[j] === id) n++;
      if (tiny.some(([u, v]) => Math.hypot(u - X, v - Y) < 7)) n -= 20;
      if (n > (best.get(id)?.n ?? -1) && free(X, Y)) best.set(id, { X, Y, n });
    });
    return Object.entries(spots).flatMap(([code, s]) => {
      const X = r.x + (s.x / cell) * b, Y = r.y + (s.y / cell) * b;
      const p = s.small ? (free(X, Y) ? { X, Y } : null) : best.get(codes.indexOf(code));
      return p ? [{ code, X: p.X, Y: p.Y }] : [];
    });
  }, { codes: map.codes, runs: map.runs, spots: map.spots, cell: map.cell, cols: map.width / map.cell });
  const wrong = [];
  for (const { code, X, Y } of points) {
    await page.mouse.click(X, Y);
    const got = await page.waitForFunction((n) => document.querySelector("#country").value === n, names[code], { timeout: 400, polling: 10 }).then(() => names[code], () => page.inputValue("#country"));
    if (got !== names[code]) wrong.push(`${names[code]} gave ${got || "nothing"}`);
  }
  assert.ok(points.length >= 185, `only ${points.length} countries can be reached with a click`);
  assert.deepEqual(wrong, []);
  // The sea is not a country, and keeps what was there.
  const before = await page.inputValue("#country");
  const sea = await page.evaluate(() => { const r = document.querySelector(".land").getBoundingClientRect(); return { x: r.x + r.width * 0.12, y: r.y + r.height * 0.62 }; });
  await page.mouse.click(sea.x, sea.y);
  assert.equal(await page.inputValue("#country"), before);
  // Three clicks and Enter fill the places. Then a click on a picked country offers to change it.
  const three = ["BR", "AU", "CA"].map((c) => points.find((p) => p.code === c));
  for (const [n, p] of three.entries()) {
    await page.mouse.click(p.X, p.Y);
    await page.waitForFunction((x) => document.querySelector("#country").value === x, names[p.code]);
    await page.keyboard.press("Enter");
    await page.waitForFunction((x) => document.querySelectorAll(".slots .picked").length === x, n + 1);
  }
  await page.mouse.click(three[1].X, three[1].Y);
  await page.waitForSelector('#country[placeholder="Instead of Australia"]');
  assert.deepEqual(await page.$$eval(".slots .picked button > span", (l) => l.map((x) => x.textContent)), ["Brazil", "Australia", "Canada"]);
  await page.context().close();
  return points.length;
}

/** Copy, paste, and what happens when the browser allows neither. */
async function wherecode(browser, url) {
  const open = async (page) => {
    await page.click(".chip");
    await page.waitForFunction(() => document.querySelector(".den .nameplate span").textContent.length > 3);
    await page.click(".tabs button:nth-child(3)");
    await page.waitForSelector(".code code");
  };
  const a = await visit(browser, url, { viewport: { width: 390, height: 844 } });
  await a.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(a);
  const code = await a.textContent(".code code"), name = await a.textContent(".den .nameplate span");
  await a.click(".code .go");
  await a.waitForSelector(".code.copied");
  assert.equal(await a.evaluate(() => navigator.clipboard.readText()), code);
  assert.equal(await a.evaluate(() => String(getSelection())), code, "all of it is selected too");
  await a.waitForSelector(".code:not(.copied)", { timeout: 5000 }); // ready to copy again
  // Pasting your own does nothing.
  await a.click(".papers .field .go:has-text('Paste')");
  await a.waitForSelector(".papers .oops");
  assert.match(await a.textContent(".papers .oops"), /the one you are using/);
  // Another browser: one tap on Paste opens it.
  const b = await visit(browser, url, { viewport: { width: 390, height: 844 } });
  await b.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(b);
  const own = await b.textContent(".den .nameplate span");
  assert.notEqual(own, name);
  await b.evaluate((t) => navigator.clipboard.writeText(t), `  ${code.toLowerCase()}\n`);
  await b.click(".papers .field .go:has-text('Paste')");
  await b.waitForSelector(".papers .good");
  assert.equal(await b.textContent(".papers .good"), `Welcome back, ${name}!`);
  assert.equal(await b.textContent(".code code"), code);
  // Nothing useful on the clipboard says so, and changes nothing.
  await b.evaluate(() => navigator.clipboard.writeText("milk, eggs"));
  await b.click(".papers .field .go:has-text('Paste')");
  await b.waitForSelector(".papers .oops");
  assert.equal(await b.textContent(".code code"), code);
  await b.fill("#other-code", "");
  await b.click(`.papers .read:has-text("Go back to ${own}")`);
  await b.waitForFunction((n) => document.querySelector(".den .nameplate span").textContent === n, own);
  // No clipboard at all: the code gets selected, and the box takes the focus.
  const c = await visit(browser, url);
  await c.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: undefined }); document.execCommand = () => false; });
  await open(c);
  await c.click(".code .go");
  await c.waitForSelector(".papers section .oops");
  assert.equal(await c.evaluate(() => String(getSelection())), await c.textContent(".code code"));
  await c.click(".papers .field .go:has-text('Paste')");
  assert.ok(await c.evaluate(() => document.activeElement.id === "other-code"));
  // The pencil by the name goes straight to the name.
  await c.click(".den .nameplate");
  assert.ok(await c.evaluate(() => document.activeElement.id === "my-name"));
  await c.fill("#my-name", "ab");
  await c.keyboard.press("Enter");
  await c.waitForSelector(".papers form .oops");
  const fresh = `Tester ${Date.now() % 100000}`;
  await c.fill("#my-name", fresh);
  await c.keyboard.press("Enter");
  await c.waitForFunction((n) => document.querySelector(".den .nameplate span").textContent === n, fresh);
  // The code is never in the address or kept where a page script of another site could read it.
  assert.ok(!c.url().includes("WB-"));
  assert.ok(!(await c.evaluate(() => document.cookie)).includes("WB-"), "scripts cannot read the cookie");
  for (const p of [a, b, c]) await p.context().close();
}

export async function extras(browser, url) {
  const [clicked] = await Promise.all([clickAll(browser, url), wherecode(browser, url)]);
  return `${clicked} countries clicked, and the wherecode copied and pasted`;
}
