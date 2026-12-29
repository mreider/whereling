#!/usr/bin/env python3
"""Draws the plates that are our own work: river and sea maps, a globe, and simple scenes.

  WHERELING_DATA=<folder with Natural Earth geojson files> python3 tools/research/draw.py [name ...]

The maps use Natural Earth, which is public domain: ne_50m_land, ne_10m_lakes and
ne_10m_rivers_lake_centerlines. They show no borders, so they do not give answers away.
"""
import json, math, os, random, sys
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT, DATA, S = Path(__file__).resolve().parents[2] / "content/plates", Path(os.environ.get("WHERELING_DATA", ".")), 1000
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def noise(seed, cells, octaves=4, wide=S, high=S):
    r, out, amp = np.random.default_rng(seed), np.zeros((high, wide)), 1.0
    for o in range(octaves):
        n = cells * 2 ** o
        out += amp * np.asarray(Image.fromarray(r.random((n, n)).astype("float32")).resize((wide, high), 3))
        amp /= 2
    return (out - out.min()) / (out.max() - out.min())


def blend(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def sky(top, bottom):
    return blend(rgb(top), rgb(bottom), np.repeat(np.linspace(0, 1, S)[:, None], S, 1))


def picture(a):
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"))


X, Y = np.meshgrid(np.arange(S), np.arange(S))


# ---- maps ----
@lru_cache(None)
def shapes(name):
    return json.loads((DATA / f"{name}.geojson").read_text())["features"]


def rings(f):
    g = f["geometry"]
    return g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]


RIVERS = {
    "danube": (7, 41.2, 30.5, ("Danube",)), "nile": (13, -4.5, 50, ("Nile", "Victoria Nile", "Albert Nile", "Bahr el Jebel", "El Bahr el Abyad", "El Bahr el Azraq", "Abay")),
    "mekong": (88, 8, 114, ("Mekong",)), "rhine": (2.6, 46, 11.6, ("Rhein", "Rhine", "Rhin", "Waal", "Nederrijn")),
    "niger-river": (-13, 1.5, 12, ("Niger",)), "zambezi": (19, -22.5, 38, ("Zambezi",)),
    "congo-basin": (8, -13.5, 33, ("Congo", "Lualaba", "Ubangi", "Oubangui", "Uele", "Kasai", "Sangha", "Lomami", "Kwango", "Chambeshi", "Luapula")),
    "tigris-euphrates": (36, 28.6, 50, ("Tigris", "Euphrates", "Al Furat", "Firat", "Dicle", "Karasu", "Murat", "Shatt al Arab")),
    "jordan-river": (33.9, 30.75, 37.3, ("Jordan",)),
}


def chart(west, south, east, names=(), glow=None, within=None):
    """A square map with no borders. `names` are drawn as the river, `glow` is a sea to light up,
    and `within` is a rough outline that stops the glow where the sea meets the ocean."""
    k = math.cos(math.radians(south + (east - west) / 2 * 0.8))
    north = south + (east - west) * k
    at = lambda p: ((p[0] - west) / (east - west) * S, (north - p[1]) / (north - south) * S)
    land, water, ponds = (Image.new("L", (S, S)) for _ in range(3))
    d = ImageDraw.Draw(land)
    for f in shapes("ne_50m_land"):
        for poly in rings(f):
            for i, ring in enumerate(poly):
                d.polygon([at(p) for p in ring], fill=0 if i else 255)
    for f in shapes("ne_10m_lakes"):
        if (f["properties"].get("scalerank") or 0) <= (3 if east - west > 6 else 9):
            for poly in rings(f):
                d.polygon([at(p) for p in poly[0]], fill=0)
                ImageDraw.Draw(ponds).polygon([at(p) for p in poly[0]], fill=255)
    d = ImageDraw.Draw(water)
    for f in shapes("ne_10m_rivers_lake_centerlines"):
        p = f["properties"]
        if f["geometry"] and {p.get("name"), p.get("name_en")} & set(names):
            g = f["geometry"]
            for line in g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]:
                pts = [at(q) for q in line]
                d.line(pts, fill=255, width=30, joint="curve")
                for x, y in pts[:: max(1, len(pts) // 200)]:
                    d.ellipse((x - 14, y - 14, x + 14, y + 14), fill=255)
    m = np.asarray(land) / 255
    n = noise(7, 6)
    ground = blend(rgb("#7fa653"), rgb("#d9c27a"), n)
    sea = blend(rgb("#17517e"), rgb("#1f6a9a"), noise(3, 4))
    if glow:  # light up one enclosed sea, found by filling outward from a point in it
        lit = Image.fromarray((m < 0.5).astype("uint8") * 255).copy()
        if within:
            ImageDraw.Draw(lit).polygon([at(q) for q in within], outline=60, width=2)
        ImageDraw.floodfill(lit, tuple(round(v) for v in at(glow)), 128)
        inside = np.asarray(lit) == 128
        sea = np.where(inside[..., None], blend(rgb("#29a9dc"), rgb("#63d0ee"), noise(9, 5)), sea)
    shore = np.asarray(land.filter(ImageFilter.GaussianBlur(14))) / 255
    a = np.where(m[..., None] > 0.5, ground, blend(sea, rgb("#a8e0ec"), (shore - 0.12) * 1.1))
    edge = np.asarray(water.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(2))) / 255
    a = blend(a, rgb("#0d3a5c"), edge * m)
    a = blend(a, rgb("#3fd0ff"), np.asarray(water.filter(ImageFilter.GaussianBlur(1))) / 255)
    if names and east - west <= 6:  # on a close map, the lakes sit on top of the river
        lakes = np.asarray(ponds.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2))) / 255
        a = blend(a, rgb("#17517e"), lakes)
    return picture(a)


