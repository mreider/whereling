import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Specimen, WINGS } from "../shared/schema";

export const ROOT = new URL("..", import.meta.url).pathname;
const dir = join(ROOT, "content/specimens");

export function loadRaw() {
  return WINGS.flatMap((wing) =>
    readdirSync(join(dir, wing))
      .filter((f) => f.endsWith(".json"))
      .map((f) => ({ path: `${wing}/${f}`, wing, data: JSON.parse(readFileSync(join(dir, wing, f), "utf8")) })),
  );
}
export const load = (): Specimen[] => loadRaw().map((r) => Specimen.parse(r.data));
