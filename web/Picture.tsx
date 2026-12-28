import { useEffect, useState } from "preact/hooks";

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const STEPS = ["-40.png", "-60.png", "-96.png", ".webp"];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What the last answer did, with a number that changes each time so that it plays again. */
export interface Beat {
  kind: "found" | "miss" | "same";
  points: number;
  n: number;
}

/** The picture gets sharper with every right country, and is whole when the round ends. */
export function Picture({ file, alt, score, right, done, beat }: { file: string; alt: string; score: number; right: number; done: boolean; beat?: Beat }) {
  const goal = done ? 3 : Math.min(right, 2);
  const [step, setStep] = useState(goal);
  useEffect(() => {
    for (const s of STEPS) new Image().src = asset(`art/${file}${s}`);
  }, [file]);
  useEffect(() => {
    if (step === goal) return;
    const t = setTimeout(() => setStep(still() ? goal : step + Math.sign(goal - step)), 130);
    return () => clearTimeout(t);
  }, [step, goal]);

  const big = beat?.kind === "found" && beat.points >= 40;
  return (
    <div class={`plate heat${done ? 3 : goal}`}>
      <div key={beat?.n ?? 0} class={`frame ${beat ? (beat.kind === "found" ? (big ? "boom" : "pop") : beat.kind === "miss" ? "shake" : "") : ""}`}>
        <img class={step === 3 ? "" : "blocky"} src={asset(`art/${file}${STEPS[step]}`)} alt={alt} width="640" height="640" />
      </div>
      <p class="score"><span class="unseen">Points this round:</span><b>{score}</b></p>
      {beat && beat.kind !== "same" && (
        <span key={`b${beat.n}`} class={`beat ${beat.kind}`} aria-hidden="true">
          <b>{beat.kind === "found" ? `+${beat.points}` : "×"}</b>
          {beat.kind === "found" && Array.from({ length: big ? 26 : 12 }, (_, i) => (
            <i style={{ "--a": `${(i * 360) / (big ? 26 : 12) + (i % 3) * 9}deg`, "--d": `${(big ? 150 : 100) + (i % 4) * 26}px` }} />
          ))}
        </span>
      )}
    </div>
  );
}