def globe(lon0, lat0, lats=(), lon=None, ice=False):
    """The Earth with lines drawn on it: `lats` are parallels, `lon` a meridian."""
    lon0, lat0, R = math.radians(lon0), math.radians(lat0), 430
    wide = Image.new("L", (3600, 1800))
    d = ImageDraw.Draw(wide)
    for f in shapes("ne_50m_land"):
        for poly in rings(f):
            for i, ring in enumerate(poly):
                d.polygon([((x + 180) * 10, (90 - y) * 10) for x, y in ring], fill=0 if i else 255)
    w = np.asarray(wide) > 127
    x, y = (X - 500) / R, (500 - Y) / R
    on = x * x + y * y < 1
    z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
    lat = np.arcsin(np.clip(y * math.cos(lat0) + z * math.sin(lat0), -1, 1))
    east = lon0 + np.arctan2(x, z * math.cos(lat0) - y * math.sin(lat0))
    g = w[np.clip(((90 - np.degrees(lat)) * 10).astype(int), 0, 1799), ((np.degrees(east) + 180) * 10).astype(int) % 3600]
    a = np.where(g[..., None], blend(rgb("#5f9e4a"), rgb("#c9b56a"), noise(4, 6)), rgb("#2a86c4"))
    if ice:  # the frozen sea, and snow on the land around it
        cold = np.degrees(lat) + (noise(8, 9) - 0.5) * 9
        a = blend(a, rgb("#f2f8fc"), np.where(g, (cold - 70) / 6, (cold - 78) / 2))
    a = a * (0.45 + 0.65 * np.clip(0.75 * z - 0.35 * x + 0.35 * y + 0.2, 0, 1))[..., None]
    for q in lats:
        a = np.where((np.abs(np.degrees(lat) - q) < 1.9)[..., None], rgb("#ff4b3e"), a)
    if lon is not None:
        off = (np.degrees(east) - lon + 180) % 360 - 180
        a = np.where((np.abs(off) * np.cos(lat) < 1.9)[..., None], rgb("#ff4b3e"), a)
    r = np.random.default_rng(2)
    space = np.where((r.random((S // 10, S // 10)) > 0.985).repeat(10, 0).repeat(10, 1)[..., None], 235.0, rgb("#120c30"))
    return picture(np.where(on[..., None], a, space))


# ---- places ----
def sahara():
    a = sky("#3f8fd0", "#f6dcae")
    for i, (base, high, c, s) in enumerate(((430, 60, "#d99a55", "#a8683a"), (560, 120, "#e8ad5f", "#b06a35"), (760, 150, "#f4c06f", "#b8703a"))):
        r = np.random.default_rng(i + 3)
        top = base - high * np.abs(np.sin(X[0] / (230 + 70 * i) + r.random() * 6)) ** 1.4 - 12 * np.sin(X[0] / 90)
        slope = np.gradient(top)
        lee = np.clip(slope * 3 + 0.35 + np.sin((Y + X * 0.3) / 16) * 0.05, 0, 1)
        a = np.where((Y > top)[..., None], blend(rgb(c), rgb(s), lee * np.clip(1.25 - (Y - top) / 420, 0, 1)), a)
    return picture(a)


def kalahari():
    a = sky("#4a9ad8", "#dfeaf0")
    r = random.Random(5)
    for base, c, s in ((470, "#c9793f", "#a9572c"), (590, "#d4733a", "#a8481f"), (760, "#dd7c3c", "#b04a1e")):
        top = base - 35 * np.sin(X[0] / 210 + base)
        a = np.where((Y > top)[..., None], blend(rgb(c), rgb(s), (Y - top) / 260 + 0.12 * np.sin((Y * 1.6 + X * 0.2) / 14)), a)
    im = picture(a)
    d = ImageDraw.Draw(im)

    def tree(x, y, k):
        d.line((x, y, x - 8 * k, y - 95 * k), fill="#4a3120", width=round(17 * k))
        for dx in (-70, -25, 30, 75):
            d.line((x - 6 * k, y - 80 * k, x + dx * k, y - 150 * k), fill="#4a3120", width=round(9 * k))
        for _ in range(46):
            u, v = r.uniform(-125, 125), r.uniform(-28, 26)
            e = r.uniform(20, 36) * k * (1 - abs(u) / 230)
            cx, cy = x + u * k, y - 168 * k + v * k + abs(u) * 0.16 * k
            d.ellipse((cx - e * 1.3, cy - e * 0.7, cx + e * 1.3, cy + e * 0.7), fill=r.choice(("#4f6b2c", "#5f7d34", "#6f8c3e", "#43602a")))

    tree(230, 505, 0.6), tree(860, 540, 0.75), tree(610, 720, 1.75)
    for _ in range(120):
        x, y = r.uniform(0, S), r.uniform(590, 990)
        k = (y - 420) / 380
        for _ in range(9):
            d.line((x, y, x + r.uniform(-26, 26) * k, y - r.uniform(22, 62) * k), fill=r.choice(("#e6c86f", "#d8b559", "#f0d98d", "#b99644")), width=max(3, round(5 * k)))
    return im


def peaks(rows, sky_colors, stone=("#3a4660", "#6d7488"), snow=0.9, seed=4, spread=0.86):
    """Rows of mountains from the back to the front: peak x and y, half width, light and dark snow."""
    a = sky(*sky_colors)
    r, crag, rock = np.random.default_rng(seed), noise(20 + seed, 10), noise(25 + seed, 12, 5)
    for x, y, w, light, dark in rows:
        bumps = np.interp(X[0], np.arange(-20, 1050, 38), r.uniform(-26, 26, 29))
        away = np.abs(X[0] - x) / w
        top = y + 900 * away ** spread * (1 - y / 1400) + bumps * np.clip(away * 6, 0, 1)
        side = X - x + (crag - 0.5) * 190 * np.clip((Y - y) / 160, 0, 1) - (Y - y) * 0.1 > 0
        bare = rock + (Y - y) / 1700 > snow
        c = np.where(bare[..., None], np.where(side[..., None], rgb(stone[0]), rgb(stone[1])), np.where(side[..., None], rgb(dark), rgb(light)))
        a = np.where((Y > top)[..., None], c, a)
    return a


def caucasus():
    a = peaks(((60, 430, 380, "#dcebf5", "#8fb2d2"), (950, 400, 400, "#dcebf5", "#8fb2d2"), (250, 420, 260, "#eef5fa", "#7d9fc6"), (395, 170, 330, "#ffffff", "#6688b8"),
               (610, 130, 350, "#ffffff", "#5f82b4"), (800, 430, 300, "#f4f9fc", "#5f82b4")), ("#2f86cf", "#d4ecf6"), ("#4a4f5e", "#7f8390"), 0.8, 7)
    for i, (base, high, c, e) in enumerate(((720, 70, "#4f8f45", "#2f6a3c"), (820, 60, "#74b04c", "#468a3e"), (930, 40, "#9ccb58", "#6aa544"))):
        top = base + high * np.sin(X[0] / (150 + 40 * i) + 2.2 * i) - 34 * noise(5 + i, 12, 3, S, 12)[5]
        a = np.where((Y > top)[..., None], blend(rgb(c), rgb(e), noise(6 + i, 16) * 0.7 + (Y - top) / 500), a)
    im = picture(a)
    d, r = ImageDraw.Draw(im), random.Random(6)
    for _ in range(60):  # summer flowers
        x, y = r.uniform(0, S), r.uniform(930, 995)
        d.ellipse((x - 7, y - 7, x + 7, y + 7), fill=r.choice(("#ffffff", "#ffd84a", "#e86a9a")))
    for x, y in ((700, 800), (742, 812), (300, 838)):  # old stone towers
        d.rectangle((x, y - 95, x + 30, y), fill="#b9a68a"), d.rectangle((x + 19, y - 95, x + 30, y), fill="#7f6f58"), d.polygon(((x - 5, y - 95), (x + 15, y - 122), (x + 35, y - 95)), fill="#5a4c3c")
    return im


def tianshan():
    im = picture(peaks(((130, 400, 420, "#d5e6f3", "#8aaccd"), (870, 420, 420, "#d5e6f3", "#8aaccd"), (560, 120, 520, "#ffffff", "#6a8fc0"), (270, 370, 340, "#f2f8fc", "#6488b6"), (820, 360, 360, "#f2f8fc", "#6488b6")),
                       ("#2a78c4", "#c9e6f5"), ("#4d5a78", "#7a8399"), 0.95, 11))
    d, r = ImageDraw.Draw(im), random.Random(9)
    for row, (base, k, c, e) in enumerate(((650, 0.55, "#3f7a5c", "#2c5f49"), (770, 0.85, "#2c6a48", "#1c4a35"), (930, 1.25, "#1f5638", "#123524"))):
        hill = [(x, base + 26 * math.sin(x / 120 + row * 2)) for x in range(0, S + 20, 20)]
        for x in range(-10, S + 20, round(44 * k)):  # tall, thin spruces
            u, y, h = x + r.uniform(-9, 9), base + 26 * math.sin(x / 120 + row * 2) + 20, r.uniform(150, 230) * k
            for j in range(5):
                t, w = y - h + j * h / 5.6, (9 + j * 6.5) * k * 1.25
                d.polygon(((u, t), (u - w, t + h * 0.32), (u + w, t + h * 0.32)), fill=c), d.polygon(((u, t), (u + w * 0.1, t + h * 0.32), (u + w, t + h * 0.32)), fill=e)
        d.polygon(hill + [(S, S), (0, S)], fill=("#6fa05a", "#4f8a4a", "#2f6a3a")[row])
    return im


def hindukush():
    a = peaks(((70, 330, 420, "#f0e6dc", "#a99aa0"), (930, 300, 430, "#f0e6dc", "#a99aa0"), (330, 210, 420, "#ffffff", "#9a93a8"), (690, 160, 440, "#ffffff", "#8f8aa4"), (130, 520, 360, "#fff8f0", "#8a7f90"), (880, 540, 380, "#fff8f0", "#8a7f90"), (500, 500, 330, "#fff8f0", "#857a8c")),
              ("#3a8bd0", "#f0e2cc"), ("#7a5236", "#c08a58"), 0.42, 15)
    floor = 860 - 26 * np.sin(X[0] / 140) - 24 * noise(3, 12, 3, S, 12)[5]
    a = np.where((Y > floor)[..., None], blend(rgb("#c99f68"), rgb("#8f6a42"), noise(6, 20)), a)
    river = np.abs(X - (560 + 190 * np.sin((Y - 860) / 46))) < 12 + (Y - 860) * 0.35
    return picture(np.where(((Y > floor + 8) & river)[..., None], rgb("#3fa9b8"), a))


def arabia():
    a = sky("#ff9f5a", "#ffe2b0")
    a = np.where((np.hypot(X - 720, Y - 230) < 74)[..., None], rgb("#fff6d8"), a)
    for i, (base, high, c, s) in enumerate(((410, 70, "#e58a4a", "#b85a30"), (520, 110, "#e0703a", "#a03f22"), (690, 190, "#e8783a", "#96341c"))):
        ridge = 500 + 260 * math.sin(i * 2.4 + 0.6)
        top = base - high * np.exp(-((X[0] - ridge) / 330) ** 2) - high * 0.4 * np.sin(X[0] / 210 + i * 1.7)
        crest = ridge + (Y - base) * (0.55 - 0.5 * i) + 70 * np.sin(Y / 95 + i)  # a sharp edge winds down each dune
        ripple = 0.13 * np.sin((Y * 1.3 + X * 0.35 + 20 * np.sin(X / 60)) / 11)
        dune = np.where((X > crest)[..., None], blend(rgb(s), rgb(c), (Y - top) / 900 + ripple * 0.4), blend(rgb(c), rgb("#ffb066"), 0.5 - (Y - top) / 700 + ripple))
        a = np.where((Y > top)[..., None], dune, a)
    return picture(a)


def rift():
    a = sky("#4fa4de", "#eaf4f2")
    n = noise(8, 10, 5)
    far = 360 + 24 * np.sin(X[0] / 160)
    a = np.where((Y > far)[..., None], blend(rgb("#8fa7b8"), rgb("#6f8ba0"), n), a)
    cone = 400 - 210 * np.clip(1 - np.abs(X[0] - 560) / 190, 0, 1) ** 1.2  # a volcano on the valley floor
    a = np.where((Y > np.maximum(cone, 232))[..., None], np.where((X > 560)[..., None], rgb("#5b6f86"), rgb("#7f94a6")), a)
    a = np.where((Y > 430)[..., None], blend(rgb("#c8b663"), rgb("#8fa04a"), n + (Y - 430) / 900), a)
    lake = ((X - 545) / 215) ** 2 + ((Y - 585) / 62) ** 2 + (n - 0.5) * 0.3 < 1
    a = np.where(lake[..., None], blend(rgb("#58b7dc"), rgb("#2f86b8"), (Y - 530) / 130), a)
    for left in (True, False):  # two walls that drop in steps
        u = X if left else S - X
        for j, (edge, lip, c, e) in enumerate(((330, 330, "#9a8456", "#6f7a40"), (245, 285, "#a5673c", "#7f8f45"), (150, 235, "#8f4f2e", "#5f8a40"))):
            wall = edge + (Y - lip) * (0.16 + 0.12 * j) + 26 * np.sin(Y / 60 + j) + (n - 0.5) * 70
            band = blend(rgb(c), rgb("#4a2a1c"), 0.35 + 0.35 * np.sin((Y + n * 60) / 26) + (0.12 if left else -0.05))
            a = np.where(((u < wall) & (Y > lip + 14 * np.sin(X / 50)))[..., None], np.where((Y < lip + 34 + 14 * np.sin(X / 50))[..., None], rgb(e), band), a)
    return picture(a)


def fjord():
    a = sky("#5fa8dc", "#e6f1f4")
    n = noise(12, 12, 5)
    for i, (gap, lip, c, e) in enumerate(((60, 330, "#8fa9bd", "#7c97ae"), (120, 260, "#6a8c8a", "#547873"), (215, 170, "#4c7a55", "#36603f"), (330, 60, "#376a3c", "#23492b"))):
        for left in (True, False):
            u = 500 - X if left else X - 500
            top = 660 - (660 - lip) * np.clip((u - gap + 30 * i * (0.5 if left else -0.5)) / (120 + 50 * i), 0, 1) ** 0.62 + (n - 0.5) * 70
            cliff = blend(rgb(c), rgb(e), n * 0.9 + (0.25 if left else -0.05))
            cliff = np.where((n + (Y - lip) / 1500 > 0.72)[..., None], rgb("#8b8f92") * (0.8 if left else 1), cliff)
            cliff = np.where((Y < lip + 60 + 60 * n)[..., None], rgb("#f3f8fb"), cliff)
            a = np.where(((Y > top) & (u > gap - 40) & (Y < 660))[..., None], cliff, a)
    fall = (np.abs(X - 800 - 14 * np.sin(Y / 40)) < 9 + (Y - 250) / 60) & (Y > 250) & (Y < 660)
    a = np.where(fall[..., None], rgb("#ffffff"), a)
    glass = a[np.clip(1320 - Y, 0, S - 1), np.clip((X + 9 * np.sin(Y / 9)).astype(int), 0, S - 1)]  # the still water mirrors the walls
    a = np.where((Y >= 660)[..., None], blend(glass, rgb("#1f6f94"), 0.45 + (Y - 660) / 900), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    d.polygon(((452, 800), (560, 800), (540, 832), (470, 832)), fill="#c8322c"), d.rectangle((478, 768, 528, 800), fill="#ffffff"), d.rectangle((498, 736, 508, 768), fill="#3a3a3a")
    return im


def crater():
    a = sky("#4a9be0", "#dcecf2")
    n = noise(3, 14, 5)
    a = np.where((Y > 330)[..., None], blend(rgb("#d6a468"), rgb("#b07a48"), n), a)
    q = np.hypot((X - 500) / 440, (Y - 610) / 270) + (n - 0.5) * 0.06
    lit = np.clip(0.5 + (Y - 610) / 560 + (X - 500) / 1500, 0, 1)
    a = np.where((q < 1.16)[..., None], blend(rgb("#8f6238"), rgb("#f0cd94"), 1.15 - lit + (n - 0.5) * 0.4), a)  # the raised rim
    streak = 0.5 + 0.5 * np.sin(np.arctan2((Y - 610) / 270, (X - 500) / 440) * 46 + n * 5)
    a = np.where((q < 1)[..., None], blend(rgb("#6e4526"), rgb("#dba565"), lit * 1.05 + streak * 0.16 - 0.1), a)
    f = np.hypot((X - 500) / 190, (Y - 700) / 88) + (n - 0.5) * 0.12
    a = np.where((f < 1)[..., None], blend(rgb("#e8cf9f"), rgb("#b9925c"), n), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    d.rectangle((842, 344, 900, 368), fill="#f4f4f0"), d.rectangle((842, 368, 900, 378), fill="#7a5a3c")
    return im


def kaolin():
    a = sky("#6fb4e2", "#e8f3f5")
    n = noise(5, 12, 5)
    a = np.where((Y > 300 + 12 * np.sin(X / 90))[..., None], blend(rgb("#5f8f4a"), rgb("#3f6f3a"), n), a)
    for i, (top, c, e) in enumerate(((345, "#f4efe6", "#cfc6b8"), (470, "#fbf8f2", "#d9d1c4"), (610, "#ffffff", "#ddd6ca"))):  # the steps of the pit
        lip = top + 16 * np.sin(X / 130 + i) + 26 * (n - 0.5)
        face = blend(rgb(e), rgb("#a99f92"), n * 0.8 + 0.25 * np.sin(X / 17 + n * 9))
        a = np.where((Y > lip)[..., None], np.where((Y < lip + 52)[..., None], rgb(c), face), a)
    pool = Y > 760 + 22 * np.sin(X / 160) + 40 * (n - 0.5)
    a = np.where(pool[..., None], blend(rgb("#7fdcd6"), rgb("#39a9b4"), (Y - 760) / 240 + (n - 0.5) * 0.3), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    d.rectangle((612, 555, 712, 606), fill="#f2b32c"), d.rectangle((690, 520, 736, 584), fill="#d98e1a"), d.rectangle((700, 528, 728, 552), fill="#bfe6f2")
    d.polygon(((600, 552), (706, 552), (690, 520), (622, 520)), fill="#ffffff")
    for x in (640, 706):
        d.ellipse((x - 20, 588, x + 20, 628), fill="#2c2c30"), d.ellipse((x - 8, 600, x + 8, 616), fill="#9a9aa0")
    return im


def leedsichthys():
    a = blend(rgb("#4fc0dc"), rgb("#06304f"), Y / 1100)
    rays = np.sin((X + Y * 0.55) / 62) * np.clip(1 - Y / 620, 0, 1)
    im = picture(blend(a, rgb("#d6f6fb"), rays * 0.3))
    d, r = ImageDraw.Draw(im), random.Random(5)
    for _ in range(90):  # plankton
        x, y, e = r.uniform(0, 330), r.uniform(330, 720), r.uniform(3, 7)
        d.ellipse((x - e, y - e, x + e, y + e), fill=r.choice(("#ffd9a0", "#ff9f7a", "#e8f8c8")))
    back = [(90, 470), (150, 400), (270, 340), (430, 318), (600, 350), (740, 420), (850, 470)]
    belly = [(850, 500), (720, 560), (560, 620), (400, 640), (260, 620), (170, 575)]
    d.polygon(((830, 480), (975, 270), (940, 480), (985, 700)), fill="#1f4a63")  # tail
    d.polygon(((470, 330), (560, 215), (590, 350)), fill="#1f4a63"), d.polygon(((640, 585), (700, 670), (720, 555)), fill="#1f4a63")
    d.polygon(back + belly + [(105, 560)], fill="#33708c")
    d.polygon([(170, 575), (105, 560), (150, 520), (300, 530), (560, 545), (850, 492)] + belly, fill="#bcd6d8")
    d.polygon(((90, 470), (196, 505), (172, 578), (105, 560)), fill="#2a1220")  # the open mouth
    d.line(((90, 470), (196, 505), (172, 578)), fill="#e6f0ee", width=10, joint="curve")
    for i in range(5):
        d.arc((250 + i * 22, 400, 330 + i * 22, 590), 100, 250, fill="#1f4a63", width=8)
    d.ellipse((208, 408, 250, 450), fill="#f4f8f6"), d.ellipse((220, 418, 242, 440), fill="#0c1a24")
    d.polygon(((370, 560), (470, 760), (450, 570)), fill="#1f4a63")
    for x, y, k in ((640, 800, 1), (730, 850, 0.8), (800, 780, 0.7), (560, 880, 0.7)):  # small fish, for size
        d.ellipse((x - 46 * k, y - 15 * k, x + 34 * k, y + 15 * k), fill="#f2c14e"), d.polygon(((x + 24 * k, y), (x + 60 * k, y - 20 * k), (x + 60 * k, y + 20 * k)), fill="#d99a2c")
        d.ellipse((x - 36 * k, y - 8 * k, x - 26 * k, y + 2 * k), fill="#1a1a1a")
    return im


def claws():
    """The hand of Therizinosaurus: three finger bones that end in very long, nearly straight claws."""
    a = blend(rgb("#5a3a2a"), rgb("#2a1710"), np.hypot(X - 480, Y - 480) / 760 + (noise(3, 40, 2) - 0.5) * 0.35)
    im = picture(a)
    shade = Image.new("L", (S, S))
    bone = Image.new("L", (S, S))
    parts = []
    for x, y, turn, size in ((250, 330, 0.36, 0.92), (250, 455, 0.1, 1.06), (245, 590, -0.2, 0.9)):
        at = lambda u, v, x=x, y=y, t=turn, k=size: (x + k * (u * math.cos(t) - v * math.sin(t)), y + k * (u * math.sin(t) * -1 + v * math.cos(t)) + 0.0003 * (k * u) ** 2 * (0.6 if turn < 0 else 1))
        parts.append([at(u, v) for u, v in ((-108, -30), (-92, -42), (-60, -26), (0, -27), (40, -42), (62, 0), (40, 40), (0, 26), (-60, 26), (-92, 40), (-108, 30))])
        parts.append([at(u, v) for u, v in [(70, -36)] + [(70 + t * 60, -48 + 34 * (t / 10) ** 1.5) for t in range(1, 11)] + [(690, 4)] + [(70 + t * 60, 52 - 44 * (t / 10) ** 1.2) for t in range(10, 0, -1)] + [(76, 62), (60, 20)]])
    parts.append([(40, 330), (70, 280), (120, 300), (128, 420), (118, 640), (64, 670), (30, 600)])
    for q in parts:
        ImageDraw.Draw(shade).polygon([(x + 16, y + 24) for x, y in q], fill=255), ImageDraw.Draw(bone).polygon(q, fill=255)
    soft = lambda m, e: np.asarray(m.filter(ImageFilter.GaussianBlur(e))) / 255
    a = np.asarray(im).astype(float) * (1 - 0.6 * soft(shade, 6))[..., None]
    gy = np.gradient(soft(bone, 14))[0]
    tone = blend(rgb("#8a6440"), rgb("#f3e2bd"), 0.55 + gy * 16 + (noise(9, 14, 4) - 0.5) * 0.5)
    im = picture(blend(a, tone, soft(bone, 1)))
    d = ImageDraw.Draw(im)
    for q in parts:
        d.line(q + q[:1], fill="#4a2f1c", width=6, joint="curve")
    return im


def labradorite():
    a = blend(rgb("#d8d2c8"), rgb("#a9a297"), np.hypot(X - 480, Y - 460) / 800)
    r = np.arctan2(Y - 500, X - 500)
    edge = 375 + 26 * np.sin(r * 3 + 0.6) + 18 * np.sin(r * 5 + 2) + 9 * np.sin(r * 9)
    q = np.hypot(X - 500, (Y - 500) * 1.18)
    n, m = noise(5, 7, 4), noise(14, 5, 3)
    a = np.where((np.hypot(X - 520, (Y - 545) * 1.2) < edge + 10)[..., None], a * 0.6, a)
    stone = blend(rgb("#5c626b"), rgb("#2c3038"), n + 0.12 * np.sin((X * 0.5 + Y) / 9))
    glow = np.clip((m + (n - 0.5) * 0.35 - 0.42) * 5, 0, 1) * (0.78 + 0.22 * np.sin((X * 0.5 + Y) / 13))
    hue = np.clip((X + Y) / 1700 + (n - 0.5) * 0.5, 0, 1)
    fire = np.where((hue < 0.6)[..., None], blend(rgb("#1f5cff"), rgb("#28c8f0"), hue / 0.6), blend(rgb("#28c8f0"), rgb("#f2c23a"), (hue - 0.6) / 0.35))
    stone = blend(stone, fire, glow * 0.95)
    shine = ((X - 380) * 0.8 + (Y - 300)) / 60
    stone = blend(stone, rgb("#ffffff"), np.exp(-shine ** 2) * 0.32 * (q < edge * 0.8))
    stone = stone * np.clip(1.25 - (q / edge) ** 6 * 0.65, 0, 1)[..., None]
    return picture(np.where((q < edge)[..., None], stone, a))


def smooth(points, steps=10):
    """A closed curve through the points."""
    q, out = np.array(points, float), []
    for i in range(len(q)):
        a, b, c, d = q[i - 1], q[i], q[(i + 1) % len(q)], q[(i + 2) % len(q)]
        for t in np.linspace(0, 1, steps, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out


def solid(a, points, colors, seed=3, round_=26, grain=0.35, sharp=False):
    """Adds one rounded shape, lit from above. `colors` run from shadow to light."""
    m = Image.new("L", (S, S))
    ImageDraw.Draw(m).polygon(points if sharp else smooth(points), fill=255)
    soft = lambda e: np.asarray(m.filter(ImageFilter.GaussianBlur(e))) / 255
    gy, gx = np.gradient(soft(round_))
    t = 0.5 + (gy * 0.9 + gx * 0.35) * round_ * 0.8 + (noise(seed, 22, 4) - 0.5) * grain
    dark, mid, light = map(rgb, colors)
    c = np.where((t < 0.5)[..., None], blend(dark, mid, t * 2), blend(mid, light, t * 2 - 1))
    return blend(a, c, soft(1.2))


def meadow(top, low, ground, far, line=690, seed=6):
    a = sky(top, low)
    hills = line - 60 - 70 * noise(seed, 5, 3, S, 5)[2]
    a = np.where((Y > hills)[..., None], rgb(far), a)
    return np.where((Y > line + 8 * np.sin(X / 70))[..., None], blend(rgb(ground[0]), rgb(ground[1]), noise(seed + 1, 18) * 0.7 + (Y - line) / 700), a)


def brachiosaur():
    a = meadow("#5fb4e0", "#f3ead0", ("#a7b45a", "#6f8a3c"), "#7fa58a", 760)
    im = picture(a)
    d, r = ImageDraw.Draw(im), random.Random(4)
    for x, k in ((70, 1.0), (175, 0.8), (930, 0.9)):  # tall conifers
        d.rectangle((x - 9 * k, 300, x + 9 * k, 780), fill="#5a4230")
        for i in range(7):
            y, w = 230 + i * 48, (34 + i * 9) * k
            d.ellipse((x - w, y - 20, x + w, y + 24), fill=r.choice(("#2f6a3f", "#3b7a46", "#28583a")))
    a = np.asarray(im).astype(float)
    far, near = ("#4d5a52", "#6d7d70", "#8fa08c"), ("#5d6b58", "#8c9c7c", "#c3cda4")
    a = solid(a, ((470, 560), (520, 560), (520, 830), (462, 830)), far)
    a = solid(a, ((705, 620), (762, 620), (756, 832), (704, 832)), far)
    a = solid(a, ((282, 118), (330, 92), (372, 104), (392, 140), (420, 240), (452, 340), (520, 420), (620, 452), (724, 492), (800, 560), (880, 660), (965, 730), (880, 712), (800, 672), (742, 672), (640, 690), (520, 672), (440, 600), (396, 470), (366, 330), (346, 190), (322, 158), (262, 168), (236, 156)), near, round_=34)
    a = solid(a, ((424, 560), (506, 570), (498, 720), (492, 850), (426, 850), (430, 720)), near)
    a = solid(a, ((640, 610), (742, 600), (728, 730), (716, 850), (648, 850), (652, 740)), near)
    im = picture(a)
    d = ImageDraw.Draw(im)
    d.ellipse((318, 112, 336, 130), fill="#1c1c18"), d.line(((240, 158), (300, 150)), fill="#4a5644", width=5)
    for x in (430, 652):
        for i in range(3):
            d.ellipse((x + i * 21, 836, x + 15 + i * 21, 852), fill="#e8e0c0")
    return im


def armored(back, line, colors, spikes, plate, scene, legs, head, eye):
    """A low, wide reptile with rows of bony plates. `spikes` stick out from the side."""
    a = solid(scene, legs[0], ("#3f342a", "#5d4c3c", "#7a6650"))
    for q in legs[1:2]:
        a = solid(a, q, ("#3f342a", "#5d4c3c", "#7a6650"))
    a = solid(a, back, colors, round_=36)
    for q in legs[2:]:
        a = solid(a, q, colors)
    a = solid(a, head, colors, round_=20)
    im = picture(a)
    d = ImageDraw.Draw(im)
    for row, (off, size) in enumerate(((0, 1.0), (48, 1.05), (98, 0.95))):  # plates follow the line of the back
        for i in range(len(line) * 3 - 3):
            t = i / 3
            j = int(t)
            x = line[j][0] + (line[j + 1][0] - line[j][0]) * (t - j) + row * 11
            y = line[j][1] + (line[j + 1][1] - line[j][1]) * (t - j) + off * line[j][2]
            w, h = plate[0] * size * line[j][2], plate[1] * size * line[j][2]
            d.rounded_rectangle((x - w, y - h, x + w, y + h), h * 0.6, fill=plate[2]), d.rounded_rectangle((x - w * 0.8, y - h * 0.8, x + w * 0.35, y), h * 0.4, fill=plate[3])
    for x, y, u, v, w in spikes:
        d.polygon(((x - w, y - w * 0.4), (x + u, y + v), (x + w, y + w * 0.6)), fill="#f0e3c0"), d.polygon(((x, y), (x + u, y + v), (x + w, y + w * 0.6)), fill="#b39a72")
    x, y = eye
    d.ellipse((x - 13, y - 13, x + 13, y + 13), fill="#f0c33c"), d.ellipse((x - 6, y - 8, x + 6, y + 8), fill="#1b1410")
    return im


def nodosaur():
    return armored(((190, 560), (300, 430), (470, 370), (640, 400), (780, 500), (880, 610), (970, 700), (860, 690), (760, 700), (600, 735), (400, 735), (250, 690)),
                   ((255, 505, 0.8), (340, 445, 1), (440, 412, 1), (540, 408, 1), (640, 435, 1), (735, 500, 0.85), (815, 575, 0.55), (880, 635, 0.35)), ("#6a3f26", "#a56a3e", "#dca868"),
                   ((300, 660, -120, -10, 34), (360, 690, -130, 30, 34), (440, 700, -60, 60, 26), (520, 708, -20, 66, 24), (600, 706, 14, 62, 22), (680, 694, 40, 52, 20)),
                   (24, 17, "#5c3a26", "#e2bd86"), meadow("#7cc0e4", "#f0ead2", ("#8fae52", "#577f3a"), "#6f9a7c", 720),
                   (((360, 680), (420, 680), (420, 830), (350, 830)), ((640, 680), (700, 680), (705, 830), (636, 830)), ((290, 660), (380, 680), (370, 780), (376, 860), (292, 860), (300, 770)), ((700, 640), (800, 650), (778, 770), (784, 860), (704, 860), (712, 770))),
                   ((92, 610), (120, 556), (190, 530), (252, 566), (262, 640), (200, 676), (120, 668), (84, 640)), (158, 590))


def aetosaur():
    return armored(((210, 560), (320, 490), (480, 460), (640, 490), (780, 570), (900, 680), (985, 780), (880, 740), (760, 700), (600, 712), (400, 712), (260, 670)),
                   ((285, 532, 0.75), (370, 498, 0.95), (460, 484, 1), (550, 486, 1), (640, 512, 1), (730, 560, 0.85), (810, 624, 0.6), (880, 690, 0.4)), ("#3f5038", "#6f8656", "#b6c486"),
                   ((392, 640, -20, 74, 15), (470, 650, -8, 66, 14), (550, 654, 6, 62, 14), (630, 652, 16, 56, 13)),
                   (32, 15, "#39482f", "#c9d29a"), meadow("#e9b274", "#fbe8c0", ("#c98a54", "#96583a"), "#b9785a", 720),
                   (((380, 670), (430, 670), (436, 800), (372, 800)), ((620, 670), (680, 670), (690, 800), (626, 800)), ((300, 640), (376, 660), (360, 750), (350, 832), (268, 832), (300, 744)), ((690, 630), (780, 640), (770, 740), (800, 832), (706, 832), (706, 744))),
                   ((66, 640), (92, 602), (170, 572), (236, 560), (276, 610), (240, 664), (160, 672), (96, 664)), (190, 598))


BONE = ("#7a5533", "#cfae7c", "#fbf0d2")


def slab(top="#2f4a58", low="#15242e"):
    return blend(rgb(top), rgb(low), np.hypot(X - 460, Y - 440) / 760 + (noise(8, 30, 3) - 0.5) * 0.25)


def shadow(a, points):
    m = Image.new("L", (S, S))
    ImageDraw.Draw(m).polygon([(x + 16, y + 26) for x, y in smooth(points)], fill=255)
    return a * (1 - 0.6 * np.asarray(m.filter(ImageFilter.GaussianBlur(12)))[..., None] / 255)


def holes(im, shapes, fill="#1b2a30"):
    d = ImageDraw.Draw(im)
    for q in shapes:
        d.polygon(smooth(q), fill=fill), d.line(smooth(q) + smooth(q)[:1], fill="#6b4a2c", width=8, joint="curve")
    return d


def rhynchosaur():
    skull = ((92, 420), (150, 330), (290, 270), (470, 236), (660, 232), (830, 290), (905, 400), (900, 540), (820, 600), (700, 560), (520, 570), (330, 560), (220, 530), (190, 600), (160, 690), (120, 640), (100, 540))
    jaw = ((190, 700), (250, 640), (400, 626), (600, 640), (760, 640), (850, 600), (890, 660), (820, 752), (640, 800), (430, 800), (270, 770), (180, 780), (140, 830), (150, 750))
    a = shadow(shadow(slab(), skull), jaw)
    im = picture(solid(solid(a, jaw, BONE, 4, 30), skull, BONE, 5, 34))
    d = holes(im, (((330, 360), (400, 320), (470, 350), (480, 430), (420, 470), (345, 440)), ((560, 320), (660, 300), (720, 350), (700, 420), (600, 420), (550, 380)), ((600, 480), (720, 460), (800, 490), (760, 540), (640, 535)), ((180, 390), (212, 372), (226, 402), (198, 424))))
    for row in range(2):
        for i in range(15):  # the rows of grinding teeth
            x, y = 300 + i * 29, 574 + row * 40 + 4 * math.sin(i)
            d.ellipse((x - 12, y - 14, x + 12, y + 14), fill="#8a6238"), d.ellipse((x - 9, y - 11, x + 6, y + 5), fill="#fff6dc")
    return im


def dinofelis():
    skull = ((130, 470), (170, 370), (270, 290), (420, 226), (580, 214), (740, 262), (866, 372), (880, 460), (800, 500), (700, 510), (600, 560), (430, 560), (300, 566), (180, 560))
    jaw = ((200, 700), (260, 660), (420, 690), (600, 660), (690, 560), (760, 500), (800, 560), (790, 690), (700, 780), (520, 826), (330, 830), (220, 790))
    a = shadow(shadow(slab("#5b4a6e", "#231a33"), skull), jaw)
    im = picture(solid(solid(a, jaw, BONE, 4, 30), skull, BONE, 5, 34))
    d = holes(im, (((350, 370), (420, 330), (490, 360), (490, 440), (420, 470), (356, 440)), ((560, 380), (660, 330), (760, 370), (770, 430), (660, 460), (580, 450)), ((176, 420), (220, 380), (252, 420), (220, 460))), "#1d1529")
    tooth = lambda q: (d.polygon(q, fill="#fff8e2"), d.line(q + q[:1], fill="#8a6238", width=6, joint="curve"), d.line((q[1], q[2]), fill="#d9c08e", width=12))
    tooth([(222, 552), (300, 552), (268, 726)]), tooth([(300, 694), (352, 700), (336, 584)])  # the long, flat upper tooth, and the lower one
    for x in (160, 186):
        tooth([(x - 12, 552), (x + 12, 552), (x, 602)])
    for x, h in ((410, 46), (472, 62), (548, 70)):
        tooth([(x - 36, 552), (x + 36, 552), (x, 552 + h)]), tooth([(x - 32, 690), (x + 32, 684), (x + 2, 684 - h)])
    return im


def hippidion():
    a = meadow("#79bfe6", "#f1efd8", ("#c7b45c", "#8f8a3e"), "#8ba7a6", 700)
    far, near = ("#5a3b22", "#7d5530", "#98703f"), ("#6d4526", "#b27a42", "#e3b472")
    leg = lambda x, y, k=1: ((x - 34 * k, y), (x + 38 * k, y), (x + 20 * k, y + 120), (x + 16 * k, y + 235), (x - 16 * k, y + 235), (x - 17 * k, y + 120))
    a = solid(solid(a, leg(395, 610, 0.9), far), leg(720, 610, 0.9), far)
    a = solid(a, ((800, 420), (880, 470), (900, 620), (880, 730), (850, 640), (820, 520)), ("#2a1a12", "#4a2e1c", "#6b4528"))
    body = ((112, 356), (150, 300), (212, 236), (262, 206), (310, 226), (370, 300), (430, 382), (560, 410), (700, 384), (806, 420), (836, 520), (800, 620), (690, 640), (540, 676), (400, 650), (330, 570), (286, 450), (240, 372), (190, 380), (140, 408), (104, 392))
    a = solid(a, body, near, 5, 34)
    a = solid(solid(a, leg(362, 600), near), leg(770, 580), near)
    a = solid(a, ((262, 206), (284, 160), (306, 214)), near, 2, 8, sharp=True)
    im = picture(a)
    d = ImageDraw.Draw(im)
    for i in range(16):  # a short, upright mane
        x, y = 282 + i * 9.6, 204 + i * 11.8
        d.polygon(((x - 10, y + 16), (x + 22, y - 30), (x + 16, y + 26)), fill="#3a2416")
    d.ellipse((214, 270, 238, 294), fill="#1c120c"), d.ellipse((219, 274, 227, 282), fill="#ffffff"), d.ellipse((122, 356, 138, 370), fill="#3a2416")
    for x, y in ((362, 835), (770, 815), (395, 845), (720, 845)):
        d.rounded_rectangle((x - 24, y - 12, x + 24, y + 26), 8, fill="#2c1d14")
    r = random.Random(3)
    for _ in range(140):
        x, y = r.uniform(0, S), r.uniform(800, 1000)
        for _ in range(4):
            d.line((x, y, x + r.uniform(-14, 14), y - r.uniform(20, 52)), fill=r.choice(("#dcc86a", "#a59a45", "#efe08a")), width=5)
    return im


def ingot():
    a = blend(rgb("#23586e"), rgb("#0f2c3c"), np.hypot(X - 500, Y - 420) / 760)
    im = picture(a)
    d = ImageDraw.Draw(im)
    d.polygon(((150, 690), (560, 850), (930, 640), (880, 600), (200, 640)), fill="#0a1e29")
    top, front, side = ((190, 430), (520, 300), (850, 400), (500, 560)), ((190, 430), (500, 560), (470, 790), (140, 640)), ((500, 560), (850, 400), (900, 590), (470, 790))
    faces = np.asarray(im).astype(float)
    for q, seed, low, mid, high, cells in ((front, 3, "#6d7a88", "#b3bec9", "#f2f6fa", 4), (side, 9, "#3f4b58", "#76838f", "#c3ccd5", 4), (top, 14, "#a9b4bf", "#dfe6ec", "#ffffff", 5)):
        m = Image.new("L", (S, S))
        ImageDraw.Draw(m).polygon(q, fill=255)
        faces = blend(faces, metal(seed, low, mid, high, cells), np.asarray(m.filter(ImageFilter.GaussianBlur(4))) / 255)
    im = picture(faces)
    d = ImageDraw.Draw(im)
    d.line(((190, 430), (500, 560), (850, 400)), fill="#ffffff", width=9, joint="curve"), d.line(((500, 560), (470, 790)), fill="#eef4f8", width=7)
    d.arc((400, 360, 600, 490), 20, 200, fill="#8a96a2", width=10)  # a dent, because it is so soft
    return im


def lump(back, colors, seed, flat=9, squash=1.2, gloss=0.0):
    """A broken stone: flat faces, each at its own angle to the light."""
    r = np.random.default_rng(seed)
    px, py, tone = r.uniform(120, 880, flat * 3), r.uniform(150, 850, flat * 3), r.uniform(0, 1, flat * 3)
    tone = np.clip(0.75 - (px + py - 1000) / 1300 + (tone - 0.5) * 0.5, 0, 1)
    wob = (noise(seed, 9, 3) - 0.5) * 70
    face = np.argmin([np.hypot(X + wob - u, (Y - wob) * 1.1 - v * 1.1) for u, v in zip(px, py)], 0)
    n = noise(seed + 1, 26, 4)
    t = np.clip(tone[face] + (n - 0.5) * 0.28, 0, 1)
    dark, mid, light = map(rgb, colors)
    c = np.where((t < 0.5)[..., None], blend(dark, mid, t * 2), blend(mid, light, t * 2 - 1))
    g = np.arctan2(Y - 510, X - 500)
    edge = 370 + 34 * np.sin(g * 3 + seed) + 24 * np.sin(g * 5 + 1) + 12 * np.sin(g * 9 + seed)
    a = blend(rgb(back[0]), rgb(back[1]), np.hypot(X - 460, Y - 430) / 800)
    a = np.where((np.hypot(X - 515, (Y - 565) * squash) < edge + 6)[..., None], a * 0.55, a)
    if gloss:
        c = blend(c, rgb("#ffffff"), np.exp(-(((X * 0.7 + Y - 640 + (n - 0.5) * 60) / 42) ** 2)) * gloss)
    return picture(np.where((np.hypot(X - 500, (Y - 510) * squash) < edge)[..., None], c, a))


def himalaya():
    a = peaks(((120, 420, 380, "#cfe2f1", "#86a9cc"), (880, 380, 420, "#cfe2f1", "#86a9cc"), (300, 400, 330, "#e6f1f9", "#7499c2"),
               (740, 330, 380, "#e6f1f9", "#7499c2"), (510, 110, 560, "#ffffff", "#5f86b8"), (180, 610, 330, "#ffffff", "#5578a8"), (850, 590, 360, "#ffffff", "#5578a8")), ("#1f5fae", "#bfe0f2"))
    hill = 880 - 40 * np.sin(X[0] / 130) - 30 * noise(5, 12, 3, S, 12)[5]
    return picture(np.where((Y > hill)[..., None], blend(rgb("#3f5f45"), rgb("#22392c"), noise(6, 20)), a))


def amazon():
    r = random.Random(8)
    im = Image.new("RGB", (S, S), "#12381f")
    d = ImageDraw.Draw(im)
    greens = ("#1f5c2c", "#2a7335", "#3a8a3c", "#4b9c43", "#66b04c", "#2f7f49")
    for y in range(-20, 1040, 34):
        k = 0.55 + y / 1000
        for x in range(-20, 1040, round(44 * k) + 8):
            u, v, e = x + r.uniform(-18, 18), y + r.uniform(-14, 14), r.uniform(24, 46) * k
            d.ellipse((u - e, v - e * 0.75 + 9, u + e, v + e * 0.75 + 12), fill="#0f2f1a")
            c = r.choice(greens)
            d.ellipse((u - e, v - e * 0.75, u + e, v + e * 0.75), fill=c)
            d.ellipse((u - e * 0.65, v - e * 0.62, u + e * 0.3, v + e * 0.1), fill=tuple(min(255, int(q * 1.22 + 8)) for q in rgb(c)))
    a = np.asarray(im).astype(float)
    t = Y / S
    mid = 520 + 260 * np.sin(t * 6.4 + 0.4) * (0.35 + t * 0.8)
    half = 26 + 85 * t + 12 * noise(2, 12)
    off = np.abs(X - mid)
    a = np.where((off < half + 14)[..., None], rgb("#0d2a19"), a)
    a = np.where((off < half)[..., None], blend(rgb("#9a7446"), rgb("#c79a5f"), noise(4, 6) + (X - mid) / 300), a)
    haze = np.clip(1 - Y / 260, 0, 1) * 0.75
    return picture(blend(a, rgb("#bfe3ee"), haze))


def mud():
    a = sky("#5aa6d8", "#e4eef2")
    n = noise(3, 10, 5)
    flat = 700 + 10 * np.sin(X[0] / 70)
    a = np.where((Y > flat)[..., None], blend(rgb("#a59c8e"), rgb("#7d7468"), n), a)
    half = np.interp(Y, (250, 300, 700, 800), (95, 125, 420, 470))
    cone = (Y > 262 + 14 * np.sin(X / 40)) & (np.abs(X - 500) < half) & (Y < 790 - 0.0004 * (X - 500) ** 2)
    a = np.where(cone[..., None], blend(rgb("#b5afa6"), rgb("#6e6a66"), 0.5 + (X - 500) / (half * 2.1) + (n - 0.5) * 0.6), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    wet, shine = "#4b4b50", "#8d9098"
    for pts, w in ((((470, 280), (430, 420), (450, 560), (380, 700), (330, 830), (250, 960)), 62), (((530, 285), (570, 430), (640, 560), (650, 660)), 44)):
        d.line(pts, fill=wet, width=w, joint="curve")
        for x, y in pts:
            d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=wet)
        d.line([(x - w / 5, y) for x, y in pts], fill=shine, width=9, joint="curve")
    d.ellipse((400, 235, 600, 315), fill="#3b3b40")
    d.ellipse((445, 205, 555, 295), fill="#77797f"), d.ellipse((470, 222, 512, 252), fill="#c9ccd2")
    return im


def soda():
    a = sky("#6fb7e0", "#eaf3f3")
    n = noise(6, 9, 5)
    hills = 330 - 50 * noise(2, 10, 3, S, 10)[4]
    a = np.where((Y > hills)[..., None], rgb("#8b7f8f"), a)
    a = np.where((Y > 370)[..., None], blend(rgb("#d9788a"), rgb("#f0a9a6"), n), a)
    crust = Y > 520 + 90 * np.sin(X / 170) + 120 * (n - 0.5)
    a = np.where(crust[..., None], blend(rgb("#ffffff"), rgb("#cfd3da"), n * 1.2), a)
    im = picture(a)
    d, r = ImageDraw.Draw(im), random.Random(4)
    for _ in range(75):  # crystal lumps
        x, y = r.uniform(-20, 1000), r.uniform(680, 1000)
        k = (y - 480) / 260 * r.uniform(18, 48)
        d.polygon(((x - k, y), (x - k * 0.4, y - k * 1.1), (x + k * 0.1, y)), fill="#ffffff")
        d.polygon(((x + k * 0.1, y), (x - k * 0.4, y - k * 1.1), (x + k * 0.5, y - k * 0.8), (x + k, y)), fill="#aab3c4")
    return im


# ---- things ----
def ball(cx, cy, rx, ry, colors, light=(-0.45, -0.5)):
    """A shaded ball on its own: a color array and a mask."""
    u, v = (X - cx) / rx, (Y - cy) / ry
    q = u * u + v * v
    z = np.sqrt(np.clip(1 - q, 0, 1))
    t = np.clip(u * light[0] + v * light[1] + z * 0.72, 0, 1)
    dark, mid, bright = map(rgb, colors)
    c = np.where((t < 0.55)[..., None], blend(dark, mid, t / 0.55), blend(mid, bright, (t - 0.55) / 0.45))
    shine = ((u + 0.4) / 0.2) ** 2 + ((v + 0.45) / 0.26) ** 2 < 1
    return np.where(shine[..., None], 250.0, c), q < 1


def balloon():
    a = sky("#3c9be0", "#bfe6f7")
    for cx, cy in ((180, 760), (840, 640)):
        for dx, e in ((-90, 50), (-30, 75), (45, 62), (105, 42)):
            a = np.where((((X - cx - dx) / (e * 1.2)) ** 2 + ((Y - cy) / e) ** 2 < 1)[..., None], 250.0, a)
    c, m = ball(500, 370, 270, 315, ("#8e1230", "#e8304f", "#ff9aa5"))
    im = picture(np.where(m[..., None], c, a))
    d = ImageDraw.Draw(im)
    d.polygon(((500, 672), (462, 728), (538, 728)), fill="#a8173a")
    d.line([(500 + 26 * math.sin(t / 34), 728 + t) for t in range(0, 280, 6)], fill="#f7f7f7", width=11)
    return im


def bromine():
    a = sky("#2a4a63", "#7fa7b8")
    a = np.where((Y > 800)[..., None], rgb("#4b3a33"), a)
    body = ((X - 500) / 290) ** 2 + ((Y - 610) / 270) ** 2 < 1
    neck = (np.abs(X - 500) < 82) & (Y > 130) & (Y < 420)
    inside = (((X - 500) / 268) ** 2 + ((Y - 610) / 248) ** 2 < 1) | ((np.abs(X - 500) < 62) & (Y > 190) & (Y < 420))
    a = np.where((body | neck)[..., None], blend(a, rgb("#e2f3f7"), np.full((S, S), 0.75)), a)
    vapor = blend(rgb("#d98a4a"), rgb("#b4491f"), (Y - 200) / 420 + (noise(3, 6) - 0.5) * 0.5)
    liquid = blend(rgb("#7a1d0c"), rgb("#3a0a08"), (Y - 600) / 260 + (X - 500) / 900)
    a = np.where(inside[..., None], np.where((Y > 600 + 8 * np.sin(X / 40))[..., None], liquid, vapor), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((398, 95, 602, 150), 24, fill="#e8f5f8"), d.rectangle((435, 40, 565, 112), fill="#8a6a4a")
    d.line(((330, 500), (292, 570), (285, 640)), fill="#ffffff", width=22, joint="curve"), d.line(((462, 180), (462, 380)), fill="#ffe9d8", width=14)
    return im


def metal(seed, low="#3e4552", mid="#a9b2bf", high="#ffffff", cells=5):
    n = noise(seed, cells, 3)
    gy, gx = np.gradient(np.asarray(Image.fromarray((n * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(9))).astype(float))
    t = np.clip(0.5 - (gx + gy) * 0.75, 0, 1)
    return np.where((t < 0.6)[..., None], blend(rgb(low), rgb(mid), t / 0.6), blend(rgb(mid), rgb(high), (t - 0.6) / 0.4))


def gallium():
    a = sky("#20405c", "#3f6f8c")
    pool = ((X - 500) / 440) ** 2 + ((Y - 760) / 135) ** 2 + (noise(2, 5) - 0.5) * 0.35 < 1
    a = np.where(np.roll(pool, 26, 0)[..., None], rgb("#142a3e"), a)
    a = np.where(pool[..., None], blend(rgb("#c3ccd6"), rgb("#7c8896"), 0.5 + np.sin(Y / 17 + X / 160) * 0.5), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    block = ((250, 330), (560, 240), (780, 340), (760, 640), (720, 740), (480, 790), (300, 745), (255, 620))
    d.polygon(block, fill="#8f9aa8")
    d.polygon(((250, 330), (560, 240), (780, 340), (470, 440)), fill="#f4f8fb")
    d.polygon(((470, 440), (780, 340), (760, 640), (720, 740), (480, 790)), fill="#66717f")
    d.polygon(((290, 380), (350, 400), (345, 690), (305, 660)), fill="#dfe6ec"), d.polygon(((520, 470), (560, 458), (550, 730), (515, 745)), fill="#93a0ae")
    for x, y, e in ((262, 700, 44), (742, 700, 50), (480, 800, 60), (880, 850, 34), (120, 860, 26)):
        d.ellipse((x - e, y - e * 0.7, x + e, y + e * 0.7), fill="#aeb8c4"), d.ellipse((x - e * 0.55, y - e * 0.45, x, y - e * 0.05), fill="#ffffff")
    return im


def rhenium():
    a = blend(rgb("#5b2f7a"), rgb("#2a1746"), Y / S)
    r = np.arctan2(Y - 530, X - 500)
    edge = 330 + 22 * np.sin(r * 5 + 1) + 14 * np.sin(r * 11)
    q = np.hypot(X - 500, (Y - 530) * 1.22)
    a = np.where((np.hypot(X - 520, (Y - 620) * 1.4) < 380)[..., None], a * 0.55, a)
    lump = metal(11, "#4a515e", "#a4adba", "#f5f8fc", 9) * (1.12 - 0.6 * np.clip((X + Y - 900) / 900, 0, 1))[..., None]
    return picture(np.where((q < edge)[..., None], lump, a))


def molybdenum():
    n = noise(5, 8, 5)
    a = np.where((((X - 500) / 455) ** 2 + ((Y - 520) / 420) ** 2 + (n - 0.5) * 0.35 < 1)[..., None], blend(rgb("#f4efe6"), rgb("#b9b0a4"), n * 1.1 + (X + Y - 1200) / 1600), rgb("#2c1b4a"))
    im = picture(a)
    d, r = ImageDraw.Draw(im), random.Random(12)
    for x, y, e in ((400, 390, 175), (640, 560, 150), (330, 660, 105), (650, 300, 85), (520, 760, 80), (790, 430, 55)):
        turn = r.uniform(0, 1)
        for i, c in enumerate(("#39424f", "#6d7988", "#8f9cac", "#c5d0dc")):  # stacked six-sided flakes
            k = e * (1 - i * 0.2)
            d.polygon([(x - i * 9 + k * math.cos(turn + j * math.pi / 3), y - i * 11 + 0.8 * k * math.sin(turn + j * math.pi / 3)) for j in range(6)], fill=c)
        d.line((x - e * 0.4, y - e * 0.45, x + e * 0.1, y - e * 0.55), fill="#ffffff", width=11)
    return im


def peat():
    a = sky("#8fb9cf", "#dfe8e4")
    a = np.where((Y > 430)[..., None], blend(rgb("#6f7f3c"), rgb("#4a5a2c"), noise(3, 14)), a)
    im = picture(a)
    d, r = ImageDraw.Draw(im), random.Random(3)
    for row, count in enumerate((5, 4, 3, 2)):  # cut blocks, stacked to dry
        for i in range(count):
            w, h = 180, 135
            x, y = 500 - count * w / 2 + i * w + r.uniform(-8, 8), 900 - row * h - h
            d.polygon(((x, y), (x + 30, y - 34), (x + w + 22, y - 34), (x + w - 6, y)), fill="#7a5638")
            d.rectangle((x, y, x + w - 6, y + h - 8), fill=r.choice(("#3f2a1c", "#4a3121", "#372417")))
            d.polygon(((x + w - 6, y), (x + w + 22, y - 34), (x + w + 22, y + h - 42), (x + w - 6, y + h - 8)), fill="#241710")
            for _ in range(16):
                u, v = r.uniform(x + 10, x + w - 50), r.uniform(y + 12, y + h - 20)
                d.line((u, v, u + r.uniform(14, 40), v + r.uniform(-9, 9)), fill=r.choice(("#8a6a45", "#6a4a2e", "#a5844f")), width=6)
    return im


def gigantopithecus():
    a = blend(rgb("#143a44"), rgb("#0c2028"), np.hypot(X - 500, Y - 500) / 700)
    u, v = (X - 500) / 370, (Y - 130) / 760
    outer = np.abs(u) ** 2.3 + np.clip(1 - v, 0, 2) ** 2.6 < 1
    u2 = (X - 500) / 165
    inner = (np.abs(u2) ** 2.2 + np.clip((860 - Y) / 470, 0, 2) ** 2.4 < 1) & (Y > 380)
    bone = outer & ~inner & (Y < 890)
    n = noise(4, 12, 5)
    a = np.where(np.roll(bone, (18, 14), (0, 1))[..., None], rgb("#071318"), a)
    im = picture(np.where(bone[..., None], blend(rgb("#d8bd8a"), rgb("#8d6a41"), n * 0.9 + np.abs(np.abs(X - 500) - 265) / 330), a))
    d = ImageDraw.Draw(im)

    def tooth(x, y, w, h, cusps):
        d.ellipse((x - w - 7, y - h - 7, x + w + 7, y + h + 7), fill="#5a3f28"), d.rounded_rectangle((x - w, y - h, x + w, y + h), min(w, h) * 0.7, fill="#f5ead0")
        for i, j in cusps:
            d.ellipse((x + i * w * 0.45 - w * 0.33, y + j * h * 0.45 - h * 0.33, x + i * w * 0.45 + w * 0.33, y + j * h * 0.45 + h * 0.33), fill="#cfae78")

    four, two = ((-1, -1), (1, -1), (-1, 1), (1, 1)), ((-1, 0), (1, 0))
    for s in (-1, 1):
        for x, y, w, h, c in ((268, 800, 62, 68, four), (270, 655, 62, 66, four), (258, 515, 60, 62, four), (236, 398, 54, 44, two), (200, 305, 46, 40, two), (140, 232, 36, 36, ())):
            tooth(500 + s * x, y, w, h, c)
        for x, y in ((82, 194), (28, 180)):
            tooth(500 + s * x, y, 22, 26, ())
    return im


def stupendemys():
    a = blend(rgb("#1d6f78"), rgb("#0c3f50"), noise(2, 5) * 0.6 + Y / 1700)
    im = picture(a)
    d = ImageDraw.Draw(im)
    skin, dark = "#7a8450", "#4f5a35"
    for box, turn in (((120, 250, 380, 390), 35), ((620, 250, 880, 390), -35), ((180, 740, 380, 850), -40), ((620, 740, 820, 850), 40)):
        leg = Image.new("L", (S, S))
        ImageDraw.Draw(leg).ellipse(box, fill=255)
        im.paste(skin, (0, 0), leg.rotate(turn, center=((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)))
    d.ellipse((425, 60, 575, 260), fill=skin), d.ellipse((452, 100, 478, 128), fill="#17170f"), d.ellipse((522, 100, 548, 128), fill="#17170f")
    d.polygon(((470, 880), (530, 880), (500, 975)), fill=skin)
    u, v = (X - 500) / 325, (Y - 550) / 372
    shell = np.abs(u) ** 2.3 + np.abs(v) ** 2.3 < 1
    rim = np.abs(u / 0.86) ** 2.3 + np.abs(v / 0.88) ** 2.3 > 1
    c = blend(rgb("#a98350"), rgb("#4d3720"), np.hypot(u + 0.25, v + 0.3) * 0.75 + (noise(6, 10) - 0.5) * 0.4)
    a = np.asarray(im).astype(float)
    a = np.where(np.roll(shell, (22, 16), (0, 1))[..., None], a * 0.6, a)
    a = np.where(shell[..., None], np.where(rim[..., None], c * 0.78, c), a)
    im = picture(a)
    d = ImageDraw.Draw(im)
    line = lambda *p: d.line(p, fill="#2e2012", width=13, joint="curve")
    ys = (240, 365, 500, 640, 770, 868)
    for i, y in enumerate(ys):
        w = (60, 88, 100, 98, 80, 40)[i]
        line((500 - w, y), (500 + w, y))
        if i < 5:
            m, w2 = (y + ys[i + 1]) / 2, (60, 88, 100, 98, 80, 40)[i + 1]
            for s in (-1, 1):
                line((500 + s * w, y), (500 + s * (max(w, w2) + 32), m), (500 + s * w2, ys[i + 1]))
                if 0 < i < 5:
                    line((500 + s * (max(w, w2) + 32 if i else w), m), (500 + s * (272 - 26 * abs(i - 2.3)), m + (i - 2) * 22))
    for t in range(0, 360, 15):  # the plates around the rim
        k = math.radians(t)
        p = lambda q: (500 + 325 * q * math.copysign(abs(math.cos(k)) ** 0.87, math.cos(k)), 550 + 372 * q * math.copysign(abs(math.sin(k)) ** 0.87, math.sin(k)))
        line(p(0.87), p(0.99))
    return im


THINGS = {
    "equator": lambda: globe(-20, 12, (0,)), "sahara": sahara, "kalahari": kalahari, "himalaya": himalaya, "amazon-rainforest": amazon, "mud-volcanoes": mud,
    "soda-ash": soda, "helium": balloon, "bromine": bromine, "gallium": gallium, "rhenium": rhenium, "molybdenum": molybdenum, "peat": peat,
    "gigantopithecus": gigantopithecus, "stupendemys": stupendemys,
    "caucasus": caucasus, "tian-shan": tianshan, "hindu-kush": hindukush, "arabian-desert": arabia, "east-african-rift": rift, "fjords": fjord,
    "meteor-craters": crater, "kaolin": kaolin, "leedsichthys": leedsichthys, "therizinosaurs": claws, "labradorite": labradorite,
    "brachiosaurs": brachiosaur, "nodosaurs": nodosaur, "aetosaurs": aetosaur, "rhynchosaurs": rhynchosaur, "dinofelis": dinofelis, "hippidion": hippidion,
    "indium": ingot, "magnesite": lambda: lump(("#7a4a5e", "#3a1f33"), ("#a9a297", "#e4ded2", "#ffffff"), 6), "selenium": lambda: lump(("#e2b35a", "#a8702e"), ("#1c1e26", "#4a4e5c", "#a9b0c0"), 17, 11, 1.15, 0.7),
    "caspian-sea": lambda: chart(42.5, 35.6, 58.5, glow=(51, 41)), "baltic-sea": lambda: chart(7, 52.6, 32, glow=(19.5, 57)),
    "black-sea": lambda: chart(26, 38.6, 43, glow=(34, 43.3), within=((27, 41.6), (28.6, 40.9), (43, 40.6), (43, 45.35), (36.9, 45.35), (36.3, 45.05), (36, 47.4), (27, 47.4))),
    "mediterranean": lambda: chart(-10, 21.5, 38, glow=(18, 35), within=((-5.5, 34), (-5.5, 37), (5, 46), (14, 46.5), (26.2, 40.4), (28, 38), (37, 38), (37, 30), (20, 29))),
    "red-sea": lambda: chart(31, 10.5, 50, glow=(38, 20), within=((31.5, 29), (32.3, 30.4), (36, 30), (44, 15), (43.3, 12.6), (40, 12.6), (31.5, 26))),
    "persian-gulf": lambda: chart(46, 21.5, 60, glow=(51, 27), within=((46.5, 31), (52, 31), (56.4, 27.6), (56.4, 26), (54, 23), (48, 23))),
    "north-sea": lambda: chart(-7, 48.8, 14.5, glow=(3, 56), within=((-4, 58.7), (-1.2, 61), (5, 62), (8, 59), (8, 57.2), (10.6, 57.7), (10, 52), (4, 51), (1.6, 50.95), (0.6, 51.2), (-4, 54))),
    "arctic-circle": lambda: globe(-10, 68, (66.56,), ice=True), "tropic-of-cancer": lambda: globe(48, 18, (23.44,)),
    "tropic-of-capricorn": lambda: globe(82, -26, (-23.44,)), "prime-meridian": lambda: globe(8, 22, lon=0),
    **{k: (lambda v=v: chart(*v)) for k, v in RIVERS.items()},
}

if __name__ == "__main__":
    for name in sys.argv[1:] or THINGS:
        THINGS[name]().save(OUT / f"{name}.jpg", quality=88, optimize=True)
        print(name)
