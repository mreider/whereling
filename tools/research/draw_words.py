#!/usr/bin/env python3
"""Draws the plates of the Language wing, and a few signs for Food and Culture. All are our own work.

  python3 tools/research/draw_words.py [name ...]     needs Pillow with raqm, and the DejaVu, FreeFont and IPA fonts
"""
import math, random, sys
from draw_world import FONT, HOLE, K, Page
from PIL import ImageFont

F = "/usr/share/fonts/truetype/freefont/"
SERIF, INDIC, KANJI, WIDE = F + "FreeSerifBold.ttf", F + "FreeSansBold.ttf", "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
# wall top, wall bottom, bubble, ink
LOOK = [("#ff9a76", "#c43f6b", "#fff7e8", "#7a1f45"), ("#4fd0c0", "#12626e", "#ffffff", "#0f4a55"), ("#ffd23f", "#e0702a", "#3b1f5c", "#ffe9a8"),
        ("#8a7bff", "#3b2a9c", "#ffe14a", "#2a1c70"), ("#7ad66a", "#1c6b4c", "#fff7e8", "#174d38"), ("#6fc3ec", "#2a4fa0", "#ffffff", "#c22f55"),
        ("#ffb3d1", "#a0408f", "#3a1650", "#ffd7ee"), ("#c9e265", "#4c8a2b", "#fdfbe6", "#8a3a12")]


def fit(words, font, wide, tall):
    size = 420
    while size > 40:
        x0, y0, x1, y1 = ImageFont.truetype(font, size).getbbox(words) if "\n" not in words else (0, 0, max(ImageFont.truetype(font, size).getlength(w) for w in words.split("\n")), size * 1.25 * words.count("\n") + size * 1.1)
        if x1 - x0 <= wide and y1 - y0 <= tall: return size
        size -= 6
    return size


