# Whereling: notes for whoever works on this next

A daily browser game about where things on Earth are found. Read this first, then `docs/design.md` for why the game is the way it is and what comes next. `README.md` has the commands.

## The game in a minute
- Five rounds a day, the same for everyone. Each question belongs to a **wing**. Two come from the nature wings (animals, plants, earth, gone, invaders) and three from the world wings (extremes, made, power, people, food, culture, language), never two from one wing, in any order. A new set starts at midnight in New York, for the whole world. Days are counted from Day 1, 2026-12-28. With 900 questions in play, 180 days pass before any returns, and then they come in new combinations.
- A player is known by a **wherecode**. It is never called a wallet in anything a player reads, although the code and the API still use that word. Each wherecode plays a day once, and pasting it elsewhere brings that day's game along.
- A **power bar** runs across the top of every screen: the day's points out of the most anyone could score that day. Each answer adds a stretch in the color of its level.
- A round shows a picture and a question ("Where do Atlantic puffins nest?"). The player types three countries.
- Until they submit, any **pick** can be changed, and nothing says whether it is right. Pressing a numbered place opens it for typing, and the old answer stays until a new one replaces it.
- On a screen 760 pixels or wider, a click on the map puts that country in the type box, and Enter picks it. Submitting scores all three and ends the round.
- A right country scores by how surprising it is: Familiar 5, Lesser known 15, Surprising 40, Astonishing 100. A disputed one earns 5. A wrong one earns nothing and takes nothing away. Naming every country there is earns 25 extra.
- Then comes the **showcase**: each card opens with its level and points, the points fly into the character, and then up into the power bar. A **top score**, which nothing could have beaten, gets confetti, and a star on that character. After it, the map shows every answer, with a key to the colors, and the character tells a fact.
- The game never says how many countries there are.
- When the day is done, the points become the player's **wherebucks**, one for one, and the day's ten best scores appear, each with a name and a whereling. Then the screen goes round by itself, darker than the game: the scores, then each answer, where countries light up with the share of players who named them. Coming back later the same day shows only this.
- One spot at the bottom always holds the next step: type box, Submit, "Where else?" (or "So where?" with none right, "Tell me more" with all found), Next.
- The picture sharpens with each pick, whether right or wrong: 40, 60, then 96 pixels wide, always recognizable, and full detail on the map screen.
- Wherebucks buy new wherelings to wear, from 100 (half a good day) to 1,500 (about a week). They can be sent to another player by name. The receiver sees a present before the game, and keeps it or takes its price. Everyone starts as Bear Goggles.
- Five small characters show progress along the top. The current one asks the question in a speech bubble, then tells the fact.

## Where things are
| Path | What |
|---|---|
| `shared/engine.ts` | The rules, points and what a player may see. Pure functions, used by server and browser |
| `shared/schema.ts` | The shape of a record, and most content rules |
| `shared/daily.ts` | Picks each day's set. `MIX` at the top says how many come from each group |
| `shared/resting.ts` | 260 questions that are kept but never picked, because few players know the thing or it is too close to another |
| `shared/countries.ts` | Country names, aliases, territories, search |
| `shared/wallet.ts`, `shared/wherelings.ts` | Codes, names, and the rules for buying and sending. The list of wherelings, with prices |
| `tools/wherelings_art.py` | The drawings, as text. `python3 tools/wherelings.py look.png` makes `web/wherelings.png` and a big picture to check |
| `shared/board.ts` | The high scores, the counts of what everyone answered, and which answers the end of the day shows |
| `worker/app.ts` | The API: `GET /api/today`, `POST /api/submit`, `GET /api/board`, `GET /api/who`, `POST /api/wallet/<open, enter, buy, wear, send, take, name>` |
| `tools/reap.sql` | Which unused players are deleted: empty ones after 30 days, all others after a year. Runs after each release, or from the `reap` workflow |
| `migrations/` | D1 tables. Add new files, never edit an applied one |
| `web/App.tsx` | All screens. `Wallet` (corner button, shop, wherecode, presents), `Power` (the power bar), `End` (payday, scores and the tour of answers), `More`, `Showcase`, `Picture`, `WorldMap`, `CountryInput` and `About` sit beside it, `parts.tsx` holds the shapes and characters, and `fx.tsx` the moving things, such as confetti |
| `web/style.css` | All styling. The colors and fonts are variables at the top |
| `web/solo.ts` | Runs the whole game in the browser for playtests |
| `content/specimens/<wing>/<id>.json` | The questions and answers |
| `content/plates`, `content/art.json`, `tools/art.py` | Source pictures, and how they become the pixel art in `web/public/art` |
| `tools/research`, `content/pictures.json` | Notes and proofs behind 590 of the questions, and their picture credits. `build.py` turns them into records, and `draw.py` draws the maps and scenes that are our own |
| `tools/research/world` | How the 560 questions of the world wings were made. `draw_world.py` and `draw_words.py` beside it draw our own pictures |
| `tools/validate.ts`, `tools/simulate.ts` | Content checks, and a simulation for tuning points |
| `content/SOURCES.md` | Which sources may be used and why. Read it before adding content |

