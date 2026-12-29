"""Draws the collectable wherelings into one sheet, web/wherelings.png.

Each one is 16 by 16 pixels with an outline around it, the same size as the five in web/public/pets.
Most are drawn as the left half and mirrored. `over` then adds what is not the same on both sides.
The sheet has one column for each in the order of shared/wherelings.ts, eyes open above and shut below.

    python3 tools/wherelings.py            writes the sheet
    python3 tools/wherelings.py look.png   also writes a large picture of all of them, to check by eye
"""
import json, re, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUTLINE = (14, 18, 40, 255)
# One letter for each color. Capital letters are the darker side of the same color.
INK = {
    "k": "0e1228", "w": "ffffff", "W": "c3cbe6", "e": "0e1228",
    "o": "ff9640", "O": "d9692a", "r": "ff5c6c", "R": "c2324e", "p": "ff8fc0", "P": "d85a96",
    "y": "ffd23f", "Y": "d9982a", "l": "fff0b8", "L": "e6cf8a",
    "g": "4fd672", "G": "2a9c5a", "h": "b6f04a", "H": "7dba2c",
    "b": "4fb4ff", "B": "2c74d6", "c": "8ff0ff", "C": "4cc0dc",
    "v": "c07bff", "V": "8446d0", "n": "b5764a", "N": "85502f", "m": "e0ac78", "M": "b98254",
    "s": "a4b0ce", "S": "74809f", "d": "565f80", "D": "3a4160", "t": "ffd9b8", "x": "ff7a2e",
}

# name: (rows of the left half or the whole width, eyes as (row, column of the left one, column of the right one), extra pixels)
# An eye is two pixels wide and two high: white, with a dark one inside. "." is nothing.
ART = {}


def add(key, rows, eyes=None, over=None):
    rows = [r for r in rows.split()]
    assert len(rows) == 16, (key, len(rows))
    full = [r + r[::-1] if len(r) == 8 else r for r in rows]
    assert all(len(r) == 16 for r in full), (key, [len(r) for r in full])
    ART[key] = (full, eyes, over or [])


exec((Path(__file__).parent / "wherelings_art.py").read_text())


def rgba(c):
    h = INK[c]
    return (int(h[:2], 16), int(h[2:4], 16), int(h[4:], 16), 255)


def draw(key, shut=False):
    rows, eyes, over = ART[key]
    g = [list(r) for r in rows]
    for x, y, text in over:
        for i, c in enumerate(text):
            if c != "_":
                assert x + i < 16, (key, x, y, text)
                g[y][x + i] = c
    if eyes:
        y, a, b = eyes
        for x in (a, b):
            if x is None:
                continue
            g[y][x], g[y][x + 1], g[y + 1][x], g[y + 1][x + 1] = ("..kk" if shut else "wkkk")
            if shut:
                # The lid takes the color beside the eye.
                near = next((g[y][i] for i in (x - 1, x + 2) if 0 <= i < 16 and g[y][i] not in ".kw"), "k")
                g[y][x] = g[y][x + 1] = near
    im = Image.new("RGBA", (18, 18))
    px = im.load()
    for y in range(16):
        for x in range(16):
            if g[y][x] != ".":
                px[x + 1, y + 1] = rgba(g[y][x])
    solid = {(x, y) for x in range(18) for y in range(18) if px[x, y][3]}
    for x, y in [(x, y) for x in range(18) for y in range(18) if (x, y) not in solid]:
        if any((x + i, y + j) in solid for i, j in ((0, 1), (1, 0), (0, -1), (-1, 0))):
            px[x, y] = OUTLINE
    return im


def main():
    order = re.findall(r'(?:^  |= )\["([a-z-]+)", "', (ROOT / "shared/wherelings.ts").read_text(), re.M)
    assert set(order) == set(ART) and len(order) == len(set(order)), set(order) ^ set(ART)
    sheet = Image.new("RGBA", (18 * len(order), 36))
    for i, key in enumerate(order):
        sheet.paste(draw(key), (18 * i, 0))
        sheet.paste(draw(key, True), (18 * i, 18))
    sheet.save(ROOT / "web/wherelings.png", optimize=True)
    print(len(order), "drawn")
    if len(sys.argv) > 1:
        look = Image.new("RGB", (10 * 120, -(-len(order) // 10) * 120), "#1a2350")
        for i, key in enumerate(order):
            big = draw(key).resize((108, 108), 0)
            look.paste(big, (i % 10 * 120 + 6, i // 10 * 120 + 6), big)
        look.save(sys.argv[1])


if __name__ == "__main__":
    main()
