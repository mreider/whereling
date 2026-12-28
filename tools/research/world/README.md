# The 360 questions of the newer wings

`records/<wing>.txt` holds one short text per question: how its list is made, the levels, the words on screen and the
picture idea. Notes from the work, kept so the lists can be made again when the numbers change.

1. `parse.py` reads the Wikipedia tables named in `pages.txt` into `tables.json`.
2. `energy.csv` is `owid-energy-data.csv` from https://github.com/owid/energy-data (CC BY 4.0). Download it here.
3. `build.py <wing>` ranks the countries, sets the levels, and checks each fact against the page it came from. It
   lists every problem it finds. Make the folder `out` first.
4. `write.py` turns the result into `content/specimens`. Pictures and their text come from `content/pictures.json`.

Run them from this folder. The downloads are not in the repo. For a small fix, edit the file in `content/specimens`
and the text here, so the next build does not undo it.

**Levels** come from how large a country is in the public mind, where it sits in the list, and a few set by hand.
They are first guesses, like all others.
