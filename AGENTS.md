# Whereling: notes for whoever works on this next

A daily browser game about where things on Earth are found. Read this first, then `docs/design.md` for why the game is the way it is and what comes next. `README.md` has the commands.

## The game in a minute
- Five rounds a day, the same for everyone, one per **wing**: animals, plants, earth, gone, invaders. A new set starts at 00:00 UTC.
- A round shows a picture and a question ("Where do Atlantic puffins nest?"). The player types three countries.
- Until they submit, any **pick** can be changed, and nothing says whether it is right. Pressing a numbered place opens it for typing, and the old answer stays until a new one replaces it.
- On a screen 760 pixels or wider, a click on the map puts that country in the type box, and Enter picks it. Submitting scores all three and ends the round.
- A right country scores by how surprising it is: Familiar 5, Lesser known 15, Surprising 40, Astonishing 100. A disputed one earns 5. A wrong one earns nothing and takes nothing away. Naming every country there is earns 25 extra.
- Then comes the **showcase**: each card opens with its level and points, the points fly into the character, and then up into the day's total. After it, the map shows every answer, with a key to the colors, and the character tells a fact.
- The game never says how many countries there are.
- When the day is done, the player signs with three initials and sees the day's ten best scores. Then the screen goes round by itself, darker than the game: the scores, then each answer, where countries light up with the share of players who named them. Coming back later the same day shows only this.
- One spot at the bottom always holds the next step: type box, Submit, "Where else?" (or "So where?" with none right, "Tell me more" with all found), Next.
- The picture sharpens with each pick, whether right or wrong: 40, 60, then 96 pixels wide, always recognizable, and full detail on the map screen.
- Five small characters, the **wherelings**, show progress along the top. The current one asks the question in a speech bubble, then tells the fact.

## Where things are
| Path | What |
|---|---|
| `shared/engine.ts` | The rules, points and what a player may see. Pure functions, used by server and browser |
| `shared/schema.ts` | The shape of a record, and most content rules |
| `shared/daily.ts` | Picks each day's set |
| `shared/countries.ts` | Country names, aliases, territories, search |
| `shared/board.ts` | The high scores, the counts of what everyone answered, and which answers the end of the day shows |
| `worker/app.ts` | The API: `GET /api/today`, `POST /api/submit`, `GET /api/board`, `POST /api/sign` |
| `migrations/` | D1 tables. Add new files, never edit an applied one |
| `web/App.tsx` | All screens. `End` (scores and the tour of answers), `More`, `Showcase`, `Picture`, `WorldMap`, `CountryInput` and `About` sit beside it, and `parts.tsx` holds the shapes and characters |
| `web/style.css` | All styling. The colors and fonts are variables at the top |
| `web/solo.ts` | Runs the whole game in the browser for playtests |
| `content/specimens/<wing>/<id>.json` | The questions and answers |
| `content/plates`, `content/art.json`, `tools/art.py` | Source pictures, and how they become the pixel art in `web/public/art` |
| `tools/research`, `content/pictures.json` | Notes and proofs behind 590 of the questions, and their picture credits. `build.py` turns them into records, and `draw.py` draws the maps and scenes that are our own |
| `tools/validate.ts`, `tools/simulate.ts` | Content checks, and a simulation for tuning points |
| `content/SOURCES.md` | Which sources may be used and why. Read it before adding content |

## Must stay true
1. **Answers stay on the server until a round ends.** `question()` in `shared/engine.ts` is all a player gets before that. Scores and what others answered wait until all five are done. Picture credits wait too, because file names give places away. Never deploy the solo build as the game: it contains every answer.
2. **`DAILY_SEED` is secret.** The repo is public, so the seed is the only thing hiding which question comes next. It is set in Cloudflare and nobody has a copy. Changing it only reorders future days.
3. **Nothing that forbids commercial use.** No non-commercial data or pictures. IUCN and Mindat may be linked, never copied.
4. **Every country needs a source.** Surprising and Astonishing ones also need a `why`. Where sources disagree, mark it `disputed`.
5. **Looking costs no database write.** A player is saved when they first submit, and each round is one write. The last round adds one to the `tallies` row of the day, and signing is one more. Statistics are read from that row: never count all the runs. The free daily allowance is shared with other sites on the account.
6. **Little text on screen.** One question, one short tag, one fact. Everything else goes behind "Read more", which follows the fact and starts with the player's own answers. It should be playable without instructions. The tag says what counts, in plain words that end in "count": "Zoos don't count", never "Not in zoos" or a fun fact.
7. **Our own words and look.** Do not borrow terms, layout or code from other geography games.
8. **Works for everyone.** Keyboard only, screen readers, reduced motion, and never color alone: each level also has a shape and a map pattern.
9. **Plain writing.** Short, simple sentences. No em dashes anywhere, in the game, docs or commits.

## Working on it
- `npm run check` (types, content, tests) and `npm run test:browser` (plays full days at six screen sizes) must pass before a push.
- Look at screenshots after any visual change, on a phone, a phone with the keyboard open (about 390x508), and a desktop.
- To try it without a server, `npm run build:solo` and serve `dist-solo`.
- To change one of the 590 questions listed in `tools/research/records`, change it there and run `build.py`, not the JSON.
- A new question needs: a record, a plate in `content/plates`, an entry in `content/art.json`, then `python3 tools/art.py <name>` and `npm run validate`.
- `web/public/pets` holds the characters: 18 by 18 pixels, each with `-waiting` and `-lost` versions.
- The repo and local folder may still be called `geopets`, the first working name. The browser storage key `geopets-solo` keeps it on purpose.

## Releasing
The version shown in the footer and on the About page comes from `package.json`.

**"Release" means:** merge a new version number to `main`. Set it with `npm version 0.2.0 --no-git-tag-version`, which changes `package.json` and the lock file. `.github/workflows/release.yml` then checks, builds, migrates the database, deploys, tests the live site, and makes the tag and GitHub release. The owner can also publish a GitHub release by hand, which deploys its tag. No other merge deploys, so never change the version in ordinary work. Release only when the owner asks.

It needs the repository secret `CLOUDFLARE_API_TOKEN`. To undo a bad release, run `npx wrangler rollback`. This does not undo migrations, so each migration must also work with the version before it.

Site: https://wherel.ing. Cloudflare Worker `whereling`, D1 database `whereling`. Other Workers and databases on the account belong to other projects: leave them alone.

In a Claude cloud session, Cloudflare's asset upload fails, because the session replaces the upload's own pass with the saved token. Use the release workflow. `tools/pack.ts` is the fallback.
