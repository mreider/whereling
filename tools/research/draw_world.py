#!/usr/bin/env python3
"""Draws the plates of the newer wings that are our own work: plugs, flags, money and greetings.

  python3 tools/research/draw_world.py [name ...]     needs Pillow and the DejaVu fonts

A flag here is a made-up one that shows the idea, never the flag of a country.
"""
import math, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

OUT, S, K = Path(__file__).resolve().parents[2] / "content/plates", 1000, 2
N = S * K
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


class Page:
    def __init__(self, top, bottom):
        self.im = Image.new("RGB", (N, N))
        d = ImageDraw.Draw(self.im)
        a, b = (tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in (top, bottom))
        for y in range(N):
            t = y / N
            d.line((0, y, N, y), fill=tuple(round(p + (q - p) * t) for p, q in zip(a, b)))
        self.d = d

    def shadow(self, draw, dx=14, dy=26, blur=22, dark=0.4):
        m = Image.new("L", (N, N))
        draw(ImageDraw.Draw(m))
        m = m.transform((N, N), Image.AFFINE, (1, 0, -dx * K, 0, 1, -dy * K)).filter(ImageFilter.GaussianBlur(blur * K))
        self.im.paste((8, 8, 30), (0, 0), m.point(lambda v: int(v * dark)))

    def box(self, x0, y0, x1, y1, fill, r=0):
        self.d.rounded_rectangle([v * K for v in (x0, y0, x1, y1)], r * K, fill=fill)

    def disc(self, x, y, r, fill):
        self.d.ellipse([v * K for v in (x - r, y - r, x + r, y + r)], fill=fill)

    def poly(self, pts, fill):
        self.d.polygon([(x * K, y * K) for x, y in pts], fill=fill)

    def bar(self, x, y, w, h, turn, fill):
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        self.poly([(x + a * c - b * s, y + a * s + b * c) for a, b in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))], fill)

    def text(self, x, y, words, size, fill, **k):
        self.d.text((x * K, y * K), words, font=ImageFont.truetype(k.pop("font", FONT), size * K), fill=fill, anchor="mm", **k)

    def save(self, name):
        self.im.resize((S, S), Image.LANCZOS).save(OUT / f"{name}.jpg", quality=92)


HOLE, METAL = "#1a1d33", "#d9a441"


def socket(name, shape, holes, wall=("#4fb3bf", "#1f6f8b"), face="#fff7e8"):
    """A wall socket seen from the front. holes: (x, y, w, h, turn) for slots, (x, y, r) for round ones, metal if a 4th value is given."""
    p = Page(*wall)
    p.shadow(lambda d: d.rounded_rectangle([180 * K, 180 * K, 820 * K, 820 * K], 70 * K, fill=255))
    p.box(180, 180, 820, 820, "#ffffff", 70)
    p.box(196, 196, 804, 804, "#f1ead9", 60)
    if shape == "round":
        p.disc(500, 500, 262, "#c9bea6"); p.disc(500, 506, 252, face)
    elif shape == "six":
        pts = lambda r: [(500 + r * x, 500 + r * y) for x, y in ((-1, -.3), (-.62, -.62), (.62, -.62), (1, -.3), (1, .3), (.62, .62), (-.62, .62), (-1, .3))]
        p.poly(pts(272), "#c9bea6"); p.poly(pts(258), face)
    elif shape == "row":
        p.box(400, 240, 600, 760, "#c9bea6", 90); p.box(410, 252, 590, 752, face, 80)
    else:
        p.box(250, 250, 750, 750, "#c9bea6", 40); p.box(260, 262, 740, 744, face, 34)
    for h in holes:
        if len(h) == 5:
            x, y, w, t, turn = h
            p.bar(x, y, w + 14, t + 14, turn, "#bdb196"); p.bar(x, y, w, t, turn, HOLE)
        elif len(h) == 4:
            p.disc(h[0], h[1], h[2] + 10, "#8a5a1c"); p.disc(h[0], h[1], h[2], METAL); p.disc(h[0] - h[2] * .3, h[1] - h[2] * .3, h[2] * .35, "#fff0b8")
        else:
            p.disc(h[0], h[1], h[2] + 9, "#bdb196"); p.disc(*h, HOLE)
    p.save(name)


def flag(name, draw, wall=("#6fc3ec", "#c9ecff")):
    """A flag on a pole, with a light wave in it."""
    p, f = Page(*wall), Page("#ffffff", "#ffffff")
    for x, y, r in ((170, 830, 90), (270, 860, 120), (400, 880, 90), (760, 880, 110), (880, 850, 130)):
        p.disc(x, y, r, "#ffffff")
    draw(f)
    src = f.im.crop((0, 0, N, int(N * .66))).resize((760 * K, 500 * K), Image.LANCZOS)
    lay, mask = Image.new("RGB", (N, N)), Image.new("L", (N, N))
    for x in range(760 * K):
        t = x / (760 * K)
        dy = int(math.sin(t * 6.6) * 26 * K * min(1, t * 2.5)) + 190 * K
        col = src.crop((x, 0, x + 1, 500 * K))
        light = 1 + 0.16 * math.cos(t * 6.6) * min(1, t * 2.5)
        lay.paste(col.point(lambda v: min(255, int(v * light))), (160 * K + x, dy))
        mask.paste(255, (160 * K + x, dy, 160 * K + x + 1, dy + 500 * K))
    p.im.paste(lay, (0, 0), mask)
    p.d = ImageDraw.Draw(p.im)
    p.box(128, 110, 162, 1000, "#8a6a3d"); p.box(128, 110, 140, 1000, "#c79a58"); p.disc(145, 104, 32, "#ffd23f")
    p.save(name)


