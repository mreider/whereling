"""Turns tools/research/records/*.txt into records in content/specimens.

  WHERELING_DATA=<folder> python3 tools/research/build.py animals [id ...] [--show]

--show prints the passage behind every sentence, to read and compare.

A record looks like this:
  @ id | Name | Scientific name | Question | Tag
  rule: what counts
  data: mdd Panthera_onca          (or gbif, wcvp, griis, pbdb, mcs, or line lat 23.436; several names split by commas)
  wiki: Jaguar, Another page
  1: BR MX                         level, then countries, and a {proof} if the text is not plain
  3: AR = why {proof}
  2: *                             every other country the dataset lists
  disputed: SV = why {proof}
  out: UY = why {proof}
  story: text {proof}
  fact: text {proof}
  alt: what the picture shows
  sightings: Vulpes vulpes         places with GBIF sightings that nothing else lists become disputed
  all: yes                         also count what GRIIS lists as alien but not as invasive
A proof is a pattern that must be found in the sources, so nothing is written from memory alone.
Several proofs are split by " ++ ". The picture credit comes from content/pictures.json.
"""
import json, re, sys
from pathlib import Path
import lookup as L

HERE = Path(__file__).parent
PICS = json.loads((L.ROOT / "content/pictures.json").read_text()) if (L.ROOT / "content/pictures.json").exists() else {}
DATASETS = {
    "mdd": ("Mammal Diversity Database 2.5", "https://zenodo.org/records/21654811", "CC BY 4.0", "The mammal database marks this country as possible, not certain."),
    "gbif": ("GBIF sightings with an open license", "https://www.gbif.org/species/search?q=", "CC0 and CC BY 4.0", "It has been seen here, but it may have been a lost or escaped one."),
    "wcvp": ("Kew World Checklist of Vascular Plants, June 2026", "https://sftp.kew.org/pub/data-repositories/WCVP/", "CC BY", ""),
    "griis": ("GRIIS Country Compendium 1.0 (IUCN SSC Invasive Species Specialist Group)", "https://zenodo.org/records/6348164", "CC BY 4.0", "A register lists it, but we could not confirm it living wild here."),
    "pbdb": ("Paleobiology Database", "https://paleobiodb.org/classic/basicTaxonInfo?taxon_name=", "CC BY 4.0", "Only doubtful fossils are on record."),
    "mcs": ("USGS Mineral Commodity Summaries 2026", "https://pubs.usgs.gov/periodicals/mcs2026/mcs2026.pdf", "Public domain", ""),
    "line": ("Natural Earth country shapes", "https://www.naturalearthdata.com/", "Public domain", "The line only touches this country, or misses it by very little."),
}
PLACE = re.compile(r"native|found|occur|inhabit|range|live|distribut|population|present|extend|introduc|establish|coloni|breed|nest|feral|wild|widespread|spread|invasive|mine|deposit|produc|fossil|specimen|remain|record|discover|species|\*", re.I)
wrong = []
SHOW = "--show" in sys.argv


def read(path):
    rec = None
    for line in path.read_text().splitlines():
        if line.startswith("@ "):
            if rec:
                yield rec
            rec = {"head": [x.strip() for x in line[2:].split("|")], "rows": []}
        elif line.strip() and not line.startswith("#"):
            key, _, val = line.partition(":")
            if key in ("1", "2", "3", "4", "disputed", "out"):
                rec["rows"].append((key, val.strip()))
            else:
                rec[key] = val.strip()
    if rec:
        yield rec