def write(p, x, y, words, ink, font, wide, tall):
    """Text set in the middle of what is drawn, not of the line, so scripts with high or low letters sit right."""
    size = fit(words, font, wide, tall)
    f = ImageFont.truetype(font, size * K)
    if "\n" in words: p.text(x, y, words, size, ink, font=font, align="center"); return
    x0, y0, x1, y1 = f.getbbox(words)
    heavy = 0 if font in (FONT, WIDE) else max(1, size // 60)
    p.d.text((x * K - (x0 + x1) / 2, y * K - (y0 + y1) / 2), words, font=f, fill=ink, stroke_width=heavy * K, stroke_fill=ink)


def bubble(name, words, n, font=FONT):
    top, low, body, ink = LOOK[n % len(LOOK)]
    p, right, up = Page(top, low), n % 2, n // 2 % 2
    y0, y1 = (330, 830) if up else (170, 670)
    base, tip = (y0 + 40, y0 - 170) if up else (y1 - 40, y1 + 170)
    tail = [(270, base), (230, tip), (470, base)]
    if right: tail = [(1000 - x, y) for x, y in tail]
    p.shadow(lambda d: (d.rounded_rectangle([70 * K, y0 * K, 930 * K, y1 * K], 120 * K, fill=255), d.polygon([(x * K, y * K) for x, y in tail], fill=255)))
    p.box(70, y0, 930, y1, body, 120); p.poly(tail, body)
    write(p, 500, (y0 + y1) / 2, words, ink, font, 740, 330)
    p.save(name)


def card(name, words, wall, paper, ink, font=FONT, turn=0, extra=None):
    p = Page(*wall)
    p.shadow(lambda d: d.rounded_rectangle([110 * K, 200 * K, 890 * K, 800 * K], 40 * K, fill=255))
    p.box(110, 200, 890, 800, paper, 40)
    if extra: extra(p)
    write(p, 500, 500, words, ink, font, 640, 380)
    p.save(name)


def tag(name):
    """A price tag with a comma in the price."""
    p = Page("#ffd23f", "#e0702a")
    shape = [(90, 500), (290, 250), (930, 250), (930, 750), (290, 750)]
    p.shadow(lambda d: d.polygon([(x * K, y * K) for x, y in shape], fill=255))
    p.poly(shape, "#fff7e8"); p.disc(250, 500, 44, "#e0702a"); p.disc(250, 500, 26, "#8a3a12")
    write(p, 610, 500, "2,50", "#c22f55", FONT, 540, 260)
    p.save(name)


def swap(name):
    """An Arabic letter that turns into a Latin one."""
    p = Page("#2f7d5b", "#14402f")
    p.box(40, 40, 960, 960, "#8a5a2b", 30); p.box(80, 80, 920, 920, "#1f5c44", 16)
    write(p, 260, 480, "ب", "#ffe9a8", FONT, 260, 300); write(p, 740, 480, "B", "#ffffff", FONT, 260, 330)
    p.box(410, 470, 550, 510, "#ff9a76"); p.poly([(540, 420), (620, 490), (540, 560)], "#ff9a76")
    p.box(80, 850, 920, 900, "#a8703a"); p.box(180, 838, 280, 862, "#ffffff", 8)
    p.save(name)


def sign(name):
    """A road sign with half a name."""
    p = Page("#8ad0ff", "#e9f7ff")
    p.poly([(0, 1000), (0, 760), (300, 660), (560, 740), (1000, 620), (1000, 1000)], "#c9a45a")
    for x in (270, 690): p.box(x, 480, x + 44, 960, "#6b7488")
    p.shadow(lambda d: d.rounded_rectangle([90 * K, 200 * K, 910 * K, 580 * K], 36 * K, fill=255))
    p.box(90, 200, 910, 580, "#ffffff", 36); p.box(110, 220, 890, 560, "#1f7a4d", 26)
    write(p, 500, 390, "...stan", "#ffffff", FONT, 660, 240)
    p.save(name)


def silver(name):
    p = Page("#5b3fc0", "#2b1350")
    p.shadow(lambda d: d.rounded_rectangle([200 * K, 160 * K, 800 * K, 840 * K], 40 * K, fill=255))
    p.box(200, 160, 800, 840, "#8f9bb8", 40); p.box(220, 180, 780, 820, "#dfe6f3", 30); p.poly([(220, 640), (780, 300), (780, 460), (220, 800)], "#f4f7fd")
    write(p, 500, 510, "Ag", "#3a4568", FONT, 420, 330); p.text(290, 250, "47", 72, "#3a4568")
    p.save(name)


def page(name, wall, head, lines, mark=None):
    """A page of a wall calendar."""
    p = Page(*wall)
    p.shadow(lambda d: d.rounded_rectangle([140 * K, 150 * K, 860 * K, 870 * K], 40 * K, fill=255))
    p.box(140, 150, 860, 870, "#fff7e8", 40); p.box(140, 150, 860, 340, head, 40); p.box(140, 280, 860, 340, head)
    for x in (300, 700): p.box(x - 18, 90, x + 18, 220, "#3a4568", 18)
    lines(p); p.save(name)


def weekend(p):
    for r in range(3):
        for c in range(7):
            on = c in (4, 5); x, y = 178 + c * 94, 400 + r * 148
            p.box(x, y, x + 78, y + 118, "#ff6b6b" if on else "#d9d2c0", 14)
            if on: p.disc(x + 39, y + 59, 20, "#fff3b0")


def names(p): write(p, 500, 545, "Anna", "#c22f55", FONT, 560, 240); [p.box(230, y, 770, y + 16, "#d9d2c0", 8) for y in (720, 770)]


def lift(name):
    """Lift buttons that jump from three to five."""
    p = Page("#9aa8c8", "#4a5578")
    p.shadow(lambda d: d.rounded_rectangle([170 * K, 60 * K, 830 * K, 940 * K], 50 * K, fill=255))
    p.box(170, 60, 830, 940, "#d5deef", 50); p.box(190, 80, 810, 920, "#aeb9d2", 40)
    for i, n in enumerate("673512"):
        x, y = 355 + i % 2 * 290, 225 + i // 2 * 275
        on = n == "5"
        p.disc(x, y, 116, "#4a5578"); p.disc(x, y, 102, "#ffd23f" if on else "#fdfdff"); write(p, x, y, n, "#8a3a12" if on else "#2b3350", FONT, 120, 110)
    p.save(name)


def dry(name):
    """A wine glass with a bar across it."""
    p = Page("#ffb3a0", "#b8405a")
    p.disc(500, 500, 400, "#ffffff")
    p.poly([(330, 220), (670, 220), (640, 440), (500, 560), (360, 440)], "#9fc6e8"); p.poly([(345, 320), (655, 320), (636, 436), (500, 548), (364, 436)], "#8a1f45")
    p.box(478, 540, 522, 740, "#9fc6e8"); p.box(370, 730, 630, 770, "#9fc6e8", 18)
    p.d.ellipse([v * K for v in (100, 100, 900, 900)], outline="#e23b4e", width=76 * K); p.bar(500, 500, 740, 76, 45, "#e23b4e")
    p.save(name)


def castle(name):
    """A fairy tale castle at night."""
    p = Page("#2b1a70", "#e86aa8")
    for x, y, c in ((170, 190, "#ffd23f"), (830, 150, "#7af0e0"), (690, 320, "#ffffff")):
        for a in range(0, 360, 30): p.bar(x + 66 * math.cos(math.radians(a)), y + 66 * math.sin(math.radians(a)), 62, 11, a, c)
    def tower(x, y, w, wall, roof):
        p.box(x - w / 2, y, x + w / 2, 900, wall); p.poly([(x - w / 2 - 22, y + 4), (x, y - w * 1.6), (x + w / 2 + 22, y + 4)], roof); p.box(x - 16, y + 50, x + 16, y + 120, "#ffd23f", 16)
    tower(500, 380, 150, "#f3e6ff", "#4fb3e8"); tower(330, 520, 110, "#e3d0f7", "#ff6b9a"); tower(670, 520, 110, "#e3d0f7", "#ff6b9a"); tower(200, 620, 96, "#f3e6ff", "#4fb3e8"); tower(800, 620, 96, "#f3e6ff", "#4fb3e8")
    p.box(160, 720, 840, 900, "#cdb4ea"); [p.box(x, 690, x + 44, 730, "#cdb4ea") for x in range(160, 840, 84)]
    p.box(430, 740, 570, 900, "#5b2a70", 60); p.box(430, 820, 570, 900, "#5b2a70"); p.box(0, 890, 1000, 1000, "#3a7a4c")
    p.save(name)


def plate(p, dish="#ffffff", rim="#dfe6f3", y=560, r=390):
    p.shadow(lambda d: d.ellipse([(500 - r) * K, (y - r * .62) * K, (500 + r) * K, (y + r * .62) * K], fill=255))
    p.d.ellipse([(500 - r) * K, (y - r * .62) * K, (500 + r) * K, (y + r * .62) * K], fill=dish)
    p.d.ellipse([(500 - r * .8) * K, (y - r * .48) * K, (500 + r * .8) * K, (y + r * .48) * K], fill=rim)


def oval(p, x0, y0, x1, y1, c): p.d.ellipse([v * K for v in (x0, y0, x1, y1)], fill=c)


def ugali(name):
    """A firm white mound with greens beside it."""
    p = Page("#4fd0c0", "#12626e"); plate(p, "#ffb347", "#e8842b")
    r = random.Random(4)
    for _ in range(90): x, y = r.uniform(540, 790), r.uniform(510, 700); oval(p, x - 30, y - 18, x + 30, y + 18, r.choice(("#2f8a3c", "#46a84e", "#1f6b30", "#6cc45a")))
    oval(p, 210, 480, 620, 720, "#d8c9a4"); p.d.pieslice([v * K for v in (210, 300, 620, 760)], 180, 360, fill="#fff9ea"); p.box(210, 528, 620, 588, "#fff9ea"); oval(p, 210, 470, 620, 700, "#fff9ea"); oval(p, 280, 350, 470, 450, "#ffffff")
    p.save(name)


def jollof(name):
    """A plate of red rice."""
    p = Page("#ffd23f", "#e0702a"); plate(p)
    r = random.Random(7)
    for _ in range(1500):
        a, t = r.uniform(0, 6.283), r.random() ** .5; x = 500 + math.cos(a) * 280 * t; y = 540 + math.sin(a) * 150 * t - 110 * (1 - t * t)
        p.bar(x, y, 34, 13, r.uniform(0, 180), r.choice(("#d8421f", "#e85a2a", "#f27a3a", "#c23416", "#f5924a")))
    for x, y in ((390, 470), (590, 450), (500, 590), (660, 560), (350, 580)): p.disc(x, y, 20, "#4fae4a")
    p.save(name)


def leaves(name):
    """Rice tied up in green leaves."""
    p = Page("#ffb3d1", "#a0408f")
    for x, y, k in ((330, 560, 1), (680, 560, 1), (505, 700, 1.1)):
        at = lambda *q: [(x + a * k, y + b * k) for a, b in q]
        p.shadow(lambda d: d.polygon([(a * K, b * K) for a, b in at((0, -260), (210, 130), (-210, 130))], fill=255))
        p.poly(at((0, -260), (210, 130), (-210, 130)), "#5fa83e"); p.poly(at((0, -260), (210, 130), (30, 130)), "#3f7f2e"); p.poly(at((0, -260), (30, 130), (-90, 130)), "#86c95a")
        for yy, w in ((-70, 112), (30, 165)): p.poly(at((-w, yy), (w, yy + 14), (w + 8, yy + 34), (-w - 10, yy + 20)), "#fff0c9")
        p.disc(x, y - 58 * k, 20 * k, "#fff0c9")
    # The one in front is open, so the rice shows.
    p.poly([(505, 414), (583, 556), (427, 556)], "#fffdf0"); r = random.Random(3)
    for _ in range(60):
        t = r.random() ** .6; p.bar(505 + r.uniform(-62, 62) * t, 425 + 118 * t, 26, 10, r.uniform(0, 180), r.choice(("#ffffff", "#efe6c8", "#fff8dc")))
    p.poly([(583, 556), (700, 470), (640, 640)], "#86c95a"); p.poly([(427, 556), (310, 470), (370, 640)], "#5fa83e")
    p.save(name)


def samovar(name):
    """A big metal tea boiler with a teapot on top."""
    p = Page("#8a7bff", "#3b2a9c"); g, h, d, w = "#f2b632", "#ffe08a", "#b8791a", "#fff7d6"
    p.box(330, 850, 670, 910, d, 14); p.box(400, 760, 600, 860, g)
    for s in (-1, 1): p.d.ellipse([v * K for v in (500 + s * 250 - 70, 400, 500 + s * 250 + 70, 560)], outline=d, width=26 * K)
    p.shadow(lambda q: q.ellipse([270 * K, 320 * K, 730 * K, 820 * K], fill=255))
    oval(p, 270, 320, 730, 820, g); oval(p, 330, 370, 470, 740, h); oval(p, 355, 420, 400, 600, w); p.box(290, 380, 710, 410, d)
    p.box(360, 280, 640, 330, d, 14); p.d.ellipse([v * K for v in (560, 130, 690, 240)], outline="#c22f55", width=20 * K); p.poly([(400, 190), (290, 130), (300, 160), (390, 240)], "#ff6b8a")
    oval(p, 380, 110, 620, 290, "#ff6b8a"); p.box(440, 90, 560, 116, "#c22f55", 12); p.disc(500, 80, 18, "#ffd23f")
    p.box(470, 640, 530, 740, d, 10); p.box(485, 720, 515, 790, d); p.box(440, 625, 560, 650, "#c22f55", 10)
    p.save(name)


def fez(name):
    p = Page("#4fd0c0", "#12626e")
    p.shadow(lambda d: d.polygon([(x * K, y * K) for x, y in ((310, 260), (690, 260), (790, 760), (210, 760))], fill=255))
    p.poly([(310, 260), (690, 260), (790, 740), (210, 740)], "#d42f45"); oval(p, 210, 660, 790, 820, "#d42f45"); p.poly([(310, 260), (430, 260), (370, 800), (210, 740)], "#ee5a66"); p.poly([(620, 260), (690, 260), (790, 740), (680, 800)], "#a81f38")
    oval(p, 310, 200, 690, 320, "#f0707a"); p.bar(620, 270, 250, 18, 12, "#1c1c3a"); p.box(728, 290, 748, 500, "#1c1c3a"); p.poly([(738, 470), (790, 640), (690, 640)], "#1c1c3a"); p.disc(500, 258, 16, "#1c1c3a"); p.disc(738, 480, 24, "#ffd23f")
    p.save(name)


def poncho(name):
    """A striped wool poncho, laid flat."""
    p = Page("#7ad66a", "#1c6b4c")
    out = [(500, 130), (930, 520), (500, 900), (70, 520)]
    p.shadow(lambda d: d.polygon([(x * K, y * K) for x, y in out], fill=255)); p.poly(out, "#c22f55")
    side = lambda a, c: (p.poly([(500 - 430 * a, 520 - 390 * (1 - a) + 0), (500 - 430 * a + 0, 520 + 380 * (1 - a)), (500 - 430 * (a - .07), 520 + 380 * (1 - a + .07)), (500 - 430 * (a - .07), 520 - 390 * (1 - a + .07))], c), p.poly([(500 + 430 * a, 520 - 390 * (1 - a)), (500 + 430 * a, 520 + 380 * (1 - a)), (500 + 430 * (a - .07), 520 + 380 * (1 - a + .07)), (500 + 430 * (a - .07), 520 - 390 * (1 - a + .07))], c))
    for a, c in ((.92, "#ffd23f"), (.78, "#2b3a8c"), (.71, "#4fd0c0"), (.57, "#fff0c9"), (.43, "#ff9a3c"), (.36, "#2b3a8c"), (.22, "#4fd0c0")): side(a, c)
    p.poly([(500, 330), (540, 470), (500, 600), (460, 470)], "#174d38"); p.box(492, 600, 508, 640, "#fff0c9")
    p.save(name)


def kvass(name):
    """A jug and a glass of brown drink, with dark bread."""
    p = Page("#ffd9a0", "#d9803a"); p.box(0, 780, 1000, 1000, "#8a4b26")
    p.d.ellipse([v * K for v in (440, 330, 640, 640)], outline="#d9e8f5", width=34 * K)
    p.shadow(lambda d: d.rounded_rectangle([160 * K, 200 * K, 540 * K, 840 * K], 50 * K, fill=255))
    p.box(160, 200, 540, 840, "#d9e8f5", 50); p.box(185, 330, 515, 815, "#8a4318", 40); p.box(185, 330, 300, 815, "#a85a22", 40); p.box(185, 290, 515, 370, "#fff0d0", 34)
    for x, y in ((360, 480), (430, 600), (340, 700), (460, 440)): p.disc(x, y, 12, "#d08a4a")
    p.poly([(600, 480), (860, 480), (830, 850), (630, 850)], "#d9e8f5"); p.poly([(622, 560), (838, 560), (814, 830), (646, 830)], "#8a4318"); p.box(618, 530, 842, 590, "#fff0d0", 26)
    p.save(name)


def eighth(p):
    write(p, 360, 600, "8", "#c22f55", FONT, 260, 380)
    p.box(652, 600, 666, 820, "#3f9a4a"); p.poly([(660, 760), (740, 690), (730, 760)], "#5fc05a")
    for a in range(0, 360, 60): p.disc(659 + 58 * math.cos(math.radians(a)), 540 + 58 * math.sin(math.radians(a)), 42, "#ffb02e")
    p.disc(659, 540, 38, "#8a4318")


SAY = {"swahili": "Habari", "malay": "Selamat", "dutch": "Hallo", "italian": "Ciao", "persian": "سلام", "turkish": "Merhaba", "turkic": "Salom", "tamil": ("வணக்கம்", SERIF),
       "hindi-urdu": ("नमस्ते", INDIC), "russian": "Привет", "greek": "Γειά σου", "albanian": "Tungjatjeta", "romanian": "Bună", "serbo-croatian": "Zdravo", "hausa": "Sannu",
       "somali": "Salaan", "quechua": "Rimay-\nkullayki", "guarani": "Mba'éi-\nchapa", "mayan": "Ma'alob\nk'iin", "berber": "ⴰⵣⵓⵍ", "kurdish": "Silav", "romani": "Lačho\ndives",
       "sami": "Bures", "catalan": "Bon dia", "celtic": "Dia duit", "yiddish": "שלום", "french-creole": "Bonjou", "english-creole": "Wah\ngwaan", "portuguese-creole": "Modi ki\nbu sta?",
       "clicks": ("ǃ ǀ ǁ ǂ", FONT), "austronesian": "Lima", "uralic": "Hei", "slavic": "Voda", "romance": "Amor", "germanic": "Haus", "tones": "mā má\nmǎ mà", "inuit": "ᐊᐃ",
       "hungarian": "Szia", "vietnamese": "Xin chào", "nepali": ("नमस्कार", INDIC), "armenian": "Բարեւ", "ukrainian": "Привіт", "afrikaans": "Goeie\ndag", "arabic-letters": "كتاب",
       "chinese-characters": ("你好", KANJI), "palms-together": ("สวัสดี", SERIF), "letter-o-dots": "Ö ö"}
ALL = {n: (lambda n, i=i, w=w: bubble(n, *(w, i) if isinstance(w, str) else (w[0], i, w[1]))) for i, (n, w) in enumerate(SAY.items())}


def many(name):
    p = Page("#4a3aa0", "#1c1450")
    for i, (t, f) in enumerate((("", FONT), ("ก", SERIF), ("Ω", FONT), ("አ", F + "FreeSerif.ttf"), ("ქ", FONT), ("ש", FONT), ("த", SERIF), ("Ж", FONT), ("あ", KANJI))):
        x, y = 200 + i % 3 * 300, 200 + i // 3 * 300; a, _, c, k = LOOK[i % 8]
        p.box(x - 130, y - 130, x + 130, y + 130, a, 36)
        if t: write(p, x, y, t, "#22164f", f, 170, 160)
        else: p.box(x - 32, y - 88, x + 32, y - 66, "#22164f"); p.box(x - 76, y - 48, x + 76, y - 26, "#22164f"); p.disc(x, y + 34, 48, "#22164f"); p.disc(x, y + 34, 26, a)  # the Korean letter hieut
    p.save(name)


ALL |= {"own-alphabet": many, "decimal-comma": tag, "new-letters": swap, "stan": sign, "named-goods": silver, "number-four": lift, "dry-lands": dry, "disney-parks": castle, "ugali": ugali, "jollof": jollof, "rice-in-leaves": leaves, "samovars": samovar, "fez": fez, "poncho": poncho, "kvass": kvass,
        "womens-day": lambda n: page(n, ("#ffb3d1", "#a0408f"), "#7a3fc0", eighth),
        "family-name-first": lambda n: card(n, "山田 花子", ("#ff9a76", "#c43f6b"), "#fffdf5", "#2b2440", KANJI, extra=lambda p: (p.box(110, 200, 170, 800, "#c22f55", 40), p.box(150, 200, 190, 800, "#fffdf5"), p.box(330, 680, 700, 700, "#d9d2c0", 8))),
        "friday-weekend": lambda n: page(n, ("#4fd0c0", "#12626e"), "#2b3a8c", weekend), "name-days": lambda n: page(n, ("#ffd23f", "#e0702a"), "#7a3fc0", names)}
if __name__ == "__main__":
    for name in sys.argv[1:] or ALL:
        ALL[name](name)
        print(name)
