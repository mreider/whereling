"""Looks up which countries a dataset lists for something, and what Wikipedia says about each.

Needs the downloads named in content/SOURCES.md, in the folder $WHERELING_DATA:
  mdd.csv, wcvp/wcvp_names.csv, wcvp/wcvp_distribution.csv, griis.csv, mcs.txt (pdftotext -layout)
Every lookup returns {code: note}. A note that starts with "?" means the dataset itself is unsure.
"""
import csv, functools, hashlib, html, json, os, re, time, unicodedata, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(os.environ["WHERELING_DATA"])
CACHE = DATA / "cache"
CACHE.mkdir(exist_ok=True)
raw = json.loads((ROOT / "content/countries.json").read_text())
flat = lambda t: re.sub(r"[^a-z ]", "", unicodedata.normalize("NFD", t.replace("-", " ")).encode("ascii", "ignore").decode().lower()).strip()
NAME, CODE = {}, {}
for row in raw["countries"].split(";"):
    code, _, *names = row.split("|")
    NAME[code] = names[0]
    for n in names:
        CODE[flat(n)] = code
CODE |= {flat(k): v for k, v in {
    "Democratic Republic of the Congo": "CD", "Republic of the Congo": "CG", "Congo (Kinshasa)": "CD", "Congo (Brazzaville)": "CG", "Congo": "CG",
    "Burma": "MM", "Myanmar": "MM", "Cote d'Ivoire": "CI", "Korea, North": "KP", "Korea, Republic of": "KR", "Republic of Korea": "KR", "South Korea": "KR", "North Korea": "KP",
    "Turkiye": "TR", "Turkey": "TR", "East Timor": "TL", "Timor-Leste": "TL", "Macedonia": "MK", "North Macedonia": "MK", "United States": "US", "USA": "US", "Brunei Darussalam": "BN",
    "French Guiana": "FR", "Greenland": "DK", "Faroe Islands": "DK", "Svalbard and Jan Mayen": "NO", "Svalbard": "NO", "Falkland Islands": "GB", "Puerto Rico": "US", "New Caledonia": "FR",
    "Guadeloupe": "FR", "Martinique": "FR", "Reunion": "FR", "Mayotte": "FR", "French Polynesia": "FR", "Guam": "US", "Northern Mariana Islands": "US", "American Samoa": "US",
    "Bermuda": "GB", "Cayman Islands": "GB", "Gibraltar": "GB", "Aruba": "NL", "Curacao": "NL", "Hong Kong": "CN", "Macau": "CN", "Congo, Democratic Republic of the": "CD",
    "Micronesia, Federated States of": "FM", "Russian Federation": "RU", "Viet Nam": "VN", "Lao PDR": "LA", "Syrian Arab Republic": "SY", "Western Sahara": "", "Vatican": "VA"}.items()}


def country(name):
    return CODE.get(flat(name))


def get(url):
    """Fetches once, then reads from the cache."""
    f = CACHE / (re.sub(r"[^A-Za-z0-9]+", "_", url)[-180:])
    if not f.exists():
        for wait in (2, 6, 15, 0):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "research-script/1.0"})
                f.write_bytes(urllib.request.urlopen(req, timeout=40).read())
                time.sleep(0.15)
                break
            except urllib.error.HTTPError as e:
                if e.code == 404 or not wait:
                    raise
                time.sleep(wait)
    return f.read_text()


# ---- GBIF, only records with an open license
OWNER = {"GF": "FR", "GP": "FR", "MQ": "FR", "RE": "FR", "YT": "FR", "NC": "FR", "GL": "DK", "FO": "DK", "SJ": "NO", "AX": "FI", "PR": "US", "VI": "US", "GU": "US", "HK": "CN", "MO": "CN", "FK": "GB", "KY": "GB", "BM": "GB", "GI": "GB", "AW": "NL", "CW": "NL", "BQ": "NL"}


