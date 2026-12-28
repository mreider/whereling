import raw from "../content/countries.json";

export interface Country {
  code: string;
  /** ISO numeric id used by the map shapes, or null when the map has none. */
  mapId: string | null;
  name: string;
  aliases: string[];
}
export interface Place {
  name: string;
  country: string;
  mapId: string | null;
}
/** One thing a player can type: a country, or a place that belongs to one. */
export interface Choice {
  label: string;
  code: string;
  place?: string;
}

const id = (s: string | undefined) => (s && s !== "-" ? s : null);

export const COUNTRIES: Country[] = raw.countries.split(";").map((row) => {
  const [code, num, name, ...aliases] = row.split("|");
  return { code: code!, mapId: id(num), name: name!, aliases };
});
export const PLACES: Place[] = raw.places.split(";").map((row) => {
  const [name, country, num] = row.split("|");
  return { name: name!, country: country!, mapId: id(num) };
});

const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));
export const isCountry = (code: unknown): code is string => typeof code === "string" && byCode.has(code);
export const countryName = (code: string) => byCode.get(code)?.name ?? code;

/** Lowercase, no accents, no punctuation, "saint" for "st". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "")
    .replace(/\bst\b/g, "saint");
}

interface Entry extends Choice {
  key: string;
  main: boolean;
}
const ENTRIES: Entry[] = [
  ...COUNTRIES.flatMap((c) => [
    { key: normalize(c.name), label: c.name, code: c.code, main: true },
    ...c.aliases.map((a) => ({ key: normalize(a), label: c.name, code: c.code, main: false })),
  ]),
  ...PLACES.map((p) => ({ key: normalize(p.name), label: p.name, code: p.country, place: p.name, main: false })),
];

const strip = ({ label, code, place }: Entry): Choice => (place ? { label, code, place } : { label, code });

/** The choice for text that names a country or place exactly, or null. */
export function matchExact(text: string): Choice | null {
  const key = normalize(text);
  const hit = key && ENTRIES.find((e) => e.key === key);
  return hit ? strip(hit) : null;
}

/** Autocomplete: names starting with the text first, then a later word starting with it. */
export function suggest(text: string, limit = 6): Choice[] {
  const key = normalize(text);
  if (!key) return [];
  const score = (e: Entry) => (e.key === key ? 0 : e.key.startsWith(key) ? 1 : e.key.includes(" " + key) ? 2 : 9);
  const seen = new Set<string>();
  return ENTRIES.map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s < 9)
    .sort((a, b) => a.s - b.s || Number(b.e.main) - Number(a.e.main) || a.e.label.localeCompare(b.e.label))
    .filter(({ e }) => !seen.has(e.label) && seen.add(e.label))
    .slice(0, limit)
    .map(({ e }) => strip(e));
}
