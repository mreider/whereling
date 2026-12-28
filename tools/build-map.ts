/** Turns Natural Earth shapes (public domain) into a grid of colored blocks, so the browser needs no map library. */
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
/** Map units per block. The whole world is 400 blocks wide. */
const CELL = 2.5;
const path = geoPath(projection);
/** Where a country is, whether it needs a ring to be seen, and the box around its largest part. */
const spots: Record<string, { x: number; y: number; small?: true; box: number[] }> = {};
const area = (ring: number[][]) => ring.reduce((t, [x, y], i) => t + x! * ring[(i + 1) % ring.length]![1]! - ring[(i + 1) % ring.length]![0]! * y!, 0) / 2;
const shapes = land.map((f: any) => {
  const code: string = named[f.properties.name] ?? owner.get(f.id) ?? "";
  const rings = (path(f) ?? "").split("M").slice(1).map((ring) => ring.replace("Z", "").split("L").map((p) => p.split(",").map(Number)));
  const main = COUNTRIES.find((c) => c.code === code && (c.mapId === f.id || (!c.mapId && named[f.properties.name] === code)));
  if (main && rings.length) {
    // The largest part, so France is not framed with French Guiana.
    const big = [...rings].sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]!;
    const xs = big.map((p) => p[0]!), ys = big.map((p) => p[1]!);
    const parts = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map((c: any) => ({ type: "Polygon", coordinates: c })) : [f.geometry];
    const [x, y] = path.centroid(parts.sort((a: any, b: any) => geoArea(b) - geoArea(a))[0]);
    spots[code] = { x: r(x), y: r(y), ...(path.area(f) < 30 ? { small: true as const } : {}), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(r) };
  }
  return { code, rings };
});
const [tx, ty] = projection([179.2, -8.5])!;
spots.TV = { x: r(tx), y: r(ty), small: true, box: [r(tx), r(ty), r(tx), r(ty)] };
const missing = COUNTRIES.filter((c) => !spots[c.code]).map((c) => c.name);
if (missing.length) throw new Error("No map position for " + missing.join(", "));

const height = Math.ceil(Math.max(...shapes.flatMap((s: any) => s.rings.flatMap((ring: number[][]) => ring.map((p) => p[1]!)))) / CELL) * CELL;
const cols = W / CELL, rows = height / CELL;
const codes = ["", "?", ...COUNTRIES.map((c) => c.code)];
const grid = new Uint8Array(cols * rows);
for (const { code, rings } of shapes) {
  const id = code ? codes.indexOf(code) : 1;
  for (let y = 0; y < rows; y++) {
    const cy = (y + 0.5) * CELL;
    // Even-odd scan line across every ring, so lakes and enclaves stay out.
    const cuts: number[] = [];
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i]!, [bx, by] = ring[(i + 1) % ring.length]!;
        if (ay! > cy !== by! > cy) cuts.push(ax! + ((cy - ay!) / (by! - ay!)) * (bx! - ax!));
      }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2)
      for (let x = Math.max(0, Math.ceil(cuts[i]! / CELL - 0.5)); (x + 0.5) * CELL < cuts[i + 1]! && x < cols; x++) grid[y * cols + x] = id;
  }
}
// Every country gets at least one block.
for (const [code, s] of Object.entries(spots)) {
  const id = codes.indexOf(code);
  if (!grid.includes(id)) grid[Math.min(rows - 1, Math.floor(s.y / CELL)) * cols + Math.floor(s.x / CELL)] = id;
}
const lost = COUNTRIES.filter((c) => !grid.includes(codes.indexOf(c.code)));
if (lost.length) throw new Error("No block for " + lost.map((c) => c.name).join(", "));

// Runs of the same block: length, then which country.
const runs: number[] = [];
for (let i = 0; i < grid.length; ) {
  let n = 1;
  while (i + n < grid.length && grid[i + n] === grid[i]) n++;
  runs.push(n, grid[i]!);
  i += n;
}
const out = JSON.stringify({ width: W, height, cell: CELL, codes, runs, spots });
writeFileSync(join(ROOT, "web/map.json"), out);
console.log(`web/map.json: ${cols} by ${rows} blocks, ${(out.length / 1024).toFixed(0)} KB`);