def gbif(*names, least=10):
    """Countries where a species was recorded at least ten times since 1980. A sighting can be a lost or escaped animal, so list by hand what counts."""
    out = {}
    for n in names:
        key = json.loads(get("https://api.gbif.org/v1/species/match?name=" + urllib.parse.quote(n)))["usageKey"]
        r = json.loads(get(f"https://api.gbif.org/v1/occurrence/search?taxonKey={key}&limit=0&facet=country&facetLimit=200&year=1980,2026&license=CC0_1_0&license=CC_BY_4_0"
                           "&basisOfRecord=HUMAN_OBSERVATION&basisOfRecord=PRESERVED_SPECIMEN&occurrenceStatus=PRESENT"))
        for c in r["facets"][0]["counts"] if r["facets"] else []:
            code = OWNER.get(c["name"], c["name"])
            if code in NAME:
                out[code] = out.get(code, 0) + c["count"]
    return {c: "" for c, n in out.items() if n >= least}


# ---- Mammal Diversity Database
@functools.cache
def mammals():
    return list(csv.DictReader(open(DATA / "mdd.csv", encoding="utf-8")))


def mdd(*names):
    """Species as Genus_species, or a family or genus."""
    out = {}
    hits = [m for m in mammals() if (m["sciName"] in names or m["genus"] in names or m["family"] in names) and m["extinct"] != "1"]
    assert hits, names
    for m in hits:
        for part in filter(None, m["countryDistribution"].split("|")):
            code = country(part.rstrip("?"))
            if code is None:
                print("  unknown place:", part)
            if not code:
                continue
            unsure = part.endswith("?")
            if not unsure or code not in out:
                out[code] = ("? " if unsure else "") + (part if NAME[code] != part.rstrip("?") else "")
    return out


# ---- Kew World Checklist of Vascular Plants
REGION = {}
def _regions():
    r = {
        "US": "ALA ARI ARK ASK CAL COL CNT DEL WDC FLA GEO IDA ILL INI IOW KAN KTY LOU MAI MRY MAS MIC MIN MSI MSO MNT NEB NEV NWH NWJ NWM NWY NCA NDA OHI OKL ORE PEN RHO SCA SDA TEN TEX UTA VER VRG WAS WVA WIS WYO HAW PUE MRN",
        "CA": "ABT BRC LAB MAN NBR NFL NSC NUN NWT ONT PEI QUE SAS YUK", "MX": "MXC MXE MXG MXI MXN MXS MXT",
        "RU": "BLR_ KAM KHA KRA RUC RUE RUN RUS RUW WSB CTA IRK BRY YAK MAG AMU PRM SAK KUR TVA ALT NCS",
        "CN": "CHC CHH CHI CHM CHN CHQ CHS CHT CHX", "AU": "NSW NTA QLD SOA TAS VIC WAU LHN NFK CKI XMS", "BR": "BZC BZE BZL BZN BZS",
        "AR": "AGE AGS AGW", "CL": "CLC CLN CLS JNF EAS", "ZA": "CPP NAT OFS TVL", "ID": "JAW LSI MOL NWG_ SUL SUM", "ES": "SPA BAL CNY", "PT": "POR AZO MDR",
        "FR": "FRA COR FRG GNL_ REU MRQ TUA SCI NWC WAL MRTQ GUAD", "IT": "ITA SAR SIC", "GR": "GRC KRI EAI", "GB": "GRB BER CAY FAL TCI", "DK": "DEN FOR GNL", "NO": "NOR SVA",
        "JP": "JAP NNS OGA", "TR": "TUR TUE", "EC": "ECU GAL", "IN": "IND ASS WHM AND NCB LDV", "MY": "MLY", "NZ": "NZN NZS CTM KER", "UA": "UKR KRY", "GQ": "EQG", "YE": "YEM SOC"}
    for code, areas in r.items():
        for a in areas.split():
            REGION[a.rstrip("_")] = code
_regions()
for k in ("NWG", "BLR"):
    REGION.pop(k, None)