## Must stay true
1. **Answers stay on the server until a round ends.** `question()` in `shared/engine.ts` is all a player gets before that. Scores and what others answered wait until all five are done. The day's highest possible score is sent from the start, but only as one total: a single round's would hint at its answers. On the last round it can be worked out, which we accept. Picture credits wait too, because file names give places away. Never deploy the solo build as the game: it contains every answer.
2. **`DAILY_SEED` is secret.** The repo is public, so the seed is the only thing hiding which question comes next. It is set in Cloudflare and nobody has a copy. Changing it only reorders future days.
3. **A wherecode is a key.** It is 16 random characters, made from nothing else. Only its owner is ever sent it, the database holds only its hash, and it never goes in an address, a log or an error. Others find a player by name. Each purchase or gift is one database step, so a double tap cannot spend or pay twice.
4. **Nothing that forbids commercial use.** No non-commercial data or pictures. IUCN and Mindat may be linked, never copied.
5. **Every country needs a source.** Surprising and Astonishing ones also need a `why`. Where sources disagree, mark it `disputed`.
6. **Looking costs no database write.** A player is saved when they first submit, and each round is one write. The last round also adds to the `tallies` row of the day and to the player's wherebucks. Statistics are read from that row: never count all the runs. The free daily allowance is shared with other sites on the account.
7. **Little text on screen.** One question, one short tag, one fact. Everything else goes behind "Read more", which follows the fact and starts with the player's own answers. It should be playable without instructions. The tag says what counts, in plain words that end in "count": "Zoos don't count", never "Not in zoos" or a fun fact.
8. **Our own words and look.** Do not borrow terms, layout or code from other geography games.
9. **Works for everyone.** Keyboard only, screen readers, reduced motion, and never color alone: each level also has a shape and a map pattern.
10. **Plain writing.** Short, simple sentences. No em dashes anywhere, in the game, docs or commits.

## Working on it
- `npm run check` (types, content, tests) and `npm run test:browser` (plays full days at six screen sizes) must pass before a push. The browser test also runs `tests/browser/audit.mjs` on each screen, which finds text that overlaps or is cut off and buttons that are covered or too small.
- Look at screenshots after any visual change, on a phone, a phone with the keyboard open (about 390x508), and a desktop.
- To try it without a server, `npm run build:solo` and serve `dist-solo`.
- To change one of the 590 questions listed in `tools/research/records`, change it there and run `build.py`, not the JSON. For the world wings, see `tools/research/world/README.md`.
- A new question needs: a record, a plate in `content/plates`, an entry in `content/art.json`, then `python3 tools/art.py <name>` and `npm run validate`.
- Adding or removing questions changes the order of all coming days, so a recent question may return sooner than usual.
- Never remove a whereling or change its id: people own them. Prices can change.
- `web/public/pets` holds one character per wing: 18 by 18 pixels, each with `-waiting` and `-lost` versions. `tools/pets.py` draws the seven of the world wings.
- The repo and local folder may still be called `geopets`, the first working name. The browser storage key `geopets-solo` keeps it on purpose.

## Releasing
The version shown in the footer and on the About page comes from `package.json`.

**"Release" means:** merge a new version number to `main`. Set it with `npm version 0.2.0 --no-git-tag-version`, which changes `package.json` and the lock file. `.github/workflows/release.yml` then checks, builds, migrates the database, deploys, tests the live site, and makes the tag and GitHub release. The owner can also publish a GitHub release by hand, which deploys its tag. No other merge deploys, so never change the version in ordinary work. Release only when the owner asks.

It needs the repository secret `CLOUDFLARE_API_TOKEN`. To undo a bad release, run `npx wrangler rollback`. This does not undo migrations, so each migration must also work with the version before it.

Site: https://wherel.ing. Cloudflare Worker `whereling`, D1 database `whereling`. Other Workers and databases on the account belong to other projects: leave them alone.

In a Claude cloud session, Cloudflare's asset upload fails, because the session replaces the upload's own pass with the saved token. Use the release workflow. `tools/pack.ts` is the fallback.
