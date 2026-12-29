import type { Guess, Round } from "../shared/engine";
import type { Wing } from "../shared/schema";
import { lookup, WHERELINGS } from "../shared/wherelings";
import type { Mark } from "./WorldMap";
import sheet from "./wherelings.png";

export const WING: Record<Wing, { name: string; emoji: string }> = {
  animals: { name: "Animal", emoji: "🦊" },
  plants: { name: "Plant", emoji: "🌱" },
  earth: { name: "Earth", emoji: "💎" },
  gone: { name: "Gone", emoji: "🐚" },
  invaders: { name: "Invader", emoji: "🦠" },
  extremes: { name: "Extremes", emoji: "🏔️" },
  made: { name: "Made here", emoji: "📦" },
  power: { name: "Power", emoji: "💡" },
  people: { name: "People", emoji: "🏠" },
  food: { name: "Food", emoji: "🍜" },
  culture: { name: "Culture", emoji: "🎭" },
  language: { name: "Language", emoji: "💬" },
};

/** One shape and color for each kind of answer, on chips, the map and the score card. */
const SHAPE: Record<string, string> = {
  level1: "M3 3h10v10H3z",
  level2: "M8 0l8 8-8 8-8-8z",
  level3: "M6 0h4v6h6v4h-6v6H6v-6H0V6h6z",
  level4: "M8 0l2 5 5-3-3 5 4 1-4 1 3 5-5-3-2 5-2-5-5 3 3-5-4-1 4-1-3-5 5 3z",
  disputed: "M2 4h12v3H2zM2 9h12v3H2z",
  miss: "M3 0l5 5 5-5 3 3-5 5 5 5-3 3-5-5-5 5-3-3 5-5-5-5z",
};
export const Shape = ({ look }: { look: string }) => <svg class={`shape ${look}`} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={SHAPE[look]} /></svg>;
export const lookOf = (g: Guess): Mark["look"] => (g.kind === "found" ? (`level${g.level}` as Mark["look"]) : g.kind);

export type Mood = "waiting" | "playing" | "done" | "sad";
export const moodOf = (r: Round, current: boolean): Mood => (r.status !== "open" ? (r.score ? "done" : "sad") : current ? "playing" : "waiting");
export function Whereling({ wing, mood, score = 0 }: { wing: Wing; mood: Mood; score?: number }) {
  const file = mood === "waiting" ? `${wing}-waiting` : mood === "sad" ? `${wing}-lost` : wing;
  const shine = mood === "done" ? (score >= 100 ? "gold" : score >= 40 ? "bright" : "") : "";
  return <img class={`whereling ${mood} ${shine}`} src={`${import.meta.env.BASE_URL}pets/${file}.png`} alt="" width="18" height="18" />;
}

/** Marks a pick that can be changed. */
export const Pencil = () => (
  <svg class="pencil" viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges"><path d="M5 0h2v1h1v2H7v1H6v1H5v1H4v1H3v1H0V5h1V4h1V3h1V2h1V1h1z" fill="currentColor" /></svg>
);

/** The trophy that stands for the score list, drawn in the same blocks as the characters. */
const TROPHY = ["..############..", "..#aabbbbbbcc#..", "###aabbbbbbcc###", "#.#aabbbbbbcc#.#", "#.#aabbbbbbcc#.#", "#.#aabbbbbbcc#.#", ".##aabbbbbbcc##.", "...#aabbbbcc#...", "....#abbbcc#....", ".....##bc##.....", "......#bc#......", "......#bc#......", ".....#abbc#.....", "....########....", "....#abbbbc#....", "....########...."];
const METAL: Record<string, string> = { "#": "#7a4a08", a: "#fff3b0", b: "#ffd23f", c: "#e0982a", r: "#ff86d4", R: "#c94f9f", w: "#fff" };
const Blocks = ({ rows, name }: { rows: string[]; name: string }) => (
  <svg class={name} viewBox={`0 0 ${rows[0]!.length} ${rows.length}`} aria-hidden="true" shape-rendering="crispEdges">
    {rows.flatMap((row, y) => [...row.matchAll(/(.)\1*/g)].filter((m) => m[1] !== ".").map((m) => <rect x={m.index} y={y} width={m[0].length} height="1" fill={METAL[m[1]!]} />))}
  </svg>
);
export const Trophy = () => <Blocks name="trophy" rows={TROPHY} />;
export const Coin = () => <Blocks name="coin" rows={["..####..", ".#aabb#.", "#aw##bb#", "#a#bbbc#", "#b#bbbc#", "#bb##cc#", ".#bccc#.", "..####.."]} />;
export const Present = () => <Blocks name="present" rows={["...ww....ww...", "..w..w..w..w..", "...w..ww..w...", "....wwwwww....", "rrrrrrwwrrrrrr", "rrrrrrwwrrrrrr", "RRRRRRwwRRRRRR", ".rrrrrwwrrrrr.", ".rrrrrwwrrrrr.", ".wwwwwwwwwwww.", ".rrrrrwwrrrrr.", ".rrrrrwwrrrrr.", ".RRRRRwwRRRRR."]} />;

/** Marks a round where nothing could have scored more. */
export const Star = () => <Blocks name="star" rows={["....#....", "...#a#...", "...#b#...", "####b####", "#abbbbbc#", ".#bbbbc#.", "..#bbb#..", ".#bb#bc#.", ".##...##."]} />;

/** A whereling someone can wear. The sheet has them side by side, eyes open above and shut below. */
export const Avatar = ({ id }: { id: string }) => {
  const { at } = lookup(id), n = WHERELINGS.length;
  return <i class="avatar" aria-hidden="true" style={{ backgroundImage: `url(${sheet})`, backgroundSize: `${n * 100}% 200%`, backgroundPositionX: `${(at / (n - 1)) * 100}%`, animationDelay: `${-(at * 0.7) % 5}s` }} />;
};
