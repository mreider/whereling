import { existsSync } from "node:fs";
import { join } from "node:path";
import { Specimen } from "../shared/schema";
import { countryName } from "../shared/countries";
import { loadRaw, ROOT } from "./content";

const problems: string[] = [];
const ids = new Set<string>();
const notes: string[] = [];
for (const { path, wing, data } of loadRaw()) {
  const parsed = Specimen.safeParse(data);
  if (!parsed.success) {
    for (const i of parsed.error.issues) problems.push(`${path}: ${i.path.join(".")} ${i.message}`);
    continue;
  }
  const s = parsed.data;
  if (s.wing !== wing) problems.push(`${path}: wing is "${s.wing}" but the file is in ${wing}`);
  if (!path.endsWith(`/${s.id}.json`)) problems.push(`${path}: file name does not match id "${s.id}"`);
  if (ids.has(s.id)) problems.push(`${path}: id "${s.id}" is used twice`);
  ids.add(s.id);
  const art = [`content/plates/${s.image.file}.jpg`, ...[".webp", "-40.png", "-60.png", "-96.png"].map((end) => `web/public/art/${s.image.file}${end}`)];
  for (const file of art) if (!existsSync(join(ROOT, file))) problems.push(`${path}: missing ${file}`);
  if (s.image.license.startsWith("CC BY") && !s.image.url) problems.push(`${path}: a CC BY image needs a link`);
  const single = s.countries.filter((c) => c.sources.length < 2).map((c) => countryName(c.code));
  notes.push(`${s.id}: ${s.countries.length} yes, ${s.disputed.length} disputed, ${s.ruledOut.length} ruled out, ${single.length} from one source, ${s.review}`);
}
console.log(notes.join("\n"));
if (problems.length) {
  console.error("\n" + problems.join("\n"));
  process.exit(1);
}
console.log(`\n${ids.size} records are valid.`);
