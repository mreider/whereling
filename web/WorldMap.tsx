import { useMemo } from "preact/hooks";
import map from "./map.json";
import { countryName } from "../shared/countries";
import { LEVELS } from "../shared/engine";

export interface Mark {
  code: string;
  look: "level1" | "level2" | "level3" | "level4" | "disputed" | "miss";
  /** Named by the player, so it shines. */
  mine?: boolean;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const spots = map.spots as Record<string, { x: number; y: number; small?: boolean }>;
const shapes = new Map<string, string[]>();
for (const s of map.shapes) if (s.code) shapes.set(s.code, [...(shapes.get(s.code) ?? []), s.d]);
const land = <g class="land">{map.shapes.map((s) => <path d={s.d} />)}</g>;

/** The largest part of each country, so France is framed without French Guiana. */
const extents = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
for (const [code, paths] of shapes) {
  let best = -1;
  for (const ring of paths.join("").split("M").slice(1)) {
    const pts = ring.replace("Z", "").split("L").map((p) => p.split(",").map(Number) as [number, number]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const e = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    const size = (e.x1 - e.x0) * (e.y1 - e.y0);
    if (size > best) { best = size; extents.set(code, e); }
  }
}

/** Frames the marked countries, or the whole world, inside `view`: the part of the screen nothing else covers. */
function camera(codes: string[], stage: { w: number; h: number }, view: Box, wide: boolean) {
  // The world may pass behind the picture at the side, but never off the screen.
  const roomy = { w: stage.w - 16, h: Math.max(view.h, 90) };
  const whole = Math.min(roomy.w / map.width, roomy.h / map.height);
  const boxes = codes.map((c) => extents.get(c) ?? (spots[c] && { x0: spots[c].x, x1: spots[c].x, y0: spots[c].y, y1: spots[c].y })).filter((b) => !!b);
  if (boxes.length) {
    const x0 = Math.min(...boxes.map((b) => b.x0)), x1 = Math.max(...boxes.map((b) => b.x1));
    const y0 = Math.min(...boxes.map((b) => b.y0)), y1 = Math.max(...boxes.map((b) => b.y1));
    const pad = wide ? 8 : 24;
    const near = (stage.w / map.width) * (stage.w < 760 ? 3.8 : 1.9);
    const zoom = Math.min(near, view.w / (x1 - x0 + pad * 2), roomy.h / (y1 - y0 + pad));
    if (zoom > whole) return { zoom, left: view.x + view.w / 2 - ((x0 + x1) / 2) * zoom, top: view.y + roomy.h / 2 - ((y0 + y1) / 2) * zoom };
  }
  return { zoom: whole, left: (stage.w - map.width * whole) / 2, top: view.y + (roomy.h - map.height * whole) / 2 };
}

const LOOKS = {
  level1: <rect width="8" height="8" class="ink" />,
  level2: <path d="M-2,2l4,-4M0,8l8,-8M6,10l4,-4" class="line" stroke-width="3" />,
  level3: <circle cx="4" cy="4" r="2.6" class="ink" />,
  level4: <path d="M0,0h4v4h-4zM4,4h4v4h-4z" class="ink" />,
  disputed: <path d="M-2,2l4,-4M0,8l8,-8M6,10l4,-4" class="line" stroke-width="2" />,
  miss: <path d="M-2,6l4,4M0,0l8,8M6,-2l4,4" class="line" stroke-width="3" />,
};
const say = (m: Mark) => `${countryName(m.code)}: ${m.look === "miss" ? "wrong" : m.look === "disputed" ? "disputed" : LEVELS[Number(m.look.at(-1))]}`;

export function WorldMap({ marks, focus, stage, view, wide }: { marks: Mark[]; focus: string[]; stage: { w: number; h: number }; view: Box; wide: boolean }) {
  const cam = useMemo(() => camera(focus, stage, view, wide), [focus.join(), stage.w, stage.h, view.x, view.y, view.w, view.h, wide]);
  return (
    <svg class="world" width={stage.w} height={stage.h} role="img" aria-label={marks.length ? `World map. ${marks.map(say).join(". ")}` : "World map"}>
      <defs>
        {Object.entries(LOOKS).map(([look, art]) => (
          <pattern id={`p-${look}`} class={look} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / cam.zoom})`}>
            <rect width="8" height="8" class="under" />
            {art}
          </pattern>
        ))}
      </defs>
      <g class="camera" style={{ transform: `translate(${cam.left}px, ${cam.top}px) scale(${cam.zoom})` }}>
        {land}
        {marks.map((m) => {
          const p = spots[m.code]!;
          return (
            <g key={m.code} class={`mark ${m.look} ${m.mine ? "mine" : ""}`} fill={`url(#p-${m.look})`}>
              {shapes.get(m.code)?.map((d) => <path d={d} />)}
              {p.small && <circle cx={p.x} cy={p.y} r={(m.mine ? 9 : 5) / cam.zoom} />}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