def star(p, x, y, r, fill, points=5, inner=.42, turn=-90):
    p.poly([(x + (r if i % 2 == 0 else r * inner) * math.cos(math.radians(turn + i * 180 / points)), y + (r if i % 2 == 0 else r * inner) * math.sin(math.radians(turn + i * 180 / points))) for i in range(points * 2)], fill)


def nordic(p): p.box(0, 0, 1000, 660, "#7a4fd0"); p.box(300, 0, 440, 660, "#ffd23f"); p.box(0, 260, 1000, 400, "#ffd23f"); p.box(340, 0, 400, 660, "#ff6b6b"); p.box(0, 300, 1000, 360, "#ff6b6b")
def moon(p): p.box(0, 0, 1000, 660, "#5b3fc0"); p.disc(480, 330, 210, "#fff3b0"); p.disc(560, 330, 170, "#5b3fc0")
def sun(p):
    p.box(0, 0, 1000, 660, "#ff7a59"); p.box(0, 440, 1000, 660, "#3b3f9e")
    star(p, 500, 330, 250, "#ffe14a", 14, .62); p.disc(500, 330, 130, "#ff7a59"); p.disc(500, 330, 116, "#ffe14a")
def creature(p):
    p.box(0, 0, 1000, 660, "#2fbf8f")
    for i in range(26):  # a curling dragon
        t = i / 25; p.disc(200 + 560 * t, 340 + 120 * math.sin(t * 8), 62 - 34 * t, "#fff3b0")
    p.disc(200, 330, 92, "#fff3b0"); p.poly([(150, 260), (120, 160), (210, 240)], "#fff3b0"); p.poly([(230, 250), (270, 150), (290, 270)], "#fff3b0")
    p.poly([(130, 370), (40, 350), (40, 400), (150, 410)], "#fff3b0"); p.disc(180, 315, 18, "#22264a")
    p.poly([(420, 280), (460, 110), (560, 230)], "#ff8a3c"); p.poly([(500, 330), (600, 150), (650, 300)], "#ff8a3c")
def weapon(p):
    p.box(0, 0, 1000, 660, "#e0a83a"); p.box(0, 0, 1000, 120, "#8a3ffc"); p.box(0, 540, 1000, 660, "#8a3ffc")
    for s in (-1, 1):
        p.bar(500, 330, 30, 640, s * 38, "#5a2f16")
        x, y = 500 + s * 160, 330 - 205
        turn = lambda a, b: (x + a * math.cos(math.radians(s * 38)) - b * math.sin(math.radians(s * 38)), y + a * math.sin(math.radians(s * 38)) + b * math.cos(math.radians(s * 38)))
        p.poly([turn(s * a, b) for a, b in ((-10, -52), (60, -78), (120, -96), (134, 0), (120, 96), (60, 78), (-10, 52))], "#f4f6ff")
        p.poly([turn(s * a, b) for a, b in ((104, -92), (120, -96), (134, 0), (120, 96), (104, 92), (116, 0))], "#aab6d6")
def redwhite(p): p.box(0, 0, 1000, 660, "#ffffff"); [p.poly([(x, 0), (x + 170, 0), (x - 490, 660), (x - 660, 660)], "#e23b4e") for x in range(170, 1800, 340)]
def greengold(p):
    p.box(0, 0, 1000, 660, "#ffd23f"); p.poly([(0, 0), (1000, 0), (1000, 120), (750, 290), (500, 120), (250, 290), (0, 120)], "#23a55a")
    p.poly([(0, 660), (1000, 660), (1000, 370), (750, 540), (500, 370), (250, 540), (0, 370)], "#e23b4e")
def corner(p):
    p.box(0, 0, 1000, 660, "#1f8fb0"); star(p, 760, 400, 130, "#ffe14a", 5)
    p.box(0, 0, 500, 330, "#23306e")
    for a, b in (((0, 0), (500, 330)), ((500, 0), (0, 330))):
        p.d.line([v * K for v in (*a, *b)], fill="#ffffff", width=62 * K); p.d.line([v * K for v in (*a, *b)], fill="#d8344a", width=22 * K)
    p.box(500, 0, 560, 400, "#1f8fb0"); p.box(0, 330, 560, 400, "#1f8fb0")
    p.box(200, 0, 300, 330, "#ffffff"); p.box(0, 115, 500, 215, "#ffffff"); p.box(222, 0, 278, 330, "#d8344a"); p.box(0, 137, 500, 193, "#d8344a")


def coin(name, sign, wall, metal=("#8a5a14", "#e0a02a", "#ffd65a", "#fff0b0"), size=430, extra=None):
    """A heap of coins with a big one in front."""
    dark, mid, main, light = metal
    p = Page(*wall)
    for x, y, n in ((210, 900, 5), (800, 900, 7), (640, 930, 3)):
        for i in range(n):
            for dy, c in ((0, dark), (-8, main if i % 2 else mid)):
                p.d.ellipse([v * K for v in (x - 150, y - i * 44 - 40 + dy, x + 150, y - i * 44 + 40 + dy)], fill=c)
                if dy == 0: p.box(x - 150, y - i * 44 - 26, x + 150, y - i * 44, dark)
    p.shadow(lambda d: d.ellipse([140 * K, 90 * K, 860 * K, 810 * K], fill=255))
    p.disc(500, 456, 360, dark); p.disc(500, 446, 360, mid); p.disc(494, 440, 330, light); p.disc(504, 450, 330, mid); p.disc(500, 446, 318, main)
    for i in range(48):
        a = i * math.tau / 48
        p.disc(500 + 342 * math.cos(a), 446 + 342 * math.sin(a), 7, light)
    if extra: extra(p, dark, main)
    else:
        p.text(506, 454, sign, size, light); p.text(500, 446, sign, size, dark)
    p.save(name)


