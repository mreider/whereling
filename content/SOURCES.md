# Sources

Whereling may earn money one day, so nothing here may forbid commercial use.
Checked 28 December 2026.

| Source | Used for | License | How it was confirmed |
|---|---|---|---|
| [GRIIS Country Compendium 1.0](https://zenodo.org/records/6348164) | Invaders | CC BY 4.0 | License field on the Zenodo record |
| [Kew World Checklist of Vascular Plants](https://sftp.kew.org/pub/data-repositories/WCVP/) | Plants | CC BY, version unclear | GBIF says 4.0, another listing says 3.0. Read the README in the download before launch |
| [Paleobiology Database](https://paleobiodb.org) | Fossils, amber | CC BY 4.0 | GBIF's listing of the dataset. Confirm on their own site before launch |
| [GBIF](https://www.gbif.org) | Record counts, and sightings by country for birds, reptiles and frogs | Varies | Queries are limited to CC0 and CC BY 4.0. A sighting alone never sets a level: a person lists each country, and the rest become disputed |
| [Mammal Diversity Database](https://zenodo.org/records/21654811) | Mammals, by country | CC BY 4.0 | License field on the Zenodo record |
| [USGS Mineral Commodity Summaries](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026.pdf) | Mined minerals | Public domain | Work of the US government |
| [iNaturalist](https://www.inaturalist.org) photos, through GBIF | Pictures | Per file | CC0 or CC BY only. The photographer is credited in each record |
| [Smithsonian Open Access](https://www.si.edu/openaccess) | Pictures | CC0 | Only items marked CC0 |
| Museum photos through GBIF, and figures on [Zenodo](https://zenodo.org) | Pictures | Per file | CC0 or CC BY only, from the license on the file itself |
| Wikipedia | Ranges, facts | CC BY-SA 4.0 | Facts only, rewritten. No text copied |
| Wikimedia Commons | Pictures | Per file | Public domain, CC0 or CC BY only. Credit is in each record |
| [Natural Earth](https://www.naturalearthdata.com) | The map (through world-atlas), and the river, sea and globe pictures | Public domain | |
| [Our World in Data energy data](https://github.com/owid/energy-data) | Power | CC BY 4.0 | License section of the repository. Figures are for 2023 |
| [Open Images](https://storage.googleapis.com/openimages/web/index.html) photos, from Flickr | Pictures of the world wings | CC BY 2.0 | The license in the dataset's own list. Each record credits the photographer and links to the photo |
| Our own drawings | Pictures | Original | Made by `tools/research/draw.py`, `draw_world.py` and `draw_words.py` where no free photo was good enough |

**Not used:** IUCN Red List and Mindat. Both restrict commercial use. Link to them, but never copy their data.

**Weak spot:** many countries rest on one source. `npm run validate` counts them for each record.

**How the 590 newer records were made:** `tools/research/records` holds one short text per question. Every claim
carries the words that prove it, and `tools/research/build.py` refuses to build a record if those words are not in
the downloaded source. `content/pictures.json` holds the picture credits. Change those files, not the built JSON.

**How the 560 questions of the world wings were made:** the first 360 by program, from tables, so a list is as good as its table. In food, culture and language most lists were picked by hand from Wikipedia pages: each country is named on its page, and is marked disputed where the page was unclear.
The scripts and notes are in `tools/research/world`. Rankings change each year: rebuild them about once a year. The flags
in the drawings are made up, never those of a country.

## What the data gets wrong
Seen while making the first ten records:

- Resin called "amber" from Tanzania, Madagascar, Colombia and others is copal, thousands of years old, not millions.
- A museum record places a woolly mammoth in Australia.
- GRIIS lists cane toads in Belgium, Germany and Canada, where we found no sign of a wild population.
- GBIF has lions in Germany and puffins in Tanzania.
- Kew combines Sudan with South Sudan, and the Gulf of Guinea islands with each other.

## Record rules
1. Two independent sources per country where possible.
2. An observation alone is not proof.
3. If sources disagree, or we cannot tell, the country is `disputed` and earns the player 5 points.
4. Check the neighbors of the range. That is where players guess.
5. Every fact comes from a source that was opened and read.
6. `review` stays `draft` until a person has checked the record.

## Surprise levels
1 Familiar: the countries most people think of first.
2 Lesser known: a safe guess for someone who knows the subject.
3 Surprising: true, but few would say it.
4 Astonishing: far from the known range, or true only through a detail.

These are first estimates. Real guesses should replace them once there are enough.