AREA = {"NW. Balkan Pen.": ["?HR", "?SI", "?BA", "?RS", "?ME", "?XK", "?MK"], "Venezuelan Antilles": ["VE"], "Southwest Caribbean": ["CO"], "Netherlands Antilles": ["NL"], "Rodrigues": ["MU"], "Aldabra": ["SC"], "New Guinea": ["PG", "?ID"], "Borneo": ["?ID", "?MY", "?BN"], "Baltic States": ["?EE", "?LV", "?LT"], "Czechoslovakia": ["?CZ", "?SK"], "Czechia-Slovakia": ["?CZ", "?SK"],
        "Northwest Balkan Pen.": ["?HR", "?SI", "?BA", "?RS", "?ME", "?XK", "?MK"], "Yugoslavia": ["?HR", "?SI", "?BA", "?RS", "?ME", "?MK"], "Lebanon-Syria": ["?LB", "?SY"], "Palestine": ["?IL", "?PS", "?JO"],
        "Transcaucasus": ["?GE", "?AM", "?AZ"], "Korea": ["?KR", "?KP"], "Sudan-South Sudan": ["?SD", "?SS"], "Gulf States": ["?AE", "?QA", "?BH"], "Gulf of Guinea Is.": ["?ST", "?GQ"], "Cabinda": ["AO"],
        "Lesser Sunda Is.": ["?ID", "?TL"], "Leeward Is.": ["?AG", "?KN"], "Windward Is.": ["?DM", "?LC", "?VC", "?GD"], "Caprivi Strip": ["NA"], "Austria": ["AT"], "Belgium": ["BE"], "Ireland": ["IE"], "Trinidad-Tobago": ["TT"],
        "Congo": ["CG"], "Zaire": ["CD"], "DR Congo": ["CD"], "Yemen": ["YE"], "Malaya": ["MY"], "Philippines": ["PH"], "Marianas": ["US"], "Swaziland": ["SZ"], "Ivory Coast": ["CI"], "Great Britain": ["GB"], "Northern Ireland": ["GB"],
        "Comoros": ["KM"], "Mozambique Channel I": [], "Sinai": ["EG"], "Afghanistan": ["AF"], "West Himalaya": ["IN"], "East Himalaya": ["?IN", "?BT"], "Assam": ["IN"], "Tibet": ["CN"], "Taiwan": ["TW"], "Society Is.": ["FR"], "Bismarck Archipelago": ["PG"],
        "Santa Cruz Is.": ["SB"], "Caroline Is.": ["FM"], "Guinea-Bissau": ["GW"], "Kirgizstan": ["KG"], "Tadzhikistan": ["TJ"], "Turkmenistan": ["TM"], "Turkey-in-Europe": ["TR"], "Central European Rus": ["RU"], "Krym": ["UA"]}