def crown(p, dark, main):
    p.poly([(290, 590), (250, 330), (380, 450), (500, 260), (620, 450), (750, 330), (710, 590)], dark); p.box(290, 610, 710, 670, dark, 12)
    for x, y in ((250, 320), (500, 246), (750, 320)): p.disc(x, y, 34, dark)
    for x in (380, 500, 620): p.disc(x, 640, 17, main)


def say(name, words, wall, bubble, ink, size, font=FONT, **k):
    """A greeting in a speech bubble."""
    p = Page(*wall)
    body = lambda d: (d.rounded_rectangle([90 * K, 190 * K, 910 * K, 680 * K], 110 * K, fill=255), d.polygon([(270 * K, 640 * K), (230 * K, 860 * K), (470 * K, 660 * K)], fill=255))
    p.shadow(body)
    p.box(90, 190, 910, 680, bubble, 110); p.poly([(270, 640), (230, 860), (470, 660)], bubble)
    p.text(500, 440, words, size, ink, font=font, **k)
    p.save(name)


def hands(name):
    """A hand that signs "I love you" in American Sign Language."""
    p = Page("#ff9ec7", "#7a3fc0")
    skin, line = "#ffd23f", "#b8791a"
    hand = [(330, 470, 420, 860), (320, 190, 400, 560), (600, 230, 676, 560), (330, 470, 676, 860)]
    p.shadow(lambda d: [d.rounded_rectangle([v * K for v in b], 40 * K, fill=255) for b in hand])
    p.d.line([v * K for v in (360, 700, 170, 520)], fill=line, width=100 * K); p.disc(170, 520, 50, line)
    p.d.line([v * K for v in (360, 700, 170, 520)], fill=skin, width=84 * K); p.disc(170, 520, 42, skin)
    for b in hand: p.box(b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8, line, 44)
    for b in hand: p.box(*b, skin, 40)
    for x in (416, 510): p.box(x - 6, 452, x + 90, 620, line, 42); p.box(x, 458, x + 84, 612, skin, 38)
    p.box(400, 860, 610, 1000, line); p.box(408, 850, 602, 1000, skin)
    p.save(name)


# The scenes below fill gaps where no free photo fitted.
def flames(p, x, y, h, colors=("#ff7a2e", "#ffc23a", "#fff3b0")):
    for k, c in enumerate(colors):
        r = 1 - k * .3; w = h * .34 * r
        pts = [(x + w * math.sin(t * math.pi) * (1 - t * .25) * s, y - h * r * t) for s, ts in ((-1, [i / 30 for i in range(31)]), (1, [i / 30 for i in range(30, -1, -1)])) for t in ts]
        p.poly(pts, c); p.disc(x, y - w * .55, w * .62, c)


def poles(name):
    p = Page("#5fb6ee", "#dff4ff")
    for x, y, r in ((160, 900, 110), (300, 940, 130), (700, 930, 120), (860, 900, 140)): p.disc(x, y, r, "#ffffff")
    p.box(478, 60, 522, 1000, "#7f8aa8"); p.box(478, 60, 494, 1000, "#d5deef"); p.disc(500, 56, 40, "#ffd23f")
    p.poly([(522, 110), (700, 150), (880, 100), (860, 230), (900, 350), (700, 390), (522, 350)], "#5b3fc0"); p.poly([(522, 200), (700, 240), (868, 190), (872, 270), (700, 310), (522, 270)], "#ffe14a")
    for x in (250, 750): p.box(x - 7, 760, x + 7, 1000, "#7f8aa8")
    p.poly([(757, 765), (850, 790), (757, 820)], "#5b3fc0"); p.poly([(257, 765), (350, 790), (257, 820)], "#ff6b6b")
    p.save(name)


def many(name):
    p = Page("#6fc3ec", "#c9ecff")
    p.box(0, 760, 1000, 1000, "#5fae5a")
    looks = (("#ff6b6b", "#ffffff"), ("#5b3fc0", "#ffd23f"), ("#2fbf8f", "#ff9ec7"), ("#ff8a3c", "#23306e"), ("#1f8fb0", "#ffe14a"))
    for i, (a, b) in enumerate(looks):
        x, y = 60 + i * 188, 170 + (i % 2) * 70
        p.box(x, y - 20, x + 16, 860, "#6a4a2a"); p.disc(x + 8, y - 26, 18, "#ffd23f")
        p.box(x + 16, y, x + 160, y + 230, a)
        [lambda: p.disc(x + 88, y + 115, 50, b), lambda: p.box(x + 16, y + 78, x + 160, y + 152, b), lambda: star(p, x + 88, y + 118, 66, b), lambda: p.poly([(x + 16, y), (x + 100, y + 115), (x + 16, y + 230)], b), lambda: p.box(x + 66, y, x + 112, y + 230, b)][i]()
    p.box(0, 860, 1000, 1000, "#418a48"); p.save(name)


