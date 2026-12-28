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

/** Frames the marked countries inside `view`, the part of the screen nothing else covers. */
function camera(codes: string[], stage: { w: number; h: number }, view: Box, wide: boolean) {
  const world = stage.w / map.width;
  const pts = codes.map((c) => spots[c]!).filter(Boolean);
  let x = map.width * 0.5, y = map.height * 0.5, zoom = world * (stage.w < 760 ? 1.5 : 1.02);
  if (pts.length) {
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = wide ? 40 : 28;
    const near = world * (wide ? 2 : stage.w < 760 ? 3.8 : 1.9);
    zoom = Math.max(world * 0.9, Math.min(near, view.w / (x1 - x0 + pad * 2), Math.max(view.h, 90) / (y1 - y0 + pad * 1.4)));
    x = (x0 + x1) / 2;
    y = (y0 + y1) / 2;
  }
  return { zoom, left: view.x + view.w / 2 - x * zoom, top: view.y + view.h / 2 - y * zoom };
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
