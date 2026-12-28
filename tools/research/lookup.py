#!/usr/bin/env python3
"""Gather leads for a specimen record. These are leads, not answers.

  lookup.py fossils "Mammuthus primigenius"      countries in the Paleobiology Database
  lookup.py records "Fratercula arctica"         GBIF record counts, CC0 and CC BY only
  lookup.py invaders griis.csv "Rhinella marina" countries in the GRIIS compendium
  lookup.py plants wcvp_dir Adansonia            Kew regions, marking introduced and doubtful

Observation counts include zoo animals, strays, garden plants and museum labels
that are simply wrong, so every country still needs a person or paper behind it.
"""
import collections, csv, json, sys, urllib.parse, urllib.request

AGENT = {"User-Agent": "research-script/1.0"}


def get(url, **query):
    if query:
        url += "?" + urllib.parse.urlencode(query, doseq=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90) as r:
        return json.load(r)


def show(counts):
    for name, n in counts:
        print(f"{n:>8}  {name}")


def fossils(name):
    rows = get("https://paleobiodb.org/data1.2/occs/list.json", base_name=name, show="loc")["records"]
    show(collections.Counter(r.get("cc2") for r in rows).most_common())


def records(name):
    key = get("https://api.gbif.org/v1/species/match", name=name)["usageKey"]
    r = get("https://api.gbif.org/v1/occurrence/search", taxonKey=key, limit=0, facet="country", facetLimit=250,
            license=["CC0_1_0", "CC_BY_4_0"])
    show((c["name"], c["count"]) for c in r["facets"][0]["counts"])


def invaders(path, name):
    with open(path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["species"] == name:
                print(r["countryCode_alpha2"], r["country"], r["establishmentMeans"], r["isInvasive"], sep="\t")


def plants(folder, name):
    def rows(file):
        with open(f"{folder}/{file}", encoding="utf-8") as f:
            yield from csv.DictReader(f, delimiter="|", quoting=csv.QUOTE_NONE)
    ids = {r["plant_name_id"]: r["taxon_name"] for r in rows("wcvp_names.csv")
           if r["taxon_status"] == "Accepted" and (r["taxon_name"] + " ").startswith(name + " ")}
    for r in rows("wcvp_distribution.csv"):
        if r["plant_name_id"] in ids:
            flags = [k for k in ("introduced", "extinct", "location_doubtful") if r[k] == "1"]
            print(ids[r["plant_name_id"]], r["area"], *flags, sep="\t")


if __name__ == "__main__":
    jobs = {f.__name__: f for f in (fossils, records, invaders, plants)}
    if len(sys.argv) < 3 or sys.argv[1] not in jobs:
        sys.exit(__doc__)
    jobs[sys.argv[1]](*sys.argv[2:])