def torch(name):
    p = Page("#23306e", "#e8576b")
    p.shadow(lambda d: d.polygon([(v * K) for v in (360, 480, 640, 480, 540, 960, 460, 960)], fill=255))
    flames(p, 500, 500, 430)
    p.poly([(370, 480), (630, 480), (540, 980), (460, 980)], "#d5deef"); p.poly([(370, 480), (450, 480), (485, 980), (460, 980)], "#ffffff"); p.box(345, 450, 655, 510, "#ffd23f", 20)
    p.save(name)


def left(name):
    p = Page("#6fc3ec", "#c9ecff")
    p.box(470, 700, 530, 1000, "#7f8aa8"); p.shadow(lambda d: d.ellipse([140 * K, 90 * K, 860 * K, 810 * K], fill=255))
    p.disc(500, 450, 360, "#ffffff"); p.disc(500, 450, 336, "#2456c7")
    p.d.line([v * K for v in (650, 300, 380, 570)], fill="#ffffff", width=80 * K); p.poly([(310, 640), (330, 420), (530, 620)], "#ffffff")
    p.save(name)


def quake(name):
    p = Page("#c4a8ff", "#5a3fb8")
    p.box(80, 170, 920, 830, "#fff7e8", 20)
    for y in range(230, 830, 60): p.box(80, y, 920, y + 4, "#e3d6bd")
    for row, amp in ((330, 14), (500, 200), (700, 30)):
        pts = [(100 + i * 3.4, row + amp * math.sin(i * 1.9) * (math.exp(-((i - 110) / 42) ** 2) if amp > 50 else .6 + .4 * math.sin(i * .3))) for i in range(236)]
        p.d.line([v * K for q in pts for v in q], fill="#d8344a" if amp > 50 else "#23306e", width=7 * K)
    p.poly([(900, 490), (1000, 440), (1000, 540)], "#22264a"); p.save(name)


def signpost(name):
    p = Page("#8ad0ff", "#fff3b0")
    p.poly([(0, 820), (300, 740), (700, 790), (1000, 730), (1000, 1000), (0, 1000)], "#5fae5a")
    p.box(470, 90, 530, 960, "#6a4a2a"); p.box(470, 90, 490, 960, "#a87a48")
    for i, c in enumerate(("#ff6b6b", "#ffd23f", "#2fbf8f", "#5b8cff", "#ff8a3c")):
        y, s = 140 + i * 122, 1 if i % 2 else -1
        f = lambda x: 500 + s * x
        p.poly([(f(-120), y), (f(300), y), (f(390), y + 46), (f(300), y + 92), (f(-120), y + 92)], "#4a321c"); p.poly([(f(-110), y + 9), (f(296), y + 9), (f(374), y + 46), (f(296), y + 83), (f(-110), y + 83)], c)
        p.box(min(f(-60), f(230)), y + 38, max(f(-60), f(230)), y + 54, "#ffffff", 8)
    p.save(name)


def women(name):
    p = Page("#ff9ec7", "#8a3fb0")
    for x, y, r, c, hair, skin in ((230, 560, .82, "#ffd23f", "#3a2418", "#c98a5a"), (770, 560, .82, "#2fbf8f", "#e0a03a", "#ffd9b3"), (500, 520, 1, "#5b8cff", "#22264a", "#8a5a3a")):
        z = lambda v: v * r
        p.disc(x, y - z(170), z(150), hair); p.box(x - z(150), y - z(170), x + z(150), y + z(60), hair, int(z(60)))
        p.poly([(x - z(90), y + z(20)), (x + z(90), y + z(20)), (x + z(210), 1000), (x - z(210), 1000)], c); p.box(x - z(40), y - z(80), x + z(40), y + z(50), skin)
        p.disc(x, y - z(150), z(104), skin); p.poly([(x - z(108), y - z(180)), (x - z(40), y - z(262)), (x + z(108), y - z(190)), (x + z(60), y - z(250))], hair)
        for s in (-1, 1): p.disc(x + s * z(40), y - z(146), z(13), "#22264a")
        p.box(x - z(32), y - z(100), x + z(32), y - z(86), "#b8344a", 7)
    p.save(name)


def flare(name):
    p = Page("#0c1030", "#5a2f6e")
    for i in range(30): p.disc((i * i * 37 + i * 191) % 1000, (i * i * 53 + i * 71) % 560, 3 + i % 3, "#c9d6ff")
    p.disc(640, 260, 230, "#7a3a5e"); flames(p, 640, 420, 370)
    p.box(615, 410, 665, 1000, "#22264a"); p.box(600, 400, 680, 430, "#4a5578")
    for x, w, h in ((60, 90, 330), (180, 130, 230), (330, 60, 420), (420, 120, 190), (780, 150, 260)):
        p.box(x, 1000 - h, x + w, 1000, "#171b3d")
        for y in range(1000 - h + 30, 980, 60): p.disc(x + w / 2, y, 8, "#ffd23f")
    p.save(name)


def burner(name):
    p = Page("#171b3d", "#2b3a6e")
    for i in range(24):
        a = i * math.tau / 24; x, y = 500 + 215 * math.cos(a), 500 + 215 * math.sin(a)
        for l, c in ((150, "#2456ff"), (110, "#5fb6ff"), (60, "#dff4ff")):
            q = (math.cos(a), math.sin(a)); p.poly([(x - q[1] * l * .22, y + q[0] * l * .22), (x + q[0] * l, y + q[1] * l), (x + q[1] * l * .22, y - q[0] * l * .22)], c)
    p.disc(500, 500, 218, "#7f8aa8"); p.disc(494, 494, 196, "#aab6d6"); p.disc(500, 500, 120, "#4a5578"); p.disc(500, 500, 104, "#22264a")
    for t in (45, 135): p.bar(500, 500, 920, 30, t, "#0c0f24")
    p.save(name)


