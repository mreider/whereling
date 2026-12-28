import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NAME_MAX, nameError, newCode, randomName, readCode } from "../shared/wallet";
import { SHELVES, WHERELINGS } from "../shared/wherelings";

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
