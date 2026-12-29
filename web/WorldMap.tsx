import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import map from "./map.json";
import { countryName } from "../shared/countries";
import { LEVELS } from "../shared/engine";
import type { Wing } from "../shared/schema";

export interface Mark {
  code: string;
  look: "level1" | "level2" | "level3" | "level4" | "disputed" | "miss" | "pick";
  /** Named by the player, so it shines. */
  mine?: boolean;
}
export interface Box { x: number; y: number; w: number; h: number }

/** A label beside a country, such as how many people named it. */
export interface Tag { code: string; text: string; look: Mark["look"]; on: boolean }

/** The gap a layout leaves free is where the camera points. Returns a ref for the gap and its place on the stage. */
export function useGap(stage: { w: number; h: number }, changes: unknown[]) {
  const gap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: stage.h * 0.3, w: stage.w, h: stage.h * 0.4 });
  useLayoutEffect(() => {
    const el = gap.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect(), o = el.closest(".stage")!.getBoundingClientRect();
      setBox({ x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [...changes, stage.w, stage.h]);
  return [gap, box] as const;
}

const spots = map.spots as unknown as Record<string, { x: number; y: number; small?: boolean; box: [number, number, number, number] }>;
const COLS = map.width / map.cell, ROWS = map.height / map.cell;
/** Canvas pixels per block. */
const P = 4;
const grid = new Uint8Array(COLS * ROWS);
for (let i = 0, at = 0; i < map.runs.length; i += 2) {
  grid.fill(map.runs[i + 1]!, at, at + map.runs[i]!);
  at += map.runs[i]!;
}
const cell = (x: number, y: number) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? 0 : grid[y * COLS + x]!);
const blocks = new Map<number, [number, number][]>();
grid.forEach((id, i) => {
  if (!id) return;
  if (!blocks.has(id)) blocks.set(id, []);
  blocks.get(id)!.push([i % COLS, Math.floor(i / COLS)]);
});

/** Hue and strength of the land in each wing. It stays dark so that answers stand out. */
const LAND: Record<Wing, [number, number]> = { animals: [262, 34], plants: [186, 46], earth: [285, 34], gone: [222, 36], invaders: [335, 34], extremes: [248, 40], made: [18, 34], power: [205, 44], people: [316, 32], food: [2, 38], culture: [300, 36], language: [172, 40] };

function paintLand(c: CanvasRenderingContext2D, wing: Wing) {
  const [h, s] = LAND[wing];
  c.clearRect(0, 0, COLS * P, ROWS * P);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const id = cell(x, y), px = x * P, py = y * P;
      if (!id) {
        // The side of the land above, so the world looks raised.
        if (cell(x, y - 1)) { c.fillStyle = `hsl(${h} ${s}% 13%)`; c.fillRect(px, py, P, P); }
        else if ((x * 73 + y * 151 + ((x * y) % 89)) % 211 === 0) { c.fillStyle = `hsl(${h} 60% 70% / .13)`; c.fillRect(px, py, P * 3, P); }
        continue;
      }
      const l = 38 + ((id * 7) % 5) * 3;
      c.fillStyle = `hsl(${h} ${s}% ${l}%)`;
      c.fillRect(px, py, P, P);
      if (!cell(x, y - 1)) { c.fillStyle = `hsl(${h} ${s + 14}% 72%)`; c.fillRect(px, py, P, 2); }
      const right = cell(x + 1, y), below = cell(x, y + 1);
      c.fillStyle = `hsl(${h} ${s}% 23%)`;
      if (right && right !== id) c.fillRect(px + P - 1, py, 1, P);
      if (below && below !== id) c.fillRect(px, py + P - 1, P, 1);
    }
}

