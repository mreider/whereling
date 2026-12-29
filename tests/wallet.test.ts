import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { buyError, NAME_MAX, nameError, newCode, NOBODY, randomName, readCode, sendError } from "../shared/wallet";
import { SHELVES, STARTER, WHERELINGS } from "../shared/wherelings";

test("codes are long, all different, and forgiving to type", () => {
  const many = Array.from({ length: 5000 }, newCode);
  assert.equal(new Set(many).size, 5000);
  for (const c of many.slice(0, 50)) for (const typed of [c, c.toLowerCase(), c.slice(3), c.replaceAll("-", ""), ` ${c} `]) assert.equal(readCode(typed), c);
  assert.equal(readCode("wb-OOOO-iiii-LLLL-2222"), "WB-0000-1111-1111-2222");
  for (const bad of ["", "WB-1234", "WB-UUUU-1111-1111-1111", "x".repeat(99), null, 5]) assert.equal(readCode(bad), null);
});
test("random names always pass the rules", () => {
  for (let i = 0; i < 20000; i++) {
    const n = randomName(i % 2 > 0);
    assert.ok(n.length <= NAME_MAX && nameError(n) === null, n);
  }
});
test("every shelf has six wherelings, all drawn, with short names", () => {
  assert.equal(readFileSync("web/wherelings.png").readUInt32BE(16), WHERELINGS.length * 18);
  assert.equal(new Set(WHERELINGS.flatMap((w) => [w.id, w.name])).size, WHERELINGS.length * 2);
  for (const s of SHELVES) assert.equal(s.items.length, 6);
  for (const w of WHERELINGS) assert.ok(w.name.length <= 15 && w.line.length <= 60, w.name);
});
/** The pixels of an 8-bit RGBA picture. */
function pixels(file: string) {
  const png = readFileSync(file), w = png.readUInt32BE(16), h = png.readUInt32BE(20), parts: Buffer[] = [];
  assert.deepEqual([png[24], png[25]], [8, 6]);
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(parts)), line = w * 4, out = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++) for (let x = 0, kind = raw[y * (line + 1)]!; x < line; x++) {
    const a = x > 3 ? out[y * line + x - 4]! : 0, b = y ? out[(y - 1) * line + x]! : 0, c = x > 3 && y ? out[(y - 1) * line + x - 4]! : 0, p = a + b - c;
    const near = [a, b, c].reduce((m, v) => (Math.abs(p - v) < Math.abs(p - m) ? v : m));
    out[y * line + x] = raw[y * (line + 1) + 1 + x]! + [0, a, b, (a + b) >> 1, near][kind]!;
  }
  return { w, h, at: (x: number, y: number) => out.readUInt32BE((y * w + x) * 4) };
}
test("every whereling is a drawing of its own, and nearly all blink", () => {
  const sheet = pixels("web/wherelings.png"), seen = new Set<string>();
  assert.equal(sheet.h, 36);
  /** Goggles, stalks and the like stay open. */
  let staring = 0;
  for (const w of WHERELINGS) {
    const face = (row: number) => Array.from({ length: 324 }, (_, i) => sheet.at(w.at * 18 + (i % 18), row * 18 + Math.floor(i / 18)));
    const open = face(0), shut = face(1);
    assert.ok(open.filter((p) => p & 0xff).length > 90, `${w.name} is nearly empty`);
    assert.ok(new Set(open).size >= 4, `${w.name} has too few colors`);
    const moved = open.filter((p, i) => p !== shut[i]).length;
    assert.ok(moved < 80, `${w.name} changes ${moved} pixels to blink`);
    if (!moved) staring++;
    seen.add(String(open));
  }
  assert.equal(seen.size, WHERELINGS.length);
  assert.ok(staring <= 6, `${staring} never blink`);
});
test("prices climb shelf by shelf, and each one needs its whole price", () => {
  const prices = SHELVES.map((s) => s.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  assert.equal(prices[0], 100);
  assert.equal(new Set(prices).size, prices.length);
  for (const w of WHERELINGS) {
    const me = (bucks: number, owned: string[] = []) => ({ ...NOBODY, name: "Me", bucks, owned });
    if (w.id === STARTER) { assert.ok(buyError(me(9999), w.id)); assert.ok(sendError(me(0), w.id, "You")); continue; }
    assert.equal(buyError(me(w.price), w.id), null);
    assert.equal(buyError(me(w.price - 1), w.id), "You need 1 more.");
    assert.equal(buyError(me(9999, [w.id]), w.id), `You already have ${w.name}.`);
    assert.equal(sendError(me(0, [w.id]), w.id, "You"), null);
    assert.equal(sendError(me(0), w.id, "You"), "You don't have that one.");
    assert.equal(sendError(me(0, [w.id]), w.id, "m-e"), "That's you.");
  }
});
test("no code can be guessed from another, and every letter is used", () => {
  const letters = Array.from({ length: 4000 }, newCode).map((c) => c.slice(3).replaceAll("-", ""));
  for (let i = 0; i < 16; i++) {
    const at = new Map<string, number>();
    for (const l of letters) at.set(l[i]!, (at.get(l[i]!) ?? 0) + 1);
    assert.equal(at.size, 32);
    assert.ok(Math.max(...at.values()) < 220, `place ${i} is not even`); // 125 is the mean
  }
});
