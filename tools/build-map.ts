/** Turns Natural Earth shapes (public domain) into small SVG paths, so the browser needs no map library. */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { geoEqualEarth, geoPath, geoArea } from "d3-geo";
import { feature } from "topojson-client";
import { COUNTRIES, PLACES } from "../shared/countries";
import { ROOT } from "./content";

const topo = createRequire(import.meta.url)("world-atlas/countries-50m.json");
const W = 1000;
const land = (feature(topo, topo.objects.countries) as any).features.filter((f: any) => f.properties.name !== "Antarctica");
const projection = geoEqualEarth().rotate([-11, 0]).fitWidth(W, { type: "FeatureCollection", features: land } as any);
const owner = new Map<string, string>();
for (const p of PLACES) if (p.mapId) owner.set(p.mapId, p.country);
for (const c of COUNTRIES) if (c.mapId) owner.set(c.mapId, c.code);
const named: Record<string, string> = { Kosovo: "XK", Somaliland: "SO", "N. Cyprus": "CY", "Ashmore and Cartier Is.": "AU" };

const r = (n: number) => Math.round(n * 10) / 10;
/** Rounds a path and drops points closer than 0.8 units to the last one kept. */
function slim(d: string): string {
  return d
    .split("M").slice(1)
    .map((ring) => {
      const pts = ring.replace("Z", "").split("L").map((p) => p.split(",").map(Number) as [number, number]);
      const keep = [pts[0]!];
      for (const p of pts.slice(1)) if (Math.hypot(p[0] - keep.at(-1)![0], p[1] - keep.at(-1)![1]) > 0.8) keep.push(p);
      return keep.length < 3 ? "" : "M" + keep.map((p) => `${r(p[0])},${r(p[1])}`).join("L") + "Z";
    })
    .join("");
}

const path = geoPath(projection);
const shapes: { code: string | null; d: string }[] = [];
/** Where to center on a country, and whether it is too small to see without a dot. */
const spots: Record<string, { x: number; y: number; small?: true }> = {};
let height = 0;
for (const f of land) {
  const code = named[f.properties.name] ?? owner.get(f.id) ?? null;
  const d = slim(path(f) ?? "");
  if (d) shapes.push({ code, d });
  height = Math.max(height, path.bounds(f)[1][1]);
  const main = COUNTRIES.find((c) => c.code === code && (c.mapId === f.id || (!c.mapId && named[f.properties.name] === code)));
  if (main && !spots[main.code]) {
    // Center on the largest part, so France is not dragged toward French Guiana.
    const parts = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map((c: any) => ({ type: "Polygon", coordinates: c })) : [f.geometry];
    const big = parts.sort((a: any, b: any) => geoArea(b) - geoArea(a))[0];
    const [x, y] = path.centroid(big);
    spots[main.code] = { x: r(x), y: r(y), ...(path.area(f) < 12 ? { small: true as const } : {}) };
  }
}
const [tx, ty] = projection([179.2, -8.5])!;
spots.TV = { x: r(tx), y: r(ty), small: true };
const missing = COUNTRIES.filter((c) => !spots[c.code]).map((c) => c.name);
if (missing.length) throw new Error("No map position for " + missing.join(", "));
const out = JSON.stringify({ width: W, height: Math.ceil(height), shapes, spots });
writeFileSync(join(ROOT, "web/map.json"), out);
console.log(`web/map.json: ${shapes.length} shapes, ${(out.length / 1024).toFixed(0)} KB`);