def drums(name):
    p = Page("#ffc48a", "#d8524a")
    p.box(0, 840, 1000, 1000, "#7a4a3a")
    for x, y, c, l in ((90, 540, "#1f6f8b", "#4fb3bf"), (370, 540, "#c8372e", "#ff6b6b"), (650, 540, "#1f6f8b", "#4fb3bf"), (230, 160, "#d99a1a", "#ffd23f"), (510, 160, "#1f8f5a", "#4fd08a")):
        p.box(x, y + 30, x + 260, y + 370, c); p.box(x + 24, y + 30, x + 90, y + 370, l)
        for q in (130, 250): p.box(x - 6, y + q, x + 266, y + q + 20, "#22264a")
        p.d.ellipse([v * K for v in (x, y + 330, x + 260, y + 410)], fill=c); p.d.ellipse([v * K for v in (x - 4, y - 12, x + 264, y + 74)], fill="#22264a"); p.d.ellipse([v * K for v in (x + 8, y - 4, x + 252, y + 62)], fill=l); p.disc(x + 190, y + 26, 14, "#22264a")
    p.save(name)


def key(name):
    p = Page("#7fe0d4", "#1f6f8b")
    p.shadow(lambda d: d.ellipse([90 * K, 300 * K, 470 * K, 680 * K], fill=255))
    p.disc(280, 490, 190, "#8a5a14"); p.disc(280, 484, 180, "#ffd65a"); p.disc(260, 484, 80, "#3f9fa6")
    p.box(450, 440, 920, 530, "#8a5a14", 20); p.box(450, 440, 915, 516, "#ffd65a", 20)
    for x, h in ((700, 120), (770, 80), (840, 140)): p.box(x, 500, x + 50, 516 + h, "#8a5a14", 8); p.box(x, 500, x + 42, 508 + h, "#ffd65a", 8)
    p.save(name)


def book(name):
    p = Page("#c4a8ff", "#5a3fb8")
    p.shadow(lambda d: d.rectangle([60 * K, 230 * K, 940 * K, 800 * K], fill=255))
    p.box(50, 230, 950, 800, "#a8322a", 24); p.box(80, 210, 920, 770, "#d9cdb2", 14); p.box(80, 200, 492, 752, "#fff7e8", 14); p.box(508, 200, 920, 752, "#fff7e8", 14)
    p.text(286, 330, "Aa", 170, "#23306e"); p.text(714, 330, "Zz", 170, "#23306e")
    for x in (120, 548):
        for i in range(6): p.box(x, 470 + i * 42, x + (330 if i % 3 != 2 else 210), 484 + i * 42, "#b3a68a", 6)
    p.save(name)


def aurora(name):
    p = Page("#0a1236", "#1d3f6e")
    for i in range(60): p.disc((i * i * 37 + i * 191) % 1000, (i * i * 53 + i * 71) % 700, 2 + i % 3, "#dfe8ff")
    glow = Image.new("RGB", (N, N)); g = ImageDraw.Draw(glow)
    for band, (y0, h, c) in enumerate(((330, 300, (40, 235, 150)), (470, 260, (90, 255, 190)), (250, 210, (170, 80, 220)))):
        for i in range(0, 1000, 4):
            y = y0 + 90 * math.sin(i / 130 + band * 1.7) + 30 * math.sin(i / 47); t = h * (.75 + .25 * math.sin(i / 23 + band))
            for q in range(12): g.rectangle([i * K, (y - t * (q + 1) / 12) * K, (i + 5) * K, (y - t * q / 12) * K], fill=tuple(int(v * (1 - q / 12)) for v in c))
    p.im = ImageChops.screen(p.im, glow.filter(ImageFilter.GaussianBlur(7 * K))); p.d = ImageDraw.Draw(p.im)
    p.poly([(0, 860), (180, 690), (320, 800), (520, 640), (700, 800), (860, 710), (1000, 830), (1000, 1000), (0, 1000)], "#0c1530")
    p.poly([(520, 640), (570, 684), (530, 700), (490, 690), (450, 698)], "#dfe8ff"); p.poly([(180, 690), (225, 730), (180, 745), (130, 738)], "#dfe8ff")
    for x in (610, 650): p.box(x, 880, x + 26, 906, "#ffd23f")
    p.save(name)


def oilcan(name):
    p = Page("#7fe0d4", "#1f6f8b")
    p.shadow(lambda d: d.rectangle([330 * K, 420 * K, 760 * K, 860 * K], fill=255))
    p.poly([(330, 470), (90, 250), (70, 290), (330, 620)], "#8a1f22"); p.poly([(330, 470), (90, 250), (80, 270), (330, 560)], "#e8453c")
    p.d.arc([640 * K, 400 * K, 930 * K, 760 * K], -100, 100, fill="#8a1f22", width=44 * K)
    p.box(320, 420, 770, 870, "#b8302c", 24); p.box(350, 420, 470, 870, "#ff6b5a"); p.box(300, 400, 790, 450, "#8a1f22", 14); p.box(470, 330, 620, 410, "#ffd23f", 14); p.box(300, 830, 790, 880, "#8a1f22", 14)
    drop(p, 610, 650, 95, "#22264a"); drop(p, 80, 420, 42, "#22264a"); drop(p, 80, 560, 30, "#22264a")
    p.save(name)


