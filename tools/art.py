#!/usr/bin/env python3
"""Turns the real plates in content/plates into the game's art, in web/public/art.

  python3 tools/art.py [name ...]      needs Pillow and numpy

Each plate gives one sharp picture and three pixel versions (40, 60 and 96 blocks
wide) that the game steps through as the player finds countries. content/art.json says how to
crop each plate, which backdrop to use, and how to lift the subject off its paper:
  cut  "paper" (default) removes white paper from the edges inward
       "color" removes a plain gray photo background
       "none"  keeps the whole picture
       "all"   removes every bit of white, for plants with gaps between leaves
       "ink"   keeps what is densely drawn, for line engravings
  paper how light paper is, 0 to 255 (default 226)
  bleed "right", "left" or "center" fills the height and lets the subject run off that side, or both
  vivid color strength of the pixel versions (default 1.2)
  plate another plate to use, when two pictures share one
  tint recolors a black and white engraving: shadow, middle, light
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web/public/art"
FULL, SIZES = 640, (40, 60, 96)
# Backdrops run from the top color to the bottom one in flat bands.
SKIES = {
    "sea": ("#06304f", "#19b3c4"), "dusk": ("#2b1350", "#e8576b"), "night": ("#0a0f35", "#3b3f9e"),
    "moss": ("#06352f", "#3fae6a"), "cave": ("#1b1036", "#6b3fa8"), "ice": ("#0b2a5c", "#6fc3ec"),
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def backdrop(name):
    top, bottom = map(rgb, SKIES[name])
    rows = np.floor(np.linspace(0, 7.999, FULL)) / 7
    return Image.fromarray(np.repeat((top + (bottom - top) * rows[:, None])[:, None], FULL, 1).astype("uint8"))


def mask(im, how, paper):
    """White where the subject is."""
    a = np.asarray(im).astype(int)
    if how == "none":
        return Image.new("L", im.size, 255)
    if how == "ink":
        dark = np.asarray(im.convert("L").filter(ImageFilter.GaussianBlur(im.width / 200))).astype(float)
        m = Image.fromarray((np.clip((paper - dark) / 24, 0, 1) * 255).astype("uint8"))
        return Image.fromarray(np.minimum(np.asarray(m), np.asarray(biggest(m))))
    if how == "color":
        back = (a.max(2) - a.min(2)) < 38
    else:
        back = a.min(2) > paper
    m = Image.fromarray((back * 255).astype("uint8"))
    if how != "all":  # only background joined to the edge goes, so white feathers and petals stay
        m = Image.fromarray(np.pad(np.asarray(m.filter(ImageFilter.MinFilter(3))), 1, constant_values=255)).copy()
        ImageDraw.floodfill(m, (0, 0), 128)
        m = Image.fromarray(((np.asarray(m)[1:-1, 1:-1] == 128) * 255).astype("uint8"))
    keep = Image.fromarray(255 - np.asarray(m)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MedianFilter(5))
    return Image.fromarray(np.minimum(np.asarray(keep), np.asarray(biggest(keep)))).filter(ImageFilter.GaussianBlur(0.8))


def biggest(m):
    """The largest connected part, a little widened, so stray captions and specks go."""
    small = m.resize((max(1, m.width // 4), max(1, m.height // 4)), Image.BOX).point(lambda v: 255 * (v > 90)).copy()
    best, size = None, 0
    while True:
        ys, xs = np.nonzero(np.asarray(small) == 255)
        if not len(xs):
            break
        ImageDraw.floodfill(small, (int(xs[0]), int(ys[0])), 128)
        part = np.asarray(small) == 128
        if part.sum() > size:
            best, size = part, part.sum()
        small = small.point(lambda v: 0 if v == 128 else v).copy()
    return Image.fromarray((best * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5)).resize(m.size, Image.NEAREST)


def tinted(im, ramp):
    v = np.asarray(im.convert("L")).astype(float) / 255
    v = np.clip((v - np.percentile(v, 2)) / (np.percentile(v, 98) - np.percentile(v, 2)), 0, 1)
    a, b, c = map(rgb, ramp)
    out = np.where(v[..., None] < 0.5, a + (b - a) * v[..., None] * 2, b + (c - b) * (v[..., None] * 2 - 1))
    return Image.fromarray(out.astype("uint8"))


def make(name, spec):
    im = Image.open(ROOT / f"content/plates/{spec.get('plate', name)}.jpg").convert("RGB")
    w, h = im.size
    x0, y0, x1, y1 = spec["crop"]
    im = im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
    how = spec.get("cut", "paper")
    m = mask(im, how, spec.get("paper", 226))
    if "tint" in spec:
        im = tinted(im, spec["tint"])
    w, h = im.size
    if how == "none":  # fill the square
        k = FULL / min(w, h)
    else:  # fit inside it, standing near the bottom
        box = m.point(lambda v: 255 * (v > 128)).getbbox()
        im, m = im.crop(box), m.crop(box)
        w, h = im.size
        k = FULL * 0.9 / h if "bleed" in spec else min(FULL * 0.94 / w, FULL * 0.9 / h)
    size = (round(w * k), round(h * k))
    im, m = im.resize(size, Image.LANCZOS), m.resize(size, Image.LANCZOS)
    side = {"left": 0, "right": FULL - size[0]}.get(spec.get("bleed"), (FULL - size[0]) // 2)
    at = (side, (FULL - size[1]) // 2 if how == "none" else min(FULL - size[1], (FULL - size[1]) * 3 // 4))
    pic = backdrop(spec["sky"])
    pic.paste(im, at, m)
    whole = Image.new("L", pic.size)
    whole.paste(m, at)
    pic = ImageEnhance.Color(ImageEnhance.Contrast(pic).enhance(1.08)).enhance(1.3)
    pic.save(OUT / f"{name}.webp", quality=84, method=6)
    for n in SIZES:
        small = pic.resize((n, n), Image.BOX).filter(ImageFilter.UnsharpMask(0.8, 90, 0))
        small = ImageEnhance.Color(ImageEnhance.Contrast(small).enhance(1.15)).enhance(spec.get("vivid", 1.2))
        if how != "none":  # a dark outline, so the subject stands clear of the backdrop
            body = np.asarray(whole.resize((n, n), Image.BOX)) > 110
            near = np.zeros_like(body)
            near[1:] |= body[:-1]; near[:-1] |= body[1:]; near[:, 1:] |= body[:, :-1]; near[:, :-1] |= body[:, 1:]
            px = np.asarray(small).copy()
            px[near & ~body] = (14, 10, 32)
            small = Image.fromarray(px)
        small.quantize({40: 28, 60: 36, 96: 48}[n], dither=Image.Dither.NONE).save(OUT / f"{name}-{n}.png", optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    specs = json.loads((ROOT / "content/art.json").read_text())
    for name in sys.argv[1:] or specs:
        make(name, specs[name])
        print(name)
