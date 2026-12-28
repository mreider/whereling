import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { countryName } from "../shared/countries";
import { bonus, LEVELS, RULES, type Guess, type Round } from "../shared/engine";
import type { Wing } from "../shared/schema";
import { lookOf, Shape, Whereling } from "./parts";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLOR: Record<string, string> = { level1: "#5fe3ff", level2: "#7df58b", level3: "#ff86d4", level4: "#ffd23f", disputed: "#aab4d4" };
export const wordOf = (g: Guess) => (g.kind === "found" ? LEVELS[g.level!]! : g.kind === "miss" ? "Wrong" : "Disputed");

/** What each color and shape is worth. `lit` picks one out. */
export const Key = ({ lit }: { lit?: number }) => (
  <ul class={`key ${lit ? "picking" : ""}`} aria-label="What answers are worth">
    {[1, 2, 3, 4].map((l) => <li class={`level${l} ${lit === l ? "lit" : ""}`}><Shape look={`level${l}`} /><span>{LEVELS[l]}</span><b>{RULES.points[l]}</b></li>)}
  </ul>
);

/** A number that runs up to its new value. */
export function Count({ to }: { to: number }) {
  const [n, set] = useState(to);
  useEffect(() => {
    if (still() || n === to) return set(to);
    const from = n, start = performance.now();
    let frame = requestAnimationFrame(function go(now) {
      const t = Math.min(1, (now - start) / 450);
      set(Math.round(from + (to - from) * t));
      if (t < 1) frame = requestAnimationFrame(go);
    });
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <>{n}</>;
}

/** Throws pixels from one thing to another. More points, more pixels. */
export function fly(from: Element | null, to: Element | null, points: number, color: string) {
  const layer = from?.closest<HTMLElement>(".show, .end");
  if (!layer || !to || !points || still()) return;
  const o = layer.getBoundingClientRect(), a = from!.getBoundingClientRect(), b = to.getBoundingClientRect();
  const count = Math.min(26, 4 + Math.round(points / 5));
  for (let i = 0; i < count; i++) {
    const dot = document.createElement("i");
    dot.className = "bit";
    dot.style.background = i % 4 ? color : "#fff";
    layer.appendChild(dot);
    const x0 = a.x - o.x + a.width * (0.2 + 0.6 * Math.random()), y0 = a.y - o.y + a.height * (0.3 + 0.4 * Math.random());
    const x1 = b.x - o.x + b.width / 2, y1 = b.y - o.y + b.height / 2;
    const bend = (Math.random() - 0.5) * 120;
    const at = (x: number, y: number, s: number) => `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${s})`;
    dot.animate(
      [{ transform: at(x0, y0, 0) }, { transform: at(x0 + bend * 0.4, y0 - 16, 1.2), offset: 0.25 }, { transform: at((x0 + x1) / 2 + bend, (y0 + y1) / 2, 1), offset: 0.6 }, { transform: at(x1, y1, 0.5) }],
      { duration: 520, delay: i * (260 / count), easing: "ease-in", fill: "both" },
    ).finished.then(() => dot.remove(), () => dot.remove());
  }
}

/**
 * Shows what each pick earned. The cards open from least to most, their points go into the character,
 * and then all of them go up into the day's total. A tap skips to the end.
 */
export function Showcase({ wing, round, before, onDone }: { wing: Wing; round: Round; before: number; onDone: () => void }) {
  const extra = bonus(round);
  const order = round.guesses.map((_, i) => i).sort((a, b) => round.guesses[a]!.points! - round.guesses[b]!.points!);
  const turns = order.length + (extra ? 1 : 0);
  /** Two steps a turn: the card opens, then its points are eaten. One more sends them to the total. */
  const last = turns * 2 + 1;
  const [step, setStep] = useState(still() ? last : 0);
  const over = step >= last;
  const opened = Math.ceil(Math.min(step, turns * 2) / 2), eaten = Math.floor(Math.min(step, turns * 2) / 2);
  const worth = (turn: number) => (turn < order.length ? round.guesses[order[turn]!]!.points! : extra);
  const inside = Array.from({ length: eaten }, (_, t) => worth(t)).reduce((a, b) => a + b, 0);
  const now = step > 0 && !over ? round.guesses[order[opened - 1] ?? -1] : undefined;

  const box = useRef<HTMLElement>(null), button = useRef<HTMLButtonElement>(null), skipped = useRef(false);
  const part = (s: string) => box.current!.querySelector(s);
  useLayoutEffect(() => button.current!.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (over) return;
    const opening = step % 2 === 0;
    const wait = step === 0 ? 450 : opening ? 380 : (now?.level ?? 0) >= 3 ? 850 : 600;
    const t = setTimeout(() => setStep(step + 1), wait);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    if (!step || skipped.current) return;
    if (over) return fly(part(".hero"), part(".bank b"), round.score, "#ffd23f");
    // The bits set off as the card opens, so that they land as the character's number goes up.
    if (step % 2 === 0) return;
    const g = round.guesses[order[opened - 1] ?? -1];
    const t = setTimeout(() => fly(part(g ? `[data-card="${order[opened - 1]}"]` : ".bonus"), part(".hero img"), worth(opened - 1), g ? COLOR[lookOf(g)] ?? "#fff" : "#ffd23f"), 180);
    return () => clearTimeout(t);
  }, [step]);

  const skip = () => { skipped.current = true; setStep(last); };
  /** The map comes next. Its draw is what the player missed. */
  const onward = extra ? "Tell me more" : round.guesses.some((g) => g.kind === "found") ? "Where else?" : "So where?";
  const chew = step > 0 && !over ? (now?.kind === "miss" ? "shake" : step % 2 === 0 ? "gulp" : "") : "";
  const size = 1 + Math.min(inside, 200) / 400;
  return (
    <section class="show" ref={box} aria-label="Your points" onClick={() => step > 0 && !over && skip()}>
      <p class={`bank ${over ? "up" : ""}`}><span>Today</span><b><Count to={before + (over ? round.score : 0)} /></b></p>
      <div class="hero">
        <div style={{ transform: `scale(${size})` }}><div key={step} class={chew}><Whereling wing={wing} mood={over && !round.score ? "sad" : "done"} score={inside} /></div></div>
        <p class="score"><span class="unseen">Points this round:</span><b>{over ? round.score : <Count to={inside} />}</b></p>
      </div>
      <ol class="cards">
        {round.guesses.map((g, i) => {
          const open = order.indexOf(i) < opened;
          return (
            <li data-card={i} class={open ? `open ${lookOf(g)}` : ""}>
              <span class="name">{countryName(g.code)}</span>
              {open ? <><Shape look={lookOf(g)} /><span class="word">{wordOf(g)}</span><b>{g.points ? `+${g.points}` : 0}</b></> : <b class="wait-mark" aria-hidden="true">?</b>}
            </li>
          );
        })}
        {extra > 0 && <li class={`bonus ${opened > order.length ? "open level4" : ""}`}>{opened > order.length && <><span>You found every country</span><b>+{extra}</b></>}</li>}
      </ol>
      <Key lit={now?.kind === "found" ? now.level : undefined} />
      <button class="go onto" ref={button} onKeyDown={(e) => e.repeat && e.preventDefault()} onClick={(e) => { e.stopPropagation(); if (over) onDone(); else if (step > 0) skip(); }}>{over ? onward : "Skip"}</button>
    </section>
  );
}
