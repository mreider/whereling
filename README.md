# Whereling
A daily game about where things on Earth are found: animals, plants, minerals and fossils, things that are gone, and invaders.

Each day has five specimens. Name a country where one is found and points go in your pot, with more for a surprising answer. Then bank the pot or name another country. One wrong country loses it.

**Status: pilot.** Ten draft records and one playable round. No collection or boards yet.

Deployed at [wherel.ing](https://wherel.ing), marked so search engines do not list it.

## Run it
Needs Node 22.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

| Command | What it does |
|---|---|
| `npm run check` | Types, content rules and tests |
| `npm run test:browser` | Plays a full set in a real browser (needs Playwright) |
| `npm run build:solo` | Playtest build with no server. It contains the answers, so never deploy it as the game |
| `python3 tools/art.py` | Remakes the game's pictures from the plates (needs Pillow and numpy) |
| `npm run simulate` | Tests the points against players of different skill |

## Deploy
`npm run build && npx wrangler deploy` with a Cloudflare token. Run new migrations first with `npx wrangler d1 migrations apply whereling --remote`. The `DAILY_SEED` secret is already set; changing it reorders future days.

Where Cloudflare's asset upload is not possible, `tools/pack.ts` packs the site into the Worker instead. The pilot was deployed that way.

To let search engines in, remove `X-Robots-Tag` from `web/public/_headers`.

## How it fits together
- `content/specimens` holds one file per question. See `content/SOURCES.md` for the rules.
- `shared` holds the game rules, used by both the server and the playtest build.
- `worker` is a Cloudflare Worker with a D1 database. It scores every guess, and sends answers only after a round ends.
- `content/plates` holds the source pictures. `tools/art.py` turns each one into three pixel versions and a sharp one, using `content/art.json`.
- `web` is the Preact interface. `web/map.json` is made by `tools/build-map.ts`.
