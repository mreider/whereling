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
}


def chart(west, south, east, names=(), glow=None):
    """A square map with no borders. `names` are drawn as the river, `glow` is a sea to light up."""
    k = math.cos(math.radians(south + (east - west) / 2 * 0.8))
    north = south + (east - west) * k
    at = lambda p: ((p[0] - west) / (east - west) * S, (north - p[1]) / (north - south) * S)
    land, water = Image.new("L", (S, S)), Image.new("L", (S, S))
    d = ImageDraw.Draw(land)
    for f in shapes("ne_50m_land"):
        for poly in rings(f):
            for i, ring in enumerate(poly):
                d.polygon([at(p) for p in ring], fill=0 if i else 255)
    for f in shapes("ne_10m_lakes"):
        if (f["properties"].get("scalerank") or 0) <= 3:
            for poly in rings(f):
                d.polygon([at(p) for p in poly[0]], fill=0)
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
        ImageDraw.floodfill(lit, tuple(round(v) for v in at(glow)), 128)
        inside = np.asarray(lit) == 128
        sea = np.where(inside[..., None], blend(rgb("#29a9dc"), rgb("#63d0ee"), noise(9, 5)), sea)
    shore = np.asarray(land.filter(ImageFilter.GaussianBlur(14))) / 255
    a = np.where(m[..., None] > 0.5, ground, blend(sea, rgb("#a8e0ec"), (shore - 0.12) * 1.1))
    edge = np.asarray(water.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(2))) / 255
    a = blend(a, rgb("#0d3a5c"), edge * m)
    return picture(blend(a, rgb("#3fd0ff"), np.asarray(water.filter(ImageFilter.GaussianBlur(1))) / 255))


def equator():
    lon0, lat0, R = math.radians(-20), math.radians(12), 430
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
    lon = lon0 + np.arctan2(x, z * math.cos(lat0) - y * math.sin(lat0))
    g = w[np.clip(((90 - np.degrees(lat)) * 10).astype(int), 0, 1799), ((np.degrees(lon) + 180) * 10).astype(int) % 3600]
    a = np.where(g[..., None], blend(rgb("#5f9e4a"), rgb("#c9b56a"), noise(4, 6)), rgb("#2a86c4"))
    a = a * (0.45 + 0.65 * np.clip(0.75 * z - 0.35 * x + 0.35 * y + 0.2, 0, 1))[..., None]
    a = np.where((np.abs(np.degrees(lat)) < 1.9)[..., None], rgb("#ff4b3e"), a)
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


def himalaya():
    a = sky("#1f5fae", "#bfe0f2")
    r, crag, rock = np.random.default_rng(4), noise(24, 10), noise(29, 12, 5)
    for x, y, w, light, dark in (  # from the back to the front: peak, half width, colors
        (120, 420, 380, "#cfe2f1", "#86a9cc"), (880, 380, 420, "#cfe2f1", "#86a9cc"), (300, 400, 330, "#e6f1f9", "#7499c2"),
        (740, 330, 380, "#e6f1f9", "#7499c2"), (510, 110, 560, "#ffffff", "#5f86b8"), (180, 610, 330, "#ffffff", "#5578a8"), (850, 590, 360, "#ffffff", "#5578a8")):
        bumps = np.interp(X[0], np.arange(-20, 1050, 38), r.uniform(-26, 26, 29))
        away = np.abs(X[0] - x) / w
        top = y + 900 * away ** 0.86 * (1 - y / 1400) + bumps * np.clip(away * 6, 0, 1)
        side = X - x + (crag - 0.5) * 190 * np.clip((Y - y) / 160, 0, 1) - (Y - y) * 0.1 > 0
        stone = rock + (Y - y) / 1700 > 0.9
        c = np.where(stone[..., None], np.where(side[..., None], rgb("#3a4660"), rgb("#6d7488")), np.where(side[..., None], rgb(dark), rgb(light)))
        a = np.where((Y > top)[..., None], c, a)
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
    "equator": equator, "sahara": sahara, "kalahari": kalahari, "himalaya": himalaya, "amazon-rainforest": amazon, "mud-volcanoes": mud,
    "soda-ash": soda, "helium": balloon, "bromine": bromine, "gallium": gallium, "rhenium": rhenium, "molybdenum": molybdenum, "peat": peat,
    "gigantopithecus": gigantopithecus, "stupendemys": stupendemys,
    "caspian-sea": lambda: chart(42.5, 35.6, 58.5, glow=(51, 41)), "baltic-sea": lambda: chart(7, 52.6, 32, glow=(19.5, 57)),
    **{k: (lambda v=v: chart(*v)) for k, v in RIVERS.items()},
}

if __name__ == "__main__":
    for name in sys.argv[1:] or THINGS:
        THINGS[name]().save(OUT / f"{name}.jpg", quality=88, optimize=True)
        print(name)
