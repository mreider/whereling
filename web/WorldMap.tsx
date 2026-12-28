import { useMemo, useState } from "preact/hooks";
import map from "./map.json";
import { countryName } from "../shared/countries";
import { LEVELS, type Reveal, type Round } from "../shared/engine";

interface Mark {
  cls: string;
  note: string;
}
const spots = map.spots as Record<string, { x: number; y: number; small?: boolean }>;

/** Smallest frame that holds every marked country, in the map's own proportions. */
function frame(codes: string[]) {
  const pts = codes.map((c) => spots[c]!).filter(Boolean);
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const ratio = map.width / map.height;
  const w = Math.min(map.width, Math.max(320, Math.max(...xs) - Math.min(...xs) + 130, (Math.max(...ys) - Math.min(...ys) + 110) * ratio));
  const h = w / ratio;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max));
  const x = clamp((Math.max(...xs) + Math.min(...xs)) / 2 - w / 2, map.width - w);
  const y = clamp((Math.max(...ys) + Math.min(...ys)) / 2 - h / 2, map.height - h);
  return w > map.width * 0.8 ? null : { x, y, w, h };
}

export function WorldMap({ round, reveal }: { round: Round; reveal?: Reveal }) {
  const marks = useMemo(() => {
    const m = new Map<string, Mark>();
    for (const c of reveal?.disputed ?? []) m.set(c.code, { cls: "disputed", note: "disputed" });
    for (const c of reveal?.countries ?? []) m.set(c.code, { cls: `level${c.level}`, note: LEVELS[c.level]! });
    for (const g of round.guesses) {
      if (g.kind === "found") m.set(g.code, { cls: `level${g.level} mine`, note: `${LEVELS[g.level!]}, named by you` });
      if (g.kind === "disputed") m.set(g.code, { cls: "disputed mine", note: "disputed" });
      if (g.kind === "miss") m.set(g.code, { cls: "miss", note: "not found here" });
    }
    return m;
  }, [round, reveal]);
  const near = useMemo(() => (reveal ? frame([...marks].filter(([, m]) => m.cls !== "disputed").map(([c]) => c)) : null), [marks, reveal]);
  const [whole, setWhole] = useState(false);
  const f = !whole && near ? near : { x: 0, y: 0, w: map.width, h: map.height };
  const zoom = map.width / f.w;

  return (
    <figure class="map">
      <svg viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`} role="img" aria-label={reveal ? "Map of every country that counts. The same list is below." : "World map of the countries you have named."}>
        <defs>
          <pattern id="hatch" width={5 / zoom} height={5 / zoom} patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <rect width={5 / zoom} height={5 / zoom} class="hatch-back" />
            <rect width={1.8 / zoom} height={5 / zoom} class="hatch-line" />
          </pattern>
        </defs>
        {map.shapes.map((s) => (
          <path d={s.d} class={`land ${(s.code && marks.get(s.code)?.cls) || ""}`} stroke-width={0.5 / zoom} />
        ))}
        {[...marks].map(([code, m]) => {
          const p = spots[code]!;
          return (
            <g class={m.cls}>
              <title>{`${countryName(code)}: ${m.note}`}</title>
              {p.small && <circle class="land dot" cx={p.x} cy={p.y} r={5 / zoom} stroke-width={1 / zoom} />}
              {m.cls === "miss" && (
                <path class="cross" d={`M${p.x - 6 / zoom},${p.y - 6 / zoom}l${12 / zoom},${12 / zoom}m0,${-12 / zoom}l${-12 / zoom},${12 / zoom}`} stroke-width={3 / zoom} />
              )}
            </g>
          );
        })}
      </svg>
      {near && (
        <button class="quiet map-zoom" onClick={() => setWhole(!whole)}>
          {whole ? "Zoom to range" : "Whole world"}
        </button>
      )}
      {reveal && <figcaption>Each country is colored whole, territories included, even where only one part counts.</figcaption>}
    </figure>
  );
}