/** [bright, dark] for each kind of answer. The pattern differs too, so color is never the only sign. */
const INK: Record<Mark["look"], [string, string]> = {
  level1: ["#5fe3ff", "#5fe3ff"], level2: ["#7df58b", "#2c8a4d"], level3: ["#ff86d4", "#96347f"],
  level4: ["#ffd23f", "#b87a10"], disputed: ["#c3cbe6", "#59648c"], miss: ["#ff5c6c", "#5a1a34"], pick: ["#ffffff", "#c9c6ea"],
};
const BRIGHT: Record<Mark["look"], (x: number, y: number) => boolean> = {
  level1: () => true,
  level2: (x, y) => (x + y) % 3 > 0,
  level3: (x, y) => (x + y) % 2 === 0,
  level4: (_, y) => y % 3 > 0,
  disputed: (x, y) => x % 3 === 0 && y % 2 === 0,
  miss: (x, y) => (x + y) % 4 === 0 || (x - y + 400) % 4 === 0,
  /** Not scored yet. */
  pick: () => true,
};
function paintMark(c: CanvasRenderingContext2D, m: Mark) {
  const id = map.codes.indexOf(m.code), list = blocks.get(id) ?? [];
  const [ink, under] = INK[m.look];
  for (const [x, y] of list) {
    c.fillStyle = list.length < 6 || BRIGHT[m.look](x, y) ? ink : under;
    c.fillRect(x * P, y * P, P, P);
  }
  c.fillStyle = m.mine ? "#fff" : ink;
  const edge = m.mine ? 2 : 1;
  for (const [x, y] of list) {
    if (cell(x, y - 1) !== id) c.fillRect(x * P, y * P, P, edge);
    if (cell(x, y + 1) !== id) c.fillRect(x * P, y * P + P - edge, P, edge);
    if (cell(x - 1, y) !== id) c.fillRect(x * P, y * P, edge, P);
    if (cell(x + 1, y) !== id) c.fillRect(x * P + P - edge, y * P, edge, P);
  }
  const s = spots[m.code]!;
  if (s.small) {
    // A ring around places too small to see.
    const r = m.mine ? 14 : 10, x = Math.round((s.x / map.cell) * P), y = Math.round((s.y / map.cell) * P);
    c.strokeStyle = m.mine ? "#fff" : ink;
    c.lineWidth = m.mine ? 4 : 2;
    c.strokeRect(x - r, y - r, r * 2, r * 2);
  }
}

/** The country at a point on the map, given in blocks. `near` is how many blocks a few screen pixels cover. */
function countryAt(x: number, y: number, near: number): string | null {
  const far = (code: string) => Math.hypot(spots[code]!.x / map.cell - x, spots[code]!.y / map.cell - y);
  const tiny = map.codes.filter((c) => spots[c]?.small).sort((a, b) => far(a) - far(b))[0];
  if (tiny && far(tiny) < near) return tiny;
  const here = cell(Math.floor(x), Math.floor(y));
  if (here) return spots[map.codes[here]!] ? map.codes[here]! : null;
  if (tiny && far(tiny) < near * 3) return tiny;
  // Just off the coast is close enough.
  for (let r = 1; r <= Math.ceil(near * 1.5); r++)
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) {
      const id = cell(Math.floor(x + dx), Math.floor(y + dy));
      if (id && spots[map.codes[id]!]) return map.codes[id]!;
    }
  return null;
}

/** Frames the marked countries, or the whole world, inside `view`: the part of the screen nothing else covers. */
function camera(codes: string[], stage: { w: number; h: number }, view: Box, wide: boolean, inside: boolean) {
  // On a wide screen the world may pass behind the picture at the side, but never off the screen.
  const area = stage.w >= 760 && !inside ? { x: 8, w: stage.w - 16 } : { x: view.x, w: view.w };
  const high = Math.max(view.h, 90);
  const whole = Math.min(area.w / map.width, high / map.height);
  const boxes = codes.map((c) => spots[c]!.box);
  if (boxes.length) {
    const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1]));
    const x1 = Math.max(...boxes.map((b) => b[2])), y1 = Math.max(...boxes.map((b) => b[3]));
    const pad = wide ? 8 : 24;
    const near = (stage.w / map.width) * (stage.w < 760 ? 3.8 : 1.9);
    const zoom = Math.min(near, view.w / (x1 - x0 + pad * 2), high / (y1 - y0 + pad));
    if (zoom > whole) return { zoom, left: view.x + view.w / 2 - ((x0 + x1) / 2) * zoom, top: view.y + high / 2 - ((y0 + y1) / 2) * zoom };
  }
  return { zoom: whole, left: area.x + (area.w - map.width * whole) / 2, top: view.y + (high - map.height * whole) / 2 };
}
/** Puts each label next to its country, on whichever side is free. One with no free side is left out. */
function place(tags: Tag[], cam: ReturnType<typeof camera>, view: Box) {
  const taken: Box[] = [];
  return tags.flatMap((t) => {
    const w = 14 + t.text.length * 10, h = 22, s = spots[t.code]!, x = cam.left + s.x * cam.zoom, y = cam.top + s.y * cam.zoom;
    const tries = [[-w / 2, -h - 9], [-w / 2, 9], [11, -h / 2], [-w - 11, -h / 2], [6, -h - 6], [-w - 6, -h - 6], [6, 6], [-w - 6, 6], [-w / 2, -h - 32], [-w / 2, 32]];
    const free = tries.map(([dx, dy]) => ({ x: x + dx!, y: y + dy!, w, h })).find((b) =>
      b.x >= view.x && b.y >= view.y - 6 && b.x + w <= view.x + view.w && b.y + h <= view.y + view.h + 6 && !taken.some((o) => b.x < o.x + o.w + 3 && o.x < b.x + w + 3 && b.y < o.y + h + 3 && o.y < b.y + h + 3));
    if (!free) return [];
    taken.push(free);
    return [{ ...t, x: free.x, y: free.y }];
  });
}
const say = (m: Mark) => `${countryName(m.code)}: ${m.look === "pick" ? "your pick" : m.look === "miss" ? "wrong" : m.look === "disputed" ? "disputed" : LEVELS[Number(m.look.at(-1))]}`;

