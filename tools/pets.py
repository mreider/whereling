#!/usr/bin/env python3
"""Draws the characters of the newer wings: each one 16 by 16 with an outline around it, bright, waiting and lost.

  python3 tools/pets.py [look.png]     needs Pillow. look.png is a big picture to check, with all of them
"""
import sys
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "web/public/pets"
DARK = (14, 18, 40, 255)
PETS = {
    # A mountain with a cap of snow
    "extremes": ({"w": "#ffffff", "i": "#cfe6ff", "a": "#a78bfa", "b": "#7c5ce0", "c": "#5a3fb8", "#": "#0e1228", "p": "#ff9ec7"}, """
.......ww.......
......wwww......
......wwwi......
.....wwwwii.....
.....wwwwiii....
....wwawwibi....
....waaawbbb....
...aaaaaaabbb...
...aaaaaaabbbc..
..aaw#aaaw#bbc..
..aa##aaa##bbcc.
.aaaaaaaaaabbcc.
.aaapa##aapbbbcc
aaaaaaaaaabbbbcc
aaaaaaaaabbbbccc
..cc........cc..
"""),
    # A wooden crate
    "made": ({"a": "#ffb37a", "b": "#e8743b", "c": "#b84a26", "n": "#fff0c9", "#": "#0e1228", "w": "#ffffff"}, """
................
.bbbbbbbbbbbbbb.
.banaaaaaaaanab.
.baaaaaaaaaaaab.
.cccccccccccccc.
.bbaaaaaaaaaabb.
.bbaaaaaaaaaabb.
.bbaw#aaaaw#abb.
.bba##aaaa##abb.
.bbaaaaaaaaaabb.
.bbaaa####aaabb.
.bbaaaannaaaabb.
.cccccccccccccc.
.banaaaaaaaanab.
.bbbbbbbbbbbbbb.
...cc......cc...
"""),
    # A light bulb
    "power": ({"a": "#fff7b8", "b": "#ffe14a", "c": "#f5b41e", "g": "#c9d3ea", "h": "#8794b8", "#": "#0e1228", "w": "#ffffff", "o": "#ff8a3c"}, """
.....bbbbbb.....
...bbaabbbbbb...
..baaabbbbbbbc..
..baabbbbbbbbc..
.baabbbbbbbbbcc.
.babw#bbbbw#bcc.
.bbb##bbbb##bcc.
.bbbbbbbbbbbbcc.
.bbobbb##bbobcc.
..bbbbbbbbbbcc..
...bbbbbbbbcc...
....bbbbbbcc....
.....gggggh.....
.....hhhhhh.....
.....gggggh.....
......hhhh......
"""),
    # A house
    "people": ({"r": "#38d6b5", "s": "#1fa58c", "a": "#ff8fc0", "b": "#ef5f9f", "c": "#c23f80", "y": "#fff3b0", "#": "#0e1228", "w": "#ffffff", "k": "#c23f80", "d": "#7a2458"}, """
.......rr..kk...
......rrrr.kk...
.....rrrrrrkk...
....rrrrrrrsk...
...rrrrrrrrsss..
..rrrrrrrrrrsss.
.rrrrrrrrrrrssss
ssssssssssssssss
..aaaaaaaabbbb..
..aaw#aaaw#bbb..
..aa##aaa##bbb..
..aaaaaaaaabbb..
..aaaadddabbbb..
..aaaadydabbbb..
..aaaadddabbbb..
...cc......cc...
"""),
    # A bowl of noodles with steam
    "food": ({"v": "#dfe8ff", "n": "#ffe9a0", "m": "#f5c04a", "e": "#ffffff", "y": "#ff9a2e", "g": "#6ed46a", "a": "#ff8a7a", "b": "#ee5350", "c": "#b52f3c", "#": "#0e1228", "w": "#ffffff", "p": "#ffc2b0"}, """
....v.....v.....
.....v.....v....
....v.....v.....
................
...nnnneeegg....
..nmnmneyyegnn..
.mnmnmneyyenmnm.
aaaaaaaaaaabbbbb
.aaaaaaaaabbbbc.
.aaaw#aaaw#bbbc.
.aaa##aaa##bbbc.
..aapaaaaaapbc..
..aaaa###abbbc..
...aaaaaabbbc...
.....ccccccc....
....cc.....cc...
"""),
    # A carnival mask with feathers
    "culture": ({"r": "#ff5f8a", "s": "#c93a6c", "t": "#38d6c8", "u": "#1fa098", "o": "#ffa03a", "q": "#d97418", "a": "#fff0a0", "b": "#ffd23f", "c": "#dc9420", "#": "#0e1228", "w": "#ffffff", "p": "#ff7aa8"}, """
.......oo.......
..rr..oooq..tt..
.rrrs.oooq.tttu.
.rrrs.oooq.tttu.
..rrrsoooqtttu..
...rrsoooqttu...
...bbbbppbbbb...
..aabbbbbbbbbc..
.aabbbbbbbbbbcc.
.aaw##bbbw##bcc.
.ab###bbb###bcc.
.abbbbbbbbbbbcc.
..bbpbb##bbpcc..
...bbbbbbbbcc...
....cbbbbcc.....
......ccc.......
"""),
    # A speech bubble
    "language": ({"a": "#e8fff4", "b": "#a4f0cc", "c": "#4fc896", "d": "#2c9a72", "#": "#0e1228", "w": "#ffffff", "p": "#ff9ec7"}, """
................
...aaaaaaabbb...
..aaaaaaaaabbb..
.aaaaaaaaaabbbc.
.aaaaaaaaaabbbc.
.aaaw#aaaw#bbbc.
.aaa##aaa##bbbc.
.aaaaaaaaabbbbc.
.aapaa###aabpbc.
.aaaaaaaaabbbbc.
..aaaaaaabbbbc..
...bbbbbbbbbc...
....bbcc..cc....
...bbcc.........
..bcc...........
................
"""),
}
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def draw(colors, art):
    rows = art.strip("\n").split("\n")
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), [len(r) for r in rows]
    body = {(x + 1, y + 1): rgb(colors[c]) for y, r in enumerate(rows) for x, c in enumerate(r) if c != "."}
    edge = {(x + dx, y + dy) for x, y in body for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0))} - set(body)
    make = lambda: Image.new("RGBA", (18, 18))
    bright, waiting, lost = make(), make(), make()
    for p in edge:
        bright.putpixel(p, DARK)
        waiting.putpixel(p, (104, 126, 190, 255))
        lost.putpixel(p, (30, 36, 68, 220))
    for p, c in body.items():
        bright.putpixel(p, (*c, 255))
        waiting.putpixel(p, (20, 28, 58, 255))
        x, y = p
        light = (c[0] * 3 + c[1] * 6 + c[2]) / 10
        crack = 9 + (0, 1, 1, 0, -1, -1, 0, 1)[y % 8]  # it comes apart down the middle
        if x in (crack, crack + 1):
            lost.putpixel(p, (30, 36, 68, 220))
        elif light < 30:
            lost.putpixel(p, (30, 36, 68, 220))
        else:
            v = 144 + (light - 60) / 195 * 72
            lost.putpixel(p, (int(v), int(v + 14), int(v + 40), 225 if (x + y) % 2 else 170))
    return bright, waiting, lost


for name, spec in PETS.items():
    for im, kind in zip(draw(*spec), ("", "-waiting", "-lost")):
        im.save(OUT / f"{name}{kind}.png", optimize=True)
if len(sys.argv) > 1:
    names = ["animals", "plants", "earth", "gone", "invaders", *PETS]
    sheet = Image.new("RGB", (len(names) * 160, 480 + 40), (36, 16, 70))
    for i, n in enumerate(names):
        for j, k in enumerate(("", "-waiting", "-lost")):
            im = Image.open(OUT / f"{n}{k}.png").convert("RGBA")
            sheet.paste(im.resize((144, 144), 0), (i * 160 + 8, j * 160 + 8), im.resize((144, 144), 0))
        im = Image.open(OUT / f"{n}.png").convert("RGBA").resize((36, 36), 0)
        sheet.paste(im, (i * 160 + 60, 480), im)
    sheet.save(sys.argv[1])
