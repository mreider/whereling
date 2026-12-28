# Design and roadmap

## Why it works this way
- **Points measure surprise, not rarity.** France is an ordinary country, but a surprising place for puffins. The aim is for people to say "really, there?"
- **Three picks, then submit.** The first version let players bank points or risk them. The second gave five tries, each scored at once. The owner asked for three picks that can be changed until they are submitted. The choice is now which three to send: safe countries or surprising ones. `npm run simulate` plays the rules at different skill levels: run it before changing points.
- **The points explain themselves.** Players could not tell what the colors meant, so the showcase opens each card with its level name and points, beside a key of all four. The key stays under the map.
- **Naming, not picking.** Players type a country and the map lights up. A list or a clickable map would give answers away.
- **Wrong answers teach.** After a round the map shows every country that counts, with one fact. "Read more", right after the fact, says why each of your answers was right or wrong, then lists every country and the sources.
- **For curious adults, safe for kids.** No accounts, email or ads. A cookie remembers the player's wallet, and a secret code opens it on another device. The only free text is a name of up to 16 letters and numbers. It starts as two random words, and rude ones are refused.
- **Accepted weakness.** Clearing cookies allows another try, and answers can be looked up. The owner wanted a high score list anyway, like an old arcade machine. It lasts one day and is for fun. A false score is gone the next day.

## How it should feel
A bright pixel world at night. Each wing has its own colors, in flat bands of sky, with a raised map made of blocks. A white speech bubble comes from the character whose round it is, and is the brightest thing on screen. Silkscreen for short labels, Press Start 2P for numbers and big buttons (Silkscreen's 4 looks like a 9), Atkinson Hyperlegible for everything people read. Nothing flashes.

| Moment | What happens |
|---|---|
| Waiting | The character bobs above its question |
| Picking | The country turns white on the map, and the picture sharpens a little |
| Submitted | Cards open from least to most. Each one's points fly into the character, who grows |
| Surprising or Astonishing | The card glows, more pixels fly, and it stays a little longer |
| Wrong | A red cross and a 0, and the character shakes its head |
| All counted | The points fly up from the character into the day's total. A tap skips to here |
| The day is done | An arcade machine nobody is playing. The player's five throw their points into the wallet, then into the new row. The scores and the five answers take turns, dimmed and behind the lines of an old screen. A touch or a key takes over |
| Map | The picture is sharp, the character tells a fact, and the other countries light up from west to east |

## Now: pilot
600 draft records, 120 per wing. A question returns about every four months, in a different set each time. Many countries rest on one source.

**Designed but not built:** sounds (a rising chime for Astonishing, a soft thud for wrong, off by default until tapped), a slide between rounds.

## Next
1. **Feedback on the pilot.** The owner plays it before more is built.
2. **Full game.** Wallets, wherebucks and wherelings to buy, wear and send are in. Still to come: a collection of everything found, with ranges that fill in over time. Themed sets. Past days, playable but unscored. A short review question on something already collected. Private boards joined by code. A recovery code to move devices. Delete my data. A credits page. A "this looks wrong" form with fixed choices.
3. **A year of days.** The owner wants a new game every day for a year. Five new questions a day would take 1,825 records. If a question may return after about four months, 600 are enough. We have 600. `pickDay` reshuffles each wing on its own, so the sets keep changing and a question never comes back too soon.
4. **Two more sets of 150.** 30 more per wing each time, made the same way, for six months without a repeat. The 600 we have still need a person to read them before `review` becomes `checked`. A thing can return with a different question.
5. **Launch.** The list below.

## Before a real launch
- Confirm the Kew and Paleobiology Database licenses at the source (see `content/SOURCES.md`).
- Two independent sources per country where possible, and no `draft` records in the daily set.
- Trademark and app store check for the name Whereling.
- A privacy page.
- Remove `X-Robots-Tag` from `web/public/_headers`, and add a share image.
- The limit of 120 requests a minute per address could stop a class of 30 sharing one connection. Decide on a fairer one.
- Estimate traffic against Cloudflare's free limits.
