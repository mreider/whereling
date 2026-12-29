// Plays a whole day against the real Worker and local database, by keyboard, on phone and desktop screens.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { audit, problems } from "./audit.mjs";
import { extras } from "./extras.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const names = Object.fromEntries(JSON.parse(readFileSync("content/countries.json", "utf8")).countries.split(";").map((r) => r.split("|")).map((r) => [r[0], r[2]]));
const records = readdirSync("content/specimens", { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync("content/specimens/" + f, "utf8")));
const PORT = 4188;
const best = (s) => {
  const top = s.countries.map((c) => [0, 5, 15, 40, 100][c.level]).sort((a, b) => b - a).slice(0, 3);
  return top.reduce((t, p) => t + p, 0) + 5 * Math.min(3 - top.length, s.disputed.length) + (s.countries.length <= 3 ? 25 : 0);
};

let players = 0;
/** Buys a whereling, sends it to someone in another browser, and opens the same wherecode there. */
async function trade(browser, page, bucks, onScreen) {
  const visit = async () => {
    const p = await (await browser.newContext({ viewport: page.viewportSize(), reducedMotion: "reduce", extraHTTPHeaders: { "cf-connecting-ip": `198.51.100.${++players}` } })).newPage();
    await p.goto(`http://localhost:${PORT}/`);
    await p.waitForSelector("#country");
    return p;
  };
  const holds = (p) => p.waitForFunction((n) => parseInt(document.querySelector(".den .purse").textContent) === n, bucks - 100, { timeout: 4000 });
  const friend = await visit();
  await friend.click(".chip");
  await friend.waitForFunction(() => document.querySelector(".den .nameplate span").textContent.length > 3);
  const to = await friend.textContent(".den .nameplate span");
  await page.click(".end .shop");
  await page.waitForSelector(".den[open]");
  await page.waitForTimeout(400);
  await audit(page, "shop");
  await page.click(".card:has-text('Phoenix Nick')");
  assert.equal(await page.locator(".sheet .buy").count(), 0, "too dear");
  await page.keyboard.press("Escape");
  await page.click(".card:has-text('Frog Doug')");
  await onScreen(".sheet .buy");
  await page.waitForTimeout(400);
  await audit(page, "sheet");
  await page.keyboard.press("Enter"); // yes
  await page.waitForSelector(".sheet.new");
  await page.keyboard.press("Enter"); // wear it
  await page.waitForSelector(".card.worn:has-text('Frog Doug')");
  await holds(page);
  await page.click(".card:has-text('Frog Doug')");
  await page.click(".sheet .plain");
  await page.keyboard.type("Nobody At All");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".sheet .oops");
  await page.fill(".sheet input", to.toLowerCase());
  await page.keyboard.press("Enter");
  await page.waitForSelector(".sheet.sure");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".sheet.sent");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".card.worn", { state: "detached" });
  await friend.reload();
  await friend.waitForSelector(".gift .go");
  assert.match(await friend.textContent(".gift .from"), /sent you Frog Doug$/);
  await friend.keyboard.press("Enter"); // keep it
  await friend.waitForSelector(".gift", { state: "detached" });
  await friend.click(".chip");
  await friend.click(".tabs button:nth-child(2)");
  await friend.waitForSelector(".card.worn:has-text('Frog Doug')");
  // The wherecode opens the same player, and the finished day, somewhere else. A wrong one changes nothing.
  await page.click(".tabs button:nth-child(3)");
  await audit(page, "wherecode");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.click(".code code"); // anywhere on the panel copies
  await page.waitForSelector(".code.copied");
  assert.equal(await page.textContent(".code .go"), "Copied! my wherecode");
  const code = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(code, /^WB(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
  assert.equal(code, await page.textContent(".code code"));
  await page.click(".den .close");
  await friend.click(".tabs button:nth-child(3)");
  await friend.fill("#other-code", "WB-1234-1234-1234-1234");
  await friend.keyboard.press("Enter");
  await friend.waitForSelector(".papers .oops");
  assert.equal(await friend.textContent(".den .nameplate span"), to);
  await friend.fill("#other-code", code.toLowerCase());
  await friend.keyboard.press("Enter");
  await friend.waitForSelector(".papers .good");
  await holds(friend);
  await friend.click(`.papers .read:has-text("Go back to ${to}")`);
  await friend.waitForFunction((n) => document.querySelector(".den .nameplate span").textContent === n, to);
  await friend.context().close();
}
async function play(browser, viewport, calm) {
  // Each player has an address, because the server limits requests from any one.
  const extraHTTPHeaders = { "cf-connecting-ip": `192.0.2.${++players}` };
  const page = await (await browser.newContext({ viewport, extraHTTPHeaders, reducedMotion: calm ? "reduce" : "no-preference" })).newPage();
  const where = `${viewport.width}x${viewport.height}`;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && !r.url().endsWith("who?name=Nobody%20At%20All") && errors.push(`${r.status()} ${r.url()}`));
  await page.goto(`http://localhost:${PORT}/`);
  const onScreen = async (...parts) => {
    for (const p of parts) {
      const b = await page.locator(p).first().boundingBox();
      assert.ok(b && b.x >= -1 && b.y >= -1 && b.x + b.width <= viewport.width + 1 && b.y + b.height <= viewport.height + 1, `${p} is off screen at ${where}: ${JSON.stringify(b)}`);
    }
  };

  const focused = (part) => page.waitForFunction((x) => document.activeElement.matches(x), part, { timeout: 4000 }).catch(() => { throw new Error(`${part} does not take the focus at ${where}`); });

  let expected = 0, clicks = 0;
  const bar = async (part = ".strip") => Object.fromEntries(await page.$eval(`${part} .tube`, (t) => ["now", "max"].map((k) => [k, Number(t.getAttribute(`aria-value${k}`))])));
  /** The day's highest score. Known from the start, and it never changes. */
  let most = 0;
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector("#country");
    const title = await page.textContent("#question");
    const s = records.find((r) => r.question === title);
    assert.ok(s, `no record asks "${title}"`);
    const { now, max } = await bar();
    assert.equal(now, expected, "the bar holds the points so far");
    assert.equal(max, (most ||= max));
    assert.equal(await page.textContent(".strip .tally"), `${expected}/${most}`);
    await onScreen(".strip .tube", ".strip .tally", ".daytag");
    if (viewport.height > 430) await onScreen(".hud", ".chip"); // a phone on its side has no room for it
    await onScreen(".bubble", ".tag", ".plate", ".slots", "#country");
    await page.waitForTimeout(calm ? 50 : 450); // the bubble lands
    await audit(page, `question ${s.id}`);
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
    // Right countries first, then wrong ones. Later rounds have more right ones. The last one cannot be beaten.
    const last = i === 4, right = (last ? [...s.countries].sort((a, b) => b.level - a.level) : s.countries).slice(0, Math.min(i + 1, 3));
    const wrong = Object.keys(names).filter((c) => ![...s.countries, ...s.disputed].some((x) => x.code === c));
    const spare = last ? s.disputed.map((c) => c.code) : [], codes = [...right.map((c) => c.code), ...spare, ...wrong].slice(0, 3);
    if (i === 1) {
      // Fill up with a mistake, then change it in its place.
      const inOrder = () => page.$$eval(".slots .picked button > span", (l) => l.map((x) => x.textContent));
      for (const [n, c] of [wrong[5], codes[1], codes[2]].entries()) await say(c, n + 1);
      await page.waitForSelector(".submit");
      const change = async (n) => { await page.focus(`.slots li:nth-child(${n}) button`); await page.keyboard.press("Enter"); await focused("#country"); };
      await change(1);
      assert.equal(await page.locator(".submit").count(), 0, "no submitting while a pick is being changed");
      await onScreen("#country", ".slots");
      await page.keyboard.press("Escape"); // leaves it as it was
      await focused(".submit");
      await change(1);
      await say(codes[1], 3); // a repeat changes nothing
      assert.deepEqual(await inOrder(), [wrong[5], codes[1], codes[2]].map((c) => names[c]));
      await say(codes[0], 3);
      await focused(".submit");
      assert.deepEqual(await inOrder(), codes.map((c) => names[c]), "the new pick takes the old one's place");
    } else if (i === 2 && viewport.width >= 760) {
      // On a big screen, a click on the map puts the country in the box, and Enter picks it.
      const spots = JSON.parse(readFileSync("web/map.json", "utf8"));
      const big = codes.filter((c) => !spots.spots[c].small);
      for (const [n, c] of codes.entries()) {
        if (!big.includes(c)) { await say(c, n + 1); continue; }
        await page.waitForTimeout(800); // the camera settles
        const at = spots.codes.indexOf(c), cols = spots.width / spots.cell;
        // The block of this country with the most of it all around, and nothing on top.
        const spot = await page.evaluate(({ at, cols, runs, rows }) => {
          const g = []; for (let i = 0; i < runs.length; i += 2) for (let k = 0; k < runs[i]; k++) g.push(runs[i + 1]);
          const r = document.querySelector(".land").getBoundingClientRect(), b = r.width / cols; let best = null;
          g.forEach((id, i) => {
            if (id !== at) return;
            const x = i % cols, y = Math.floor(i / cols), X = r.x + (x + 0.5) * b, Y = r.y + (y + 0.5) * b;
            let n = 0; for (let d = 1; d < 6; d++) for (const j of [i - d, i + d, i - d * cols, i + d * cols]) if (g[j] === at) n++;
            if (document.elementFromPoint(X, Y)?.closest(".world") && (!best || n > best.n)) best = { X, Y, n };
          });
          return best;
        }, { at, cols, runs: spots.runs });
        if (!spot || spot.n < 8) { await say(c, n + 1); continue; }
        await page.mouse.click(spot.X, spot.Y);
        await page.waitForFunction((name) => document.querySelector("#country").value === name, names[c], { timeout: 4000 }).catch(() => { throw new Error(`a click on ${names[c]} did not fill the box at ${where}`); });
        clicks++;
        await focused("#country");
        await page.keyboard.press("Enter");
        await picked(n + 1);
      }
    } else for (const [n, c] of codes.entries()) {
      await say(c, n + 1);
      if (i === 0 && n === 1) {
        await page.reload(); // picks survive
        await picked(2);
      }
    }
    assert.equal(await page.locator(".cards, .fact").count(), 0, "nothing is given away before submitting");
    await onScreen(".submit", ".slots");
    await page.waitForTimeout(calm ? 50 : 400);
    await audit(page, `picked ${s.id}`);
    await focused(".submit"); // Enter submits
    await page.keyboard.press("Enter");
    const round = right.reduce((t, c) => t + [0, 5, 15, 40, 100][c.level], 0) + (right.length === s.countries.length ? 25 : 0) + 5 * codes.filter((c) => spare.includes(c)).length;
    const top = round === best(s);
    await page.waitForFunction(() => ![undefined, "Skip"].includes(document.querySelector(".onto")?.textContent), null, { timeout: 12000 });
    await page.waitForTimeout(600); // the total runs up
    assert.equal(await page.textContent(".onto"), right.length === s.countries.length ? "Tell me more" : "Where else?");
    await onScreen(".bank", ".hero img", ".hero .score", ".cards", top ? ".cheer" : ".show .key", ".onto");
    assert.equal(await page.locator(".cheer").count(), Number(top), `${s.id}: ${round} of ${best(s)}`);
    if (top) assert.equal(await page.locator(".paper").count() > 50, !calm, "confetti for a top score, but not with reduced motion");
    else assert.equal(await page.locator(".paper").count(), 0);
    await page.waitForTimeout(calm ? 0 : 500); // the bar stops shaking
    await audit(page, `points ${s.id}`);
    assert.equal(Number(await page.textContent(".hero .score b")), round, `${s.id} points at ${where}`);
    expected += round;
    assert.equal(Number(await page.textContent(".bank b")), expected);
    assert.deepEqual(await bar(".bank"), { now: expected, max: most });
    await focused(".onto"); // Enter goes to the map
    await page.keyboard.press("Enter");
    await page.waitForSelector(".fact");
    await onScreen(".slots", ".showing .key");
    await onScreen(".plate", ".fact", ".read", ".next");
    await page.waitForTimeout(calm ? 50 : 450);
    await audit(page, `map ${s.id}`);
    assert.equal(await page.locator(".plate .star").count(), Number(top));
    // Each answer that earned something is a stretch as long as its share of the day.
    const share = await page.$$eval(".strip .fuel", (l) => l.reduce((t, x) => t + parseFloat(x.style.width), 0));
    assert.ok(Math.abs(share - (expected / most) * 100) < 0.01, `the bar is ${share}% full at ${where}`);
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
  // The day is over: the points turn into wherebucks.
  await page.waitForSelector(".payday");
  await page.waitForFunction((n) => Number(document.querySelector(".till .purse").childNodes[1].textContent) === n, expected, { timeout: 6000 });
  await onScreen(".reel", ".payday h1", ".sum", ".till", ".till .nameplate", ".payday .go");
  assert.equal(await page.locator(".shares, .rows").count(), 0);
  assert.deepEqual(await bar(".payday"), { now: expected, max: most });
  await page.waitForTimeout(calm ? 50 : 1200);
  await audit(page, "payday");
  const name = await page.textContent(".till .nameplate");
  await focused(".payday .go");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".row.me");
  await page.waitForTimeout(calm ? 0 : 2300); // the row lands
  assert.match(await page.textContent(".row.me"), new RegExp(`${name} \\(you\\)${expected}$`));
  await onScreen(".list h1", ".row", ".row.me", ".list .facts", ".end .share", ".end .shop", ".soon");
  await page.waitForFunction(() => !document.querySelector(".paper, .bit"), null, { timeout: 9000 });
  await audit(page, "scores");
  if (viewport.width === 1280 || viewport.width === 360) await trade(browser, page, expected, onScreen);
  // Coming back shows the scores at once, and nothing to play.
  await page.reload();
  await page.waitForSelector(".row.me");
  assert.equal(await page.locator(".payday, #country").count(), 0);
  if (calm) assert.equal(await page.locator(".bar .run").count(), 0, "nothing moves on by itself with reduced motion");
  else if (viewport.width === 1280) {
    await page.waitForSelector(".answer", { timeout: 14_000 }); // it goes round by itself
    await page.click(".pace");
    assert.equal(await page.locator(".bar .run").count(), 0);
  }
  for (let i = 1; i <= 5; i++) {
    await page.click(`.reel button:nth-of-type(${i + 1})`);
    await page.waitForFunction(() => { const l = [...document.querySelectorAll(".shares li")]; return l.length > 2 && l.every((x) => x.classList.contains("lit")); }, null, { timeout: 9000 });
    await onScreen(".answer h1", ".still", ".answer .facts", ".shares", ".shares li:last-child", ".end .all");
    assert.equal(await page.locator(".shares .mine-too").count(), 3, "it shows the player's own answers");
    await page.waitForTimeout(calm ? 50 : 700);
    await audit(page, `answer ${i}`);
  }
  await page.click(".end .all");
  await page.waitForSelector("dialog[open] .yours");
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog", { state: "detached" });
  await page.keyboard.press("ArrowRight"); // round to the scores again
  await page.waitForSelector(".list");
  assert.deepEqual(await page.$$eval("img", (l) => l.filter((i) => !i.naturalWidth).map((i) => i.src)), []);
  assert.deepEqual(errors, []);
  if (viewport.height > 430) await page.click(".foot button");
  else await page.evaluate(() => { location.hash = "#about"; location.reload(); });
  await page.waitForSelector("dialog.about[open]");
  await audit(page, "about");
  assert.match(await page.textContent(".about .version"), /^Version \d+\.\d+\.\d+$/);
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog", { state: "detached" });
  return `${where}: ${expected} points${clicks ? `, ${clicks} clicked on the map` : ""}`;
}

const server = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { stdio: ["ignore", "pipe", "inherit"], detached: true });
try {
  await new Promise((ok, no) => {
    server.stdout.on("data", (d) => String(d).includes(String(PORT)) && ok());
    setTimeout(() => no(new Error("the dev server did not start")), 60_000).unref();
  });
  const browser = await chromium.launch();
  await play(browser, { width: 390, height: 844 }, true); // first, so the dev server has warmed up
  const runs = await Promise.allSettled([
    play(browser, { width: 390, height: 844 }),
    play(browser, { width: 390, height: 508 }), // keyboard open
    play(browser, { width: 360, height: 640 }),
    play(browser, { width: 1280, height: 800 }),
    play(browser, { width: 1000, height: 498 }), // short, wide window
    play(browser, { width: 844, height: 390 }, true), // phone on its side
    extras(browser, `http://localhost:${PORT}/`),
  ]);
  await browser.close();
  const failed = runs.filter((r) => r.status === "rejected");
  console.log([...runs.map((r) => r.value ?? `FAILED: ${r.reason.stack}`), ...new Set(problems)].join("\n"));
  assert.equal(failed.length + problems.length, 0, "see above");
} finally {
  process.kill(-server.pid);
}