def drop(p, x, y, r, c):
    p.disc(x, y, r, c); p.poly([(x - r * .92, y - r * .4), (x, y - r * 2.1), (x + r * .92, y - r * .4)], c); p.disc(x - r * .35, y + r * .1, r * .22, "#ffffff")


def coal(name):
    p = Page("#ffc48a", "#b85a3a")
    p.box(0, 800, 1000, 1000, "#5a3226")
    for x, y, r, q in ((250, 740, 170, 1), (740, 750, 180, 2), (500, 790, 170, 3), (380, 520, 170, 4), (640, 540, 160, 5), (500, 330, 150, 6)):
        pts = [(x + r * (.86 + .14 * math.sin(i * 2.3 + q)) * math.cos(i * math.tau / 8 + q), y + r * (.86 + .14 * math.sin(i * 2.3 + q)) * math.sin(i * math.tau / 8 + q)) for i in range(8)]
        p.poly([(a, b + 14) for a, b in pts], "#0a0b16"); p.poly(pts, "#22253c")
        for i, c in ((0, "#30344f"), (2, "#14162a"), (4, "#4a5074"), (5, "#8d96bd"), (6, "#3a3f60")): p.poly([(x + r * .1, y - r * .05), pts[i], pts[(i + 1) % 8]], c)
    p.save(name)


def mirrors(name):
    p = Page("#ffc48a", "#fff3b0")
    p.box(0, 560, 1000, 1000, "#d99a5a")
    for r, c in ((210, "#ffdf9a"), (130, "#fff3c8")): p.disc(500, 210, r, c)
    p.poly([(460, 230), (540, 230), (575, 640), (425, 640)], "#8a7a9a"); p.poly([(460, 230), (492, 230), (480, 640), (425, 640)], "#b8a8c8"); p.box(440, 140, 560, 270, "#ffffff", 16)
    for row, (y, n, w) in enumerate(((640, 9, 70), (730, 7, 96), (840, 6, 122), (960, 5, 152))):
        for i in range(n):
            x = 500 + (i - (n - 1) / 2) * w * 1.42; k = (500 - x) / 500 * w * .3
            if row == 0 and abs(x - 500) < 90: continue
            p.box(x - 5, y, x + 5, y + w * .5, "#6a4a3a"); p.poly([(x - w / 2 + k, y - w * .35), (x + w / 2 + k, y - w * .35), (x + w / 2, y + w * .22), (x - w / 2, y + w * .22)], "#3b7fd0"); p.poly([(x - w / 2 + k, y - w * .35), (x + k, y - w * .35), (x - w * .28, y + w * .22), (x - w / 2, y + w * .22)], "#a9dcff")
    p.save(name)


def lock(name):
    p = Page("#8ad0ff", "#dff4ff")
    p.poly([(0, 420), (260, 330), (520, 400), (780, 320), (1000, 410), (1000, 620), (0, 620)], "#5fae5a")
    p.box(0, 560, 1000, 1000, "#9aa0b8"); p.poly([(300, 560), (700, 560), (860, 1000), (140, 1000)], "#1f7fb0")
    for x in (330, 420, 510, 600): p.box(x, 250, x + 70, 300, "#ff8a3c"); p.box(x, 304, x + 70, 354, "#2fbf8f" if x % 4 else "#ffd23f"); p.box(x, 358, x + 70, 408, "#5b8cff")
    p.poly([(290, 420), (710, 420), (670, 760), (500, 830), (330, 760)], "#22264a"); p.poly([(290, 420), (500, 420), (500, 830), (330, 760)], "#33395f"); p.poly([(318, 660), (682, 660), (670, 760), (500, 830), (330, 760)], "#c8372e")
    p.box(400, 190, 600, 246, "#ffffff", 8)
    for i in range(5): p.box(416 + i * 36, 206, 436 + i * 36, 226, "#22264a")
    for s in (-1, 1): p.poly([(500 + s * 330, 800), (500 + s * 20, 900), (500 + s * 20, 1000), (500 + s * 370, 1000)], "#6a4a2a"); p.poly([(500 + s * 330, 800), (500 + s * 20, 900), (500 + s * 20, 924), (500 + s * 332, 826)], "#a87a48")
    p.save(name)


def leaf(p, x, y, l, turn, c, vein, w=.24):
    a = math.radians(turn); f = lambda u, v: (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a))
    p.poly([f(l * i / 20, l * w * math.sin(math.pi * i / 20)) for i in range(21)] + [f(l * i / 20, -l * w * math.sin(math.pi * i / 20)) for i in range(20, -1, -1)], c)
    p.d.line([v * K for q in (f(0, 0), f(l * .92, 0)) for v in q], fill=vein, width=8 * K)


def beet(name):
    p = Page("#ffc48a", "#b8704a")
    for t, l in ((-150, 330), (-30, 330), (-125, 400), (-55, 400), (-90, 420)): leaf(p, 500, 460, l, t, "#3fa04e" if l % 4 else "#2f8a44", "#c9f0a0")
    p.shadow(lambda d: d.ellipse([270 * K, 400 * K, 730 * K, 760 * K], fill=255))
    pts = [(500 + s * 235 * math.sin(math.pi * min(1, t * 1.02) ** .62) * (1 - t * .25), 410 + 550 * t) for s, ts in ((-1, [i / 30 for i in range(31)]), (1, [i / 30 for i in range(30, -1, -1)])) for t in ts]
    p.poly(pts, "#e9dcc0"); p.poly([(500 + (x - 500) * (.94 if x < 500 else .55), y) for x, y in pts], "#fffaf0")
    for y, w in ((560, 90), (640, 120), (720, 70)): p.box(500 - w, y, 500 + w * .5, y + 9, "#d8c8a4", 4)
    p.save(name)