@functools.cache
def _plants():
    names, areas = {}, {}
    with open(DATA / "wcvp/wcvp_names.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="|", quoting=csv.QUOTE_NONE):
            if r["taxon_status"] == "Accepted":
                names.setdefault(r["taxon_name"], []).append(r["plant_name_id"])
                if r["taxon_rank"] == "Species":
                    names.setdefault("genus " + r["genus"], []).append(r["plant_name_id"])
    with open(DATA / "wcvp/wcvp_distribution.csv", encoding="utf-8") as f:
        next(f)
        for line in f:
            p = line.rstrip("\n").split("|")
            if p[8] == "0" and p[9] == "0":
                areas.setdefault(p[1], []).append((p[6], p[7], p[10] == "1"))
    return names, areas


def wcvp(*taxa):
    """Native range. The note lists the botanical areas, for countries split into several."""
    names, areas = _plants()
    out = {}
    for t in taxa:
        assert t in names, t
        for pid in names[t]:
            for code3, area, doubt in areas.get(pid, []):
                if code3 in REGION:
                    codes, note = [REGION[code3]], area
                else:
                    found = AREA.get(area) or ([country(area)] if country(area) else None)
                    if found is None:
                        print("  unknown area:", code3, area)
                        continue
                    codes, note = found, ""
                for c in codes:
                    unsure = c.startswith("?") or doubt
                    c = c.lstrip("?")
                    if unsure and c not in out:
                        out[c] = "? listed together as " + area if not doubt else "? doubtful"
                    elif not unsure:
                        old = "" if out.get(c, "").startswith("?") else out.get(c, "")
                        out[c] = ", ".join(sorted(set(filter(None, old.split(", ") + [note]))))
    return out


# ---- GRIIS invasive species register
@functools.cache
def _griis():
    by = {}
    for r in csv.DictReader(open(DATA / "griis.csv", encoding="utf-8")):
        by.setdefault(r["species"], []).append(r)
    return by


def griis(*names):
    out = {}
    for n in names:
        assert n in _griis(), n
        for r in _griis()[n]:
            code = r["countryCode_alpha2"] if r["countryCode_alpha2"] in NAME else country(r["country"])
            if not code:
                continue
            bad = r["isInvasive"].upper() in ("INVASIVE", "TRUE", "YES")
            place = r["country"] if r["countryCode_alpha2"] not in NAME else ""
            if r["establishmentMeans"].upper() not in ("ALIEN", "INTRODUCED") or r["occurrenceStatus"].upper() != "PRESENT":
                continue
            if bad:
                out[code] = "" if not place else place if out.get(code, "?").startswith("?") else out[code]
            else:
                out.setdefault(code, "? listed as alien, not as invasive")
    return out


# ---- Paleobiology Database
def pbdb(name, extra=""):
    q = "https://paleobiodb.org/data1.2/occs/list.json?" + urllib.parse.urlencode({"base_name": name, "show": "loc,strat,ident", "limit": "9000"}) + extra
    out = {}
    for r in json.loads(get(q))["records"]:
        code = r.get("cc2", "")
        code = {"UK": "GB", "GL": "DK", "SJ": "NO"}.get(code, code)
        if code not in NAME:
            continue
        sure = not re.search(r"\?|\bcf\.|\baff\.|\"", r.get("idn", r["tna"]))
        e = out.setdefault(code, {"n": 0, "at": {}})
        if sure:
            e["n"] += 1
            place = " / ".join(filter(None, [r.get("stp"), r.get("sfm")]))
            e["at"][place] = e["at"].get(place, 0) + 1
    return {c: (f"{e['n']} finds: " + "; ".join(sorted(e["at"], key=lambda p: -e["at"][p])[:3])) if e["n"] else "? only doubtful finds" for c, e in out.items()}


# ---- USGS Mineral Commodity Summaries
@functools.cache
def _mcs():
    return (DATA / "mcs.txt").read_text()


def mcs(title):
    """The table of world production for one commodity. Returns it whole, to be read by a person."""
    pages = [p for p in _mcs().split("\f") if re.search(rf"^\s*{re.escape(title)}\s*$", p[:400], re.M)]
    text = "\n".join(pages)
    at = re.search(r"^\s*World .{0,90}(Production|Capacity).*", text, re.M)
    return re.sub(r"\n\s*\n+", "\n", text[at.start():at.start() + 4200]) if at else ""


OTHER_NAMES = {"Burma": "MM", "Congo (Kinshasa)": "CD", "Korea, North": "KP", "Korea, Republic of": "KR", "Greenland": "DK", "New Caledonia": "FR", "Côte d’Ivoire": "CI", "Turkey": "TR", "Czechia": "CZ"}


def mcs_rows(title):
    """{code: the row} for countries with any production in the table. Rows that are all dashes are left out."""
    table = mcs(title)
    table = table[: table.find("World total")]
    out, last = {}, None
    for line in table.split("\n")[1:]:
        m = re.match(r"\s{0,2}([A-Z][A-Za-zéô’'(), ]*?)(?:, (?:crude|ulexite|boric|compounds|datolite|refined)[a-z ]*|\d{1,2})?(?:\s{2,}(.*)|$)", line)
        # a small raised "e" for "estimated" can stick to the name: Russiae
        code = m and next(filter(None, (OTHER_NAMES.get(n) or country(n) for n in (m[1].strip(), re.sub("e$", "", m[1].strip())))), None)
        if code:
            last = code
            out[code] = (m[2] or "").strip()
        elif last and re.match(r"\s{8,}[\d,\u2014W ]", line):
            out[last] += " | " + line.strip()
    return {c: re.sub(r"\s{2,}", "  ", v) for c, v in out.items() if re.search(r"[1-9W]|NA\s+NA", re.split(r"\s{12,}", v)[0])}


# ---- Wikipedia, to check each country against
WHERE = re.compile(r"distribut|range|habitat|occurrence|where|location|deposit|producti|geograph|introduc|invasi|coloni|breeding|discover|fossil|paleobio|localit|mining|source|populat|countr|spread|native|taxonomy|status|histor|cultiv|ecolog", re.I)
GONE = re.compile(r"extinct|extirpat|formerly|former |once |used to|disappear|no longer|last seen|wiped out|historical|introduced|reintroduced|vagrant|captiv|zoo|not found|absent|exterminat|possibly|uncertain|doubt|unconfirmed", re.I)


def prefetch(titles):
    """Wikipedia allows few requests a minute, but up to 50 pages in each. Saves them for wiki()."""
    store = CACHE / "pages.json"
    pages = json.loads(store.read_text()) if store.exists() else {}
    left = [t for t in dict.fromkeys(titles) if t not in pages]
    while left:
        q = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "format": "json", "formatversion": 2, "redirects": 1, "titles": "|".join(left[:20])})
        try:
            data = json.loads(urllib.request.urlopen(urllib.request.Request(q, headers={"User-Agent": "research-script/1.0"}), timeout=60).read())["query"]
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(int(e.headers.get("retry-after") or 30) + 2)
            continue
        moved = {}
        for m in data.get("normalized", []) + data.get("redirects", []):
            moved[m["from"]] = m["to"]
        got = {p["title"]: p["revisions"][0]["slots"]["main"]["content"] for p in data["pages"] if "revisions" in p}
        gone = {p["title"] for p in data["pages"] if p.get("missing")}
        for t in left[:20]:
            to = t
            while to in moved:
                to = moved[to]
            if to in got:
                pages[t] = [to, plain(got[to])]
            elif to in gone:
                print("  no such page:", t)
                pages[t] = [to, ""]
        store.write_text(json.dumps(pages))
        left = [t for t in left if t not in pages]
        time.sleep(4)


