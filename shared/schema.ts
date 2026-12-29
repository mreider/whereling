import { z } from "zod";
import { isCountry } from "./countries";

/** Nature comes up twice a day, the world we live in three times. See shared/daily.ts. */
export const NATURE = ["animals", "plants", "earth", "gone", "invaders"] as const;
export const WORLD = ["extremes", "made", "power", "people", "food", "culture", "language"] as const;
export const WINGS = [...NATURE, ...WORLD] as const;
export type Wing = (typeof WINGS)[number];

/** Licenses that allow commercial use without share-alike terms on the whole game. */
export const IMAGE_LICENSES = ["Public domain", "CC0", "CC BY 2.0", "CC BY 2.5", "CC BY 3.0", "CC BY 4.0", "Original"] as const;

const code = z.string().refine(isCountry, "unknown country code");
const text = z.string().trim().min(1);
const sources = z.array(text).min(1);

export const Specimen = z
  .object({
    /** One question. Two records may share a specimen, such as lions today and lions lost. */
    id: z.string().regex(/^[a-z0-9-]+$/),
    specimen: z.string().regex(/^[a-z0-9-]+$/),
    wing: z.enum(WINGS),
    name: text,
    scientific: z.string().optional(),
    question: text,
    /** The rule in a few words, shown beside the question. */
    /** Says what counts, so it always ends that way: "Zoos don't count". Never a riddle or a fun fact. */
    tag: text.max(30).regex(/ counts?$/, "must say what counts"),
    /** What counts, in one or two plain sentences. Shown to the player before guessing. */
    rule: text,
    /** Surprise: 1 Familiar, 2 Lesser known, 3 Surprising, 4 Astonishing. */
    countries: z.array(z.object({ code, level: z.number().int().min(1).max(4), why: text.optional(), sources })).min(1),
    /** Sources disagree, or we could not settle it. Costs nothing to guess. */
    disputed: z.array(z.object({ code, why: text, sources: z.array(text).default([]) })).default([]),
    /** Checked and found not to count, with the reason. */
    ruledOut: z.array(z.object({ code, why: text, sources })).default([]),
    /** Shown after the round. */
    story: text,
    fact: z.object({ text, source: text }),
    sources: z.array(z.object({ id: text, title: text, url: z.url(), license: text })).min(1),
    image: z.object({
      /** Name of the plate in content/plates and of the art made from it. */
      file: z.string().regex(/^[a-z0-9-]+$/),
      alt: text,
      credit: text,
      license: z.enum(IMAGE_LICENSES),
      url: z.url().optional(),
    }),
    review: z.enum(["draft", "checked"]),
  })
  .strict()
  .superRefine((s, ctx) => {
    const known = new Set(s.sources.map((x) => x.id));
    const seen = new Set<string>();
    const cited = [s.fact.source];
    for (const list of [s.countries, s.disputed, s.ruledOut])
      for (const c of list) {
        if (seen.has(c.code)) ctx.addIssue({ code: "custom", message: `${c.code} is listed twice` });
        seen.add(c.code);
        cited.push(...c.sources);
      }
    for (const id of new Set(cited)) if (!known.has(id)) ctx.addIssue({ code: "custom", message: `unknown source "${id}"` });
    for (const id of known) if (!cited.includes(id)) ctx.addIssue({ code: "custom", message: `source "${id}" is never used` });
    for (const c of s.countries)
      if (c.level >= 3 && !c.why) ctx.addIssue({ code: "custom", message: `${c.code} is surprising, so it needs a "why"` });
  });
export type Specimen = z.infer<typeof Specimen>;
