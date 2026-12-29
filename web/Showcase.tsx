import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { countryName } from "../shared/countries";
import { bonus, LEVELS, RULES, type Guess, type Round } from "../shared/engine";
import type { Wing } from "../shared/schema";
import { confetti, Count, fly, still } from "./fx";
import { lookOf, Shape, Whereling } from "./parts";
import { Power, stretches } from "./Power";

const COLOR: Record<string, string> = { level1: "#5fe3ff", level2: "#7df58b", level3: "#ff86d4", level4: "#ffd23f", disputed: "#aab4d4" };
export const wordOf = (g: Guess) => (g.kind === "found" ? LEVELS[g.level!]! : g.kind === "miss" ? "Wrong" : "Disputed");

/** What each color and shape is worth. `lit` picks one out. */
export const Key = ({ lit }: { lit?: number }) => (
  <ul class={`key ${lit ? "picking" : ""}`} aria-label="What answers are worth">
    {[1, 2, 3, 4].map((l) => <li class={`level${l} ${lit === l ? "lit" : ""}`}><Shape look={`level${l}`} /><span>{LEVELS[l]}</span><b>{RULES.points[l]}</b></li>)}
  </ul>
);

/**
 * Shows what each pick earned. The cards open from least to most, their points go into the character,
 * and then all of them go up into the day's power bar. A tap skips to the end.
 * When nothing could have scored more, there is confetti.
 */
export function Showcase({ wing, round, before, of, top, onDone }: { wing: Wing; round: Round; /** The rounds already played today. */ before: Round[]; /** The most anyone could score today. */ of: number; top: boolean; onDone: () => void }) {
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
    if (!over || !top) return;
    const t = setTimeout(() => confetti(box.current), 500);
    return () => clearTimeout(t);
  }, [over]);
  useEffect(() => {
    if (!step || skipped.current) return;
    if (over) return fly(part(".hero"), part(".bank .tip"), round.score, "#ffd23f");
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
  const size = 1 + Math.min(inside, 200) / 800;
  return (
    <section class={`show ${over && top ? "best" : ""}`} ref={box} aria-label="Your points" onClick={() => step > 0 && !over && skip()}>
      <div class={`bank ${over && round.score ? "up" : ""}`}><Power big list={stretches(over ? [...before, round] : before)} of={of} fresh={stretches(before).length} /></div>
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
      {over && top ? <p class="cheer" role="status">{[..."Top score!"].map((c, i) => <span style={{ "--i": i }}>{c === " " ? "\u00a0" : c}</span>)}</p> : <Key lit={now?.kind === "found" ? now.level : undefined} />}
      <button class="go onto" ref={button} onKeyDown={(e) => e.repeat && e.preventDefault()} onClick={(e) => { e.stopPropagation(); if (over) onDone(); else if (step > 0) skip(); }}>{over ? onward : "Skip"}</button>
    </section>
  );
}