def plain(t):
    """Wiki markup to text. Headings stay, and so do table cells and simple values such as {{cvt|5|kg}}."""
    t = re.sub(r"<!--.*?-->", "", t, flags=re.S)
    t = re.sub(r"<ref[^>/]*/>|<ref.*?</ref>", "", t, flags=re.S)
    t = re.sub(r"\{\{(?:cvt|convert)\|([^|{}]+)\|(?:(?:to|-|–|and|by)\|([^|{}]+)\|)?([^|{}]+)[^{}]*\}\}", lambda m: f"{m[1]}{'–' + m[2] if m[2] else ''} {m[3]}", t, flags=re.I)
    t = re.sub(r"\{\{(?:lang|langx|transl|nowrap|small|flag|flagicon|flagcountry|ill|extinct)\|([^{}]*)\}\}", lambda m: m[1].split("|")[-1] if "lang" in m[0][:6].lower() else m[1].split("|")[0], t, flags=re.I)
    for _ in range(8):
        t, n = re.subn(r"\{\{[^{}]*\}\}", "", t)
        if not n:
            break
    t = re.sub(r"\[\[(?:File|Image|Category):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "", t)
    t = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", t)
    t = re.sub(r"\[https?://\S+ ?([^\]]*)\]", r"\1", t)
    t = re.sub(r"'{2,}|<[^>]+>", "", t)
    return html.unescape(re.sub(r"^\s*[|!][-}]?.{0,3}$|^[|!]", "", t, flags=re.M)).replace("\xa0", " ").strip()


@functools.cache
def _pages(changed):
    return json.loads((CACHE / "pages.json").read_text())


def wiki(title):
    store = CACHE / "pages.json"
    if not store.exists() or title not in _pages(store.stat().st_mtime_ns):
        prefetch([title])
    name, text = _pages(store.stat().st_mtime_ns)[title]
    assert text, title
    return name, text


NAMES = {c: [n for n in {NAME[c], *[k for k in ()]}] for c in NAME}
for row in raw["countries"].split(";"):
    code, _, *names = row.split("|")
    NAMES[code] = [n for n in names if len(n) > 3 or n in ("UK", "USA")]
NAMES["US"] += ["United States", "Alaska", "California", "Texas", "Arizona", "Florida", "Montana", "Hawaii"]
NAMES["DK"] += ["Greenland", "Faroe"]
NAMES["GB"] += ["Britain", "England", "Scotland", "Wales", "Falkland"]
NAMES["CZ"] += ["Czech"]
NAMES["CN"] += ["Tibet", "Yunnan"]


def mentions(text):
    """Remembers the slow search below, by the text it was given."""
    f = CACHE / ("mentions_" + hashlib.md5((repr(sorted(NAMES.items())) + text).encode()).hexdigest() + ".json")
    if not f.exists():
        tmp = f.with_suffix(f".{os.getpid()}")
        tmp.write_text(json.dumps(find_mentions(text)))
        tmp.rename(f)
    return json.loads(f.read_text())


def find_mentions(text):
    """For each country, the sentences in the lead and the sections about places that name it."""
    parts = re.split(r"\n(=+ ?.+? ?=+) *\n", "\n" + text)
    keep = [parts[0]]
    for i in range(1, len(parts), 2):
        if WHERE.search(parts[i]):
            keep.append(parts[i + 1])
    out = {}
    for s in re.split(r"(?<=[.;])\s+|\n+", "\n".join(keep)):
        for code, names in NAMES.items():
            if any(re.search(rf"\b{re.escape(n)}\b", s) for n in names):
                if code == "GE" and re.search(r"South Carolina|Alabama|Florida", s) or code == "GN" and re.search(r"New Guinea|Papua|Equatorial|Bissau", s) and not re.search(r"(?<!New )(?<!Equatorial )Guinea(?!-Bissau)", s):
                    continue
                if code == "MX" and "New Mexico" in s and not re.search(r"(?<!New )Mexico", s) or code == "CD" and "Republic of the Congo" in s and "Democratic" not in s and "DRC" not in s:
                    continue
                out.setdefault(code, []).append(s.strip())
    return out


@functools.cache
def _shapes():
    """{country name: rings} from the Natural Earth shapes that the game map uses too."""
    topo = json.loads((ROOT / "node_modules/world-atlas/countries-10m.json").read_text())
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    out = {}
    for g in topo["objects"]["countries"]["geometries"]:
        polys = g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]]
        rings = [[p for i in ring for p in (arcs[i] if i >= 0 else arcs[~i][::-1])] for poly in polys for ring in poly]
        out[g["properties"]["name"]] = rings
    return out



