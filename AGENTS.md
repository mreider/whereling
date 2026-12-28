# Whereling: notes for whoever works on this next

A daily browser game about where things on Earth are found. Read this first, then `docs/design.md` for why the game is the way it is and what comes next. `README.md` has the commands.

## The game in a minute
- Five rounds a day, the same for everyone, one per **wing**: animals, plants, earth, gone, invaders. A new set starts at 00:00 UTC.
- A round shows a picture and a question ("Where do Atlantic puffins nest?"). The player types countries.
- There are five **tries** a round. A right country scores by how surprising it is: Familiar 5, Lesser known 15, Surprising 40, Astonishing 100.
- A wrong country uses a try but never takes points away. A disputed or repeated one uses no try.
- The round ends after five tries, or when every country is named, which earns 25 extra.
- The game never says how many countries are left. That uncertainty is the game.
- The picture sharpens with each right country: 40, 60, then 96 pixels wide, always recognizable, and full detail when the round ends.
- Five small characters, the **wherelings**, show progress along the top. The current one asks the question in a speech bubble, then tells the fact.

## Where things are
| Path | What |
|---|---|
| `shared/engine.ts` | The rules, points and what a player may see. Pure functions, used by server and browser |
| `shared/schema.ts` | The shape of a record, and most content rules |
| `shared/daily.ts` | Picks each day's set |
| `shared/countries.ts` | Country names, aliases, territories, search |
| `worker/app.ts` | The API: `GET /api/today`, `POST /api/guess` |
| `migrations/` | D1 tables. Add new files, never edit an applied one |
| `web/App.tsx` | All screens. `Picture`, `WorldMap` and `CountryInput` sit beside it |
| `web/style.css` | All styling. The colors and fonts are variables at the top |
| `web/solo.ts` | Runs the whole game in the browser for playtests |
| `content/specimens/<wing>/<id>.json` | The questions and answers |
| `content/plates`, `content/art.json`, `tools/art.py` | Source pictures, and how they become the pixel art in `web/public/art` |
| `tools/research`, `content/pictures.json` | Notes and proofs behind 140 of the questions, and their picture credits. `build.py` turns them into records |
| `tools/validate.ts`, `tools/simulate.ts` | Content checks, and a simulation for tuning points |
| `content/SOURCES.md` | Which sources may be used and why. Read it before adding content |

## Must stay true
1. **Answers stay on the server until a round ends.** `question()` in `shared/engine.ts` is all a player gets before that. Picture credits wait too, because file names give places away. Never deploy the solo build as the game: it contains every answer.
2. **`DAILY_SEED` is secret.** The repo is public, so the seed is the only thing hiding which question comes next. It is set in Cloudflare and nobody has a copy. Changing it only reorders future days.
3. **Nothing that forbids commercial use.** No non-commercial data or pictures. IUCN and Mindat may be linked, never copied.
4. **Every country needs a source.** Surprising and Astonishing ones also need a `why`. Where sources disagree, mark it `disputed`.
5. **Looking costs no database write.** A player is saved on their first guess. The free daily allowance is shared with other sites on the account.
6. **Little text on screen.** One question, one short tag, one fact. Everything else goes behind the "i" button. It should be playable without instructions. The tag says what counts, in plain words that end in "count": "Zoos don't count", never "Not in zoos" or a fun fact.
7. **Our own words and look.** Do not borrow terms, layout or code from other geography games.
8. **Works for everyone.** Keyboard only, screen readers, reduced motion, and never color alone: each level also has a shape and a map pattern.
9. **Plain writing.** Short, simple sentences. No em dashes anywhere, in the game, docs or commits.

## Working on it
- `npm run check` (types, content, tests) and `npm run test:browser` (plays full days at six screen sizes) must pass before a push.
- Look at screenshots after any visual change, on a phone, a phone with the keyboard open (about 390x508), and a desktop.
- To try it without a server, `npm run build:solo` and serve `dist-solo`.
- To change one of the 140 questions listed in `tools/research/records`, change it there and run `build.py`, not the JSON.
- A new question needs: a record, a plate in `content/plates`, an entry in `content/art.json`, then `python3 tools/art.py <name>` and `npm run validate`.
- `web/public/pets` holds the characters: 18 by 18 pixels, each with `-waiting` and `-lost` versions.
- The repo and local folder may still be called `geopets`, the first working name. The browser storage key `geopets-solo` keeps it on purpose.

## Releasing
**"Release" means:** merge to `main`, then push a tag such as `v0.2.0`, or publish a GitHub release with that tag. `.github/workflows/release.yml` checks, builds, migrates the database, deploys, and tests the live site. Nothing else deploys. Release only when the owner asks.

It needs the repository secret `CLOUDFLARE_API_TOKEN`. To undo a bad release, run `npx wrangler rollback`. This does not undo migrations, so each migration must also work with the version before it.

Site: https://wherel.ing. Cloudflare Worker `whereling`, D1 database `whereling`. Other Workers and databases on the account belong to other projects: leave them alone.

In a Claude cloud session, Cloudflare's asset upload fails, because the session replaces the upload's own pass with the saved token. Use the release workflow. `tools/pack.ts` is the fallback.
