# Design and roadmap

## Why it works this way
- **Points measure surprise, not rarity.** France is an ordinary country, but a surprising place for puffins. The aim is for people to say "really, there?"
- **Keep going or bank.** Risking the pot makes every extra country a real decision. `npm run simulate` plays the rules at different skill levels: run it before changing points.
- **Naming, not picking.** Players type a country and the map lights up. A list or a clickable map would give answers away.
- **Wrong answers teach.** After a round the map shows every country that counts, with one fact. The "i" panel explains why a wrong guess was wrong and lists the sources.
- **For curious adults, safe for kids.** No accounts, email, ads or free text. A random cookie remembers the player.
- **Accepted weakness.** Clearing cookies allows another try, and answers can be looked up. So there will be no global leaderboard, only personal bests, percentiles and private groups.

## How it should feel
An arcade cabinet at night: dark blue, bright pixel characters, glowing edges. Silkscreen for short labels, Press Start 2P for numbers and big buttons (Silkscreen's 4 looks like a 9), Atkinson Hyperlegible for everything people read. Nothing flashes.

| Moment | What happens |
|---|---|
| Waiting | The picture breathes slowly, faster with points, and trembles from 40 up |
| Right | It squashes, pops and sharpens. The country lights up and points fly to the pot |
| Astonishing | A bigger pop with a gold glow |
| Bank | It resolves to full detail, a lock appears, and the character lights up |
| Wrong | The picture breaks into falling blocks, the pot is struck through, and the character cracks |

## Now: pilot
Ten draft records, two per wing, so questions repeat every other day. Many countries rest on one source.

**Designed but not built:** sounds (a rising chime for Astonishing, a soft thud for wrong, off by default until tapped), the slide between rounds, sparks around good characters.

## Next
1. **Feedback on the pilot.** The owner plays it before more is built.
2. **Full game.** A collection of everything found, with ranges that fill in over time. Themed sets. Past days, playable but unscored. A short review question on something already collected. "Better than X% today". Private boards joined by code. A recovery code to move devices. Delete my data. A credits page. A "this looks wrong" form with fixed choices.
3. **Content to 150 records, about 30 days.** Batches of ten, each checked a second time against sources before `review` becomes `checked`. A specimen can return with a different question.
4. **Launch.** The list below.

## Before a real launch
- Confirm the Kew and Paleobiology Database licenses at the source (see `content/SOURCES.md`).
- Two independent sources per country where possible, and no `draft` records in the daily set.
- Trademark and app store check for the name Whereling.
- A privacy page.
- Remove `X-Robots-Tag` from `web/public/_headers`, and add a share image.
- Estimate traffic against Cloudflare's free limits.
