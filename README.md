# Whereling
A daily game about where things on Earth are found: animals, plants, minerals and fossils, things that are gone, invaders, and the extremes, products, power, people, food, culture and languages of the world.

Each day has five questions. You name three countries for each one, and can change them until you submit. Surprising answers score more.

**Status: pilot.** 1,160 draft records (900 in play), daily high scores, and wherelings to buy and send with the wherebucks you earn. No private boards yet.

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
| `npm run test:browser` | Plays full days in a real browser at six sizes, checks the layout of every screen, clicks every country and copies and pastes a wherecode (needs Playwright) |
| `npm run build:solo` | Playtest build with no server. It contains the answers, so never deploy it as the game |
| `python3 tools/art.py` | Remakes the game's pictures from the plates (needs Pillow and numpy) |
| `npm run simulate` | Tests the points against players of different skill |

## Release
Run `npm version 0.2.0 --no-git-tag-version` with the new number and merge that to `main`. GitHub Actions checks, builds and deploys it, then makes the tag and the GitHub release. Pushing a tag, or publishing a GitHub release with one, also works. Other merges do not deploy. This needs a `CLOUDFLARE_API_TOKEN` repository secret.

## How it fits together
`AGENTS.md` has the rules that must stay true, and `docs/design.md` the reasons and the roadmap.

- `content/specimens` holds one file per question. See `content/SOURCES.md` for the rules.
- `shared` holds the game rules, used by both the server and the playtest build.
- `worker` is a Cloudflare Worker with a D1 database. It scores every round, and sends answers only after a round ends.
- `content/plates` holds the source pictures. `tools/art.py` turns each one into three pixel versions and a sharp one, using `content/art.json`.
- `web` is the Preact interface. `web/map.json` is made by `tools/build-map.ts`.