def build(wing, r):
    id, name, sci, question, tag = r["head"]
    say = lambda m: wrong.append(f"{id}: {m}")
    kind, _, names = r.get("data", "").partition(" ")
    names = [n.strip().replace("_", " ") if kind != "mdd" else n.strip() for n in names.split(",") if n.strip()]
    if kind == "mcs":
        table = L.mcs(names[0])
        if not table:
            say("no table " + names[0])
        data = {c: "" for c in L.mcs_rows(names[0])}
    elif kind == "pbdb":
        data, table = {}, ""
        for n in names:
            for c, v in L.pbdb(n).items():
                if c not in data or data[c].startswith("?"):
                    data[c] = v
    else:
        data, table = (getattr(L, kind)(*names) if kind else {}), ""
    if r.get("all"):  # GRIIS lists alien species that live wild, so its plain "alien" entries may count too
        data = {c: v if not v.startswith("?") else "" for c, v in data.items()}
    pages = [L.wiki(t.strip()) for t in r.get("wiki", "").split(",") if t.strip()]
    texts = [("w%d" % (i + 1), re.sub(r"\s+", " ", t)) for i, (_, t) in enumerate(pages)]
    seen = [L.mentions(t) for _, t in pages]
    notes = re.sub(r"\s+", " ", table + " " + " ".join(data.values()))

    def proven(text):
        """Splits "text {proof}" and returns the text and the sources that hold the proof."""
        m = re.match(r"(.*?)\s*\{(.*)\}$", text)
        if m and m[2] == "data":
            return m[1], [kind]
        if not m:
            return text, None
        src = []
        for p in m[2].split(" ++ "):
            hits = [i for i, t in texts if re.search(p, t, re.I)] + ([kind] if notes.strip() and re.search(p, notes, re.I) else [])
            if not hits:
                say(f"no proof of {p!r}")
            if SHOW and hits:
                t = next((t for i, t in texts if i in hits), notes)
                m2 = re.search(p, t, re.I)
                print(f"   {text.split(' {')[0][:90]!r}\n      <- ...{t[max(0, m2.start() - 130):m2.end() + 130]}...")
            src += hits[:1]
        return m[1], list(dict.fromkeys(src))

    def cite(code, extra, strict=True):
        src = [kind] if code in data and not data[code].startswith("?") else []
        for i, s in enumerate(seen):
            if any(PLACE.search(x) and (wing in ("gone", "invaders") or not L.GONE.search(x)) for x in s.get(code, [])):
                src.append("w%d" % (i + 1))
        src = list(dict.fromkeys(src + (extra or [])))
        if strict and not src:
            say(f"no source for {code}")
        return src

    lists, used = {"countries": [], "disputed": [], "ruledOut": []}, set()
    rest = None
    for key, val in r["rows"]:
        codes, _, why = val.partition(" = ")
        text, src = proven(why) if why else ("", None)
        if "{" in codes:
            codes, src = proven(codes)
        for code in codes.split():
            if code == "*":
                rest = {"level": int(key)} | ({"why": text or "A world register of invaders lists it as living wild here."} if text or key in "34" and kind == "griis" else {})
                continue
            if code not in L.NAME:
                say("unknown code " + code)
                continue
            if code in used:
                say(code + " is listed twice")
            used.add(code)
            if key in "1234":
                if data.get(code, "?").startswith("?") and code not in str([s.keys() for s in seen]) and not src:
                    say(f"{code} is in no source")
                e = {"code": code, "level": int(key)}
                if not text and key in "34" and kind == "griis":
                    text = "A world register of invaders lists it as living wild here."
                if text:
                    e["why"] = text.replace("%n", L.NAME[code]).replace("%d", data.get(code, "").lstrip("? "))
                lists["countries"].append(e | {"sources": cite(code, src)})
            else:
                if not text:
                    say(f"{code} needs a reason")
                lists["disputed" if key == "disputed" else "ruledOut"].append({"code": code, "why": text, "sources": src or cite(code, None, key == "out")})
    for code, note in data.items():
        if code in used:
            continue
        if note.startswith("?"):
            why = DATASETS[kind][3]
            if kind == "wcvp" and note.startswith("?"):
                why = "Kew marks this one as doubtful." if "doubt" in note else "Kew lists this place together with a neighbor, so we cannot tell."
            lists["disputed"].append({"code": code, "why": why, "sources": [kind]})
        elif rest:
            own = {"level": 4, "why": f"It has spread to {note}, which is part of {L.NAME[code]}."} if kind == "griis" and note else {}
            lists["countries"].append({"code": code} | rest | own | {"sources": cite(code, None)})
        else:
            lists["disputed"].append({"code": code, "why": DATASETS[kind][3] or "Listed in one source, but we could not confirm it.", "sources": [kind]})
    seen_at = L.gbif(*[n.strip() for n in r["sightings"].split(",")]) if r.get("sightings") else {}
    for code in seen_at:
        if code not in used and code not in data:
            lists["disputed"].append({"code": code, "why": DATASETS["gbif"][3], "sources": ["gbif"]})
    lists["countries"].sort(key=lambda c: c["level"])
    story, _ = proven(r["story"])
    fact, src = proven(r["fact"])
    if not src:
        say("the fact has no proof")
    sources = []
    cited = {s for l in lists.values() for c in l for s in c["sources"]} | set(src or [])
    for k, n in ((kind, names[:1]), ("gbif", [r.get("sightings", "").split(",")[0].strip()] if kind != "gbif" else [])):
        if k in cited and n:
            t, u, lic, _ = DATASETS[k]
            sources.append({"id": k, "title": t, "url": u + (n[0].replace(" ", "%20") if k in ("pbdb", "gbif") else ""), "license": lic})
    for i, (t, _) in enumerate(pages):
        if "w%d" % (i + 1) in cited:
            sources.append({"id": "w%d" % (i + 1), "title": "Wikipedia: " + t, "url": "https://en.wikipedia.org/wiki/" + L.urllib.parse.quote(t.replace(" ", "_")), "license": "CC BY-SA 4.0 (facts only, no text copied)"})
    pic = PICS.get(id, {"credit": "Original", "license": "Original"})
    out = {"id": id, "specimen": r.get("specimen", id), "wing": wing, "name": name} | ({"scientific": sci} if sci else {}) | {
        "question": question, "tag": tag, "rule": r["rule"], **lists, "story": story, "fact": {"text": fact, "source": (src or ["w1"])[0]}, "sources": sources,
        "image": {"file": id, "alt": r["alt"], **{k: pic[k] for k in ("credit", "license", "url") if k in pic}}, "review": "draft"}
    for t in [question, r["rule"], story, fact, *[c.get("why", "") for l in lists.values() for c in l]]:
        if re.search("[\u2013\u2014]", t):
            say("has a long dash: " + t[:50])
    if len(tag) > 30 or not re.search(" counts?$", tag):
        say("tag must say what counts, in 30 letters or fewer")
    (L.ROOT / f"content/specimens/{wing}/{id}.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
    n = [sum(c["level"] == k for c in lists["countries"]) for k in (1, 2, 3, 4)]
    print(f"{id}: {n} disputed {' '.join(c['code'] for c in lists['disputed'])}")


if __name__ == "__main__":
    wing, *only = [a for a in sys.argv[1:] if a != "--show"]
    for r in read(HERE / f"records/{wing}.txt"):
        if not only or r["head"][0] in only:
            try:
                build(wing, r)
            except (AssertionError, KeyError) as e:
                wrong.append(f"{r['head'][0]}: failed on {e!r}")
    print("\n".join(["", *wrong]) if wrong else "\nAll proven.")
    sys.exit(bool(wrong))