def pods(name):
    p = Page("#ffe9a8", "#e8a04a")
    for i, t in enumerate((-64, -52, -40, -76)):
        a = math.radians(t); x0, y0 = 190 + i * 90, 930
        pts = [(x0 + 760 * u * math.cos(a) + 40 * math.sin(u * 3), y0 + 760 * u * math.sin(a)) for u in [q / 30 for q in range(31)]]
        for w, c, dx in ((58, "#2a1410", 0), (40, "#4a251a", -4), (10, "#8a5440", -12)): p.d.line([v * K for x, y in pts for v in (x + dx, y)], fill=c, width=w * K, joint="curve"); p.disc(pts[-1][0] + dx, pts[-1][1], w / 2, c); p.disc(pts[0][0] + dx, pts[0][1], w / 2, c)
    for t in (-90, -18, 54, 126, 198): leaf(p, 700, 640, 230, t, "#fff7c8", "#e0d28a", .3)
    p.disc(700, 640, 62, "#ffd23f"); p.disc(700, 640, 34, "#d98a1a"); p.save(name)


def cotton(name):
    p = Page("#8ad0ff", "#3b6fc0")
    p.poly([(485, 1000), (515, 1000), (512, 560), (490, 560)], "#6a4a2a"); leaf(p, 500, 860, 330, -20, "#3fa04e", "#c9f0a0", .3); leaf(p, 500, 800, 330, 200, "#2f8a44", "#c9f0a0", .3)
    for t in (20, 90, 160, 235, 305): leaf(p, 500, 450, 340, t, "#7a4a24", "#c98a5a", .2)
    p.shadow(lambda d: d.ellipse([250 * K, 200 * K, 750 * K, 640 * K], fill=255))
    for x, y, r in ((390, 340, 140), (610, 340, 140), (400, 520, 135), (600, 520, 135), (500, 430, 170), (500, 270, 105)): p.disc(x, y + 10, r, "#cfdcf4"); p.disc(x - 6, y - 6, r - 10, "#ffffff")
    for x, y in ((440, 400), (560, 330), (580, 500), (430, 540)): p.d.arc([(x - 60) * K, (y - 50) * K, (x + 60) * K, (y + 50) * K], 20, 150, fill="#cfdcf4", width=9 * K)
    p.save(name)


def pens(name):
    p = Page("#1f8fb0", "#12525e")
    p.poly([(0, 0), (1000, 0), (1000, 150), (720, 230), (460, 130), (200, 220), (0, 160)], "#3f8a4e")
    for x, y in ((270, 420), (700, 440), (250, 780), (690, 800)):
        p.disc(x, y, 168, "#22264a"); p.disc(x, y, 156, "#ffd23f"); p.disc(x, y, 138, "#0f6f8f")
        for i in range(7):
            a = i * math.tau / 7; fx, fy = x + 84 * math.cos(a), y + 84 * math.sin(a)
            p.bar(fx, fy, 54, 20, math.degrees(a) + 90, "#ffb8a0"); p.disc(fx, fy, 15, "#ffb8a0"); c, s = math.cos(a + math.pi / 2), math.sin(a + math.pi / 2); p.poly([(fx - 22 * c, fy - 22 * s), (fx - 46 * c - 16 * s, fy - 46 * s + 16 * c), (fx - 46 * c + 16 * s, fy - 46 * s - 16 * c)], "#ffb8a0")
    p.box(455, 300, 505, 1000, "#c79a58"); p.box(438, 580, 522, 660, "#ffffff", 10); p.save(name)


def dyeflower(name):
    p = Page("#c9ecff", "#6fa8e0")
    p.box(488, 600, 514, 1000, "#4f8a3a"); leaf(p, 500, 920, 340, -25, "#5fae5a", "#c9f0a0"); leaf(p, 500, 860, 340, 205, "#418a48", "#c9f0a0")
    for i in range(33):
        t = -90 + (i - 16) * 5.2; a = math.radians(t); l = 420 - abs(i - 16) * 6 + (i % 3) * 30
        for w, c in ((26, "#e0562a"), (15, "#ff9a3c" if i % 2 else "#ffc23a")): p.d.line([500 * K, 560 * K, (500 + l * math.cos(a)) * K, (560 + l * math.sin(a)) * K], fill=c, width=w * K)
    p.disc(500, 600, 150, "#418a48")
    for y, n in ((520, 5), (590, 6), (660, 5)):
        for i in range(n): leaf(p, 500 + (i - (n - 1) / 2) * 56, y + 60, 120, -90 + (i - (n - 1) / 2) * 14, "#6fbf5a" if i % 2 else "#4f9a48", "#c9f0a0", .3)
    p.save(name)