MAP_NAMES = {"Dem. Rep. Congo": "CD", "United States of America": "US", "W. Sahara": "MA", "Bosnia and Herz.": "BA", "Central African Rep.": "CF", "S. Sudan": "SS", "eSwatini": "SZ"}


def line(spec):
    """Countries whose land a straight line on the map crosses. spec is "lat 23.436" or "lon 0". Small gaps under 2 km are marked unsure."""
    axis, at = spec.split()
    k, at, out = (1 if axis == "lat" else 0), float(at), {}
    for country, rings in _shapes().items():
        cuts = []
        for ring in rings:
            for a, b in zip(ring, ring[1:]):
                if (a[k] < at) != (b[k] < at) and abs(a[0] - b[0]) < 180:
                    cuts.append(a[1 - k] + (at - a[k]) / (b[k] - a[k]) * (b[1 - k] - a[1 - k]))
        cuts.sort()
        long = sum(b - a for a, b in zip(cuts[::2], cuts[1::2]))
        code = MAP_NAMES.get(country) or CODE.get(flat(country))
        if long and not code:
            print("   ?", country, long)
        if long and (country != "W. Sahara" or "MA" not in out):
            out[code] = ("? " if long < 0.1 else "") + f"The line crosses {long:.2f} degrees of land in {country}"
    return out