export function WorldMap({ wing, marks, stage, view, wide, onClick, frame, tags }: { wing: Wing; marks: Mark[]; stage: { w: number; h: number }; view: Box; wide: boolean; onClick?: (code: string) => void; /** What to keep in view, when it is not simply what is marked. */ frame?: string[]; tags?: Tag[] }) {
  // While countries can be clicked, the whole world stays in view.
  const codes = onClick ? "" : (frame ?? marks.map((m) => m.code)).join();
  const cam = useMemo(() => camera(codes ? codes.split(",") : [], stage, view, wide, !!tags), [codes, stage.w, stage.h, view.x, view.y, view.w, view.h, wide]);
  const land = useRef<HTMLCanvasElement>(null), rest = useRef<HTMLCanvasElement>(null), mine = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null);
  const [aim, setAim] = useState<string | null>(null);
  const at = (e: MouseEvent) => {
    const r = land.current!.getBoundingClientRect(), block = r.width / COLS;
    return countryAt((e.clientX - r.x) / block, (e.clientY - r.y) / block, 5 / block);
  };
  const aimed = onClick ? aim : null;
  useEffect(() => {
    const c = over.current!.getContext("2d")!;
    c.clearRect(0, 0, COLS * P, ROWS * P);
    if (aimed) paintMark(c, { code: aimed, look: "pick", mine: true });
  }, [aimed]);
  useEffect(() => paintLand(land.current!.getContext("2d")!, wing), [wing]);

  // Answers the player missed light up one after another, west to east.
  const others = useMemo(() => marks.filter((m) => !m.mine).sort((a, b) => spots[a.code]!.x - spots[b.code]!.x), [marks]);
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (!others.length) return setLit(0);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setLit(others.length);
    const step = Math.max(1, Math.ceil(others.length / 30));
    const t = setInterval(() => setLit((n) => { if (n + step >= others.length) clearInterval(t); return Math.min(others.length, n + step); }), 35);
    return () => clearInterval(t);
  }, [others]);
  useEffect(() => {
    const c = rest.current!.getContext("2d")!;
    c.clearRect(0, 0, COLS * P, ROWS * P);
    others.slice(0, lit).forEach((m) => paintMark(c, m));
  }, [others, lit]);
  useEffect(() => {
    const c = mine.current!.getContext("2d")!;
    c.clearRect(0, 0, COLS * P, ROWS * P);
    marks.filter((m) => m.mine).forEach((m) => paintMark(c, m));
  }, [marks]);

  const labels = useMemo(() => (tags ? place(tags, cam, view) : []), [tags, cam]);
  const scale = (cam.zoom * map.cell) / P;
  const size = { width: COLS * P, height: ROWS * P };
  return (
    <div
      class={`world ${onClick ? "live" : ""} ${aimed ? "aimed" : ""}`} role="img"
      onPointerDown={onClick && ((e) => e.preventDefault())} onPointerMove={onClick && ((e) => e.pointerType === "mouse" && setAim(at(e)))} onPointerLeave={() => setAim(null)}
      onClick={onClick && ((e) => { const code = at(e); if (code) onClick(code); })}
      aria-label={marks.length ? `World map. ${marks.map(say).join(". ")}` : "World map"}
    >
      <div class={`camera ${scale >= 1 ? "crisp" : ""}`} style={{ width: `${size.width}px`, height: `${size.height}px`, transform: `translate(${cam.left}px, ${cam.top}px) scale(${scale})` }}>
        <canvas class="land" ref={land} {...size} />
        <canvas class="rest" ref={rest} {...size} />
        <canvas class="over" ref={over} {...size} />
        <canvas class="mine" ref={mine} {...size} />
      </div>
      {labels.map((t) => t.on && <span key={t.code} class={`share-tag ${t.look}`} style={{ left: `${Math.round(t.x)}px`, top: `${Math.round(t.y)}px` }}>{t.text}</span>)}
    </div>
  );
}