def field(name):
    p = Page("#ffd9a0", "#ff9a6b")
    p.disc(740, 260, 110, "#fff3b0"); p.box(0, 480, 1000, 1000, "#7a4a2a")
    for i in range(-6, 7): p.poly([(500 + i * 46, 480), (500 + i * 46 + 20, 480), (500 + i * 210 + 90, 1000), (500 + i * 210, 1000)], "#5a321c")
    for x, y, r in ((180, 640, .7), (420, 600, .6), (820, 640, .7), (130, 850, 1.1), (650, 840, 1.1), (900, 900, 1.2)):
        for t in (-130, -90, -50): leaf(p, x, y, 100 * r, t, "#5fbf4e", "#c9f0a0", .28)
    p.shadow(lambda d: d.line([v * K for v in (230, 980, 560, 170)], fill=255, width=40 * K))
    p.d.line([v * K for v in (230, 980, 560, 170)], fill="#8a5a2a", width=40 * K); p.d.line([v * K for v in (224, 976, 554, 166)], fill="#c98a4a", width=16 * K)
    p.poly([(500, 150), (600, 130), (640, 190), (800, 420), (690, 460), (560, 230)], "#5a6484"); p.poly([(560, 150), (600, 130), (640, 190), (800, 420), (760, 434)], "#c9d3ec"); p.save(name)


BLUE, PINK, GREEN = ("#8ad0ff", "#3b5fc0"), ("#ff9ec7", "#8a3fb0"), ("#9be7b0", "#1f8f7a")
WARM, TEAL, VIOLET = ("#ffc48a", "#d8524a"), ("#7fe0d4", "#1f6f8b"), ("#c4a8ff", "#5a3fb8")
ALL = {
    "plug-a": lambda n: socket(n, "square", [(410, 480, 26, 150, 0), (590, 480, 26, 150, 0)], WARM),
    "plug-d": lambda n: socket(n, "round", [(500, 365, 46), (385, 590, 34), (615, 590, 34)], GREEN),
    "plug-g": lambda n: socket(n, "square", [(500, 365, 44, 104, 0), (375, 590, 92, 44, 0), (625, 590, 92, 44, 0)], BLUE),
    "plug-i": lambda n: socket(n, "square", [(385, 440, 34, 128, 30), (615, 440, 34, 128, -30), (500, 625, 34, 128, 0)], TEAL),
    "plug-l": lambda n: socket(n, "row", [(500, 350, 30), (500, 500, 30), (500, 650, 30)], PINK),
    "plug-m": lambda n: socket(n, "round", [(500, 350, 58), (360, 600, 48), (640, 600, 48)], WARM),
    "plug-e": lambda n: socket(n, "round", [(385, 510, 34), (615, 510, 34), (500, 350, 34, 1)], VIOLET),
    "plug-jkn": lambda n: socket(n, "six", [(375, 480, 32), (625, 480, 32), (500, 545, 32)], BLUE),
    "nordic-cross": lambda n: flag(n, nordic), "star-moon": lambda n: flag(n, moon, ("#2b1350", "#e8576b")), "flag-sun": lambda n: flag(n, sun),
    "flag-creatures": lambda n: flag(n, creature, ("#ffc48a", "#ffe9c8")), "flag-weapons": lambda n: flag(n, weapon), "flag-red-white": lambda n: flag(n, redwhite, ("#3b5fc0", "#8ad0ff")),
    "flag-green-gold-red": lambda n: flag(n, greengold), "union-jack": lambda n: flag(n, corner, ("#ffc48a", "#ffe9c8")),
    "dollars": lambda n: coin(n, "$", GREEN), "us-dollars": lambda n: coin(n, "$", BLUE, ("#4a5578", "#9aa8c8", "#d5deef", "#ffffff")),
    "euro-outside": lambda n: coin(n, "€", VIOLET), "peso": lambda n: coin(n, "P", WARM, ("#4a5578", "#9aa8c8", "#d5deef", "#ffffff")),
    "francs": lambda n: coin(n, "₣", TEAL), "dinars": lambda n: coin(n, "د", ("#2b1350", "#e8576b"), size=420), "pounds": lambda n: coin(n, "£", PINK),
    "rupees": lambda n: coin(n, "₨", GREEN, ("#4a5578", "#9aa8c8", "#d5deef", "#ffffff"), 340), "crowns": lambda n: coin(n, "", BLUE, extra=crown),
    "french": lambda n: say(n, "Bonjour", BLUE, "#ffffff", "#2b3a8c", 170), "spanish": lambda n: say(n, "¡Hola!", WARM, "#fff3b0", "#a8322a", 210),
    "portuguese": lambda n: say(n, "Olá!", GREEN, "#fff7e8", "#146b4c", 260), "arabic": lambda n: say(n, "مرحبا", TEAL, "#fff7e8", "#12525e", 240),
    "german": lambda n: say(n, "Guten\nTag!", VIOLET, "#ffe14a", "#22264a", 170, align="center"), "english-official": lambda n: say(n, "Hello!", PINK, "#ffffff", "#7a2458", 210),
    "cyrillic": lambda n: say(n, "Привет!", ("#6fc3ec", "#23306e"), "#fff7e8", "#23306e", 165), "sign-language": hands,
    "tall-flagpoles": poles, "embassies": many, "olympics": torch, "drive-left": left, "deadly-quakes": quake, "most-neighbors": signpost, "more-women": women,
    "gas-producers": flare, "most-gas-power": burner, "most-oil-power": drums, "home-owners": key, "english-speakers": book,
    "electricity-per-person": aurora, "oil-share": oilcan, "coal-reserves": coal, "concentrated-solar": mirrors, "two-oceans": lock, "sugar-beet": beet, "vanilla-top": pods,
    "cotton-top": cotton, "fish-farms": pens, "safflower": dyeflower, "farm-work": field,
}
if __name__ == "__main__":
    for name in sys.argv[1:] or ALL:
        ALL[name](name)
        print(name)
