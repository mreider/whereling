import { useEffect, useState } from "preact/hooks";

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const STEPS = ["-12.png", "-22.png", "-44.png", ".webp"];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The picture is the pot: sharper with every right answer, whole once banked, in pieces when lost. */
export function Picture({ file, alt, stake, status, gain, shrug }: {
  file: string;
  alt: string;
  stake: number;
  status: "open" | "banked" | "lost";
  /** Points from the last answer, with a number that changes each time. */
  gain?: { points: number; n: number };
  shrug: boolean;
}) {
  const goal = status === "banked" ? 3 : stake >= 40 ? 2 : stake > 0 ? 1 : 0;
  const [step, setStep] = useState(goal);
  useEffect(() => {
    for (const s of STEPS) new Image().src = asset(`art/${file}${s}`);
  }, [file]);
  useEffect(() => {
    if (step === goal) return;
    const t = setTimeout(() => setStep(still() ? goal : step + Math.sign(goal - step)), 130);
    return () => clearTimeout(t);
  }, [step, goal]);

  const heat = status === "banked" ? "safe" : stake >= 40 ? "hot" : stake > 0 ? "warm" : "cold";
  return (
    <div class={`pot ${status} ${heat}`}>
      {status === "lost" ? (
        <div class="shards" role="img" aria-label={`${alt}, in pieces`}>
          {Array.from({ length: 25 }, (_, i) => {
            const r = Math.floor(i / 5), c = i % 5, j = ((r * 7 + c * 11) % 9) - 4;
            return (
              <i style={{
                left: `${c * 20}%`, top: `${r * 20}%`,
                backgroundImage: `url(${asset(`art/${file}-44.png`)})`, backgroundPosition: `${c * 25}% ${r * 25}%`,
                transform: `translate(${(c - 2) * 20 + j * 6}%, ${(r - 1) * 11 + r * r * 3 + j * 4}%) rotate(${j * 9}deg)`,
              }} />
            );
          })}
        </div>
      ) : (
        <div class="frame"><img key={gain?.n ?? 0} class={gain ? (gain.points >= 100 ? "boom" : "pop") : ""} src={asset(`art/${file}${STEPS[step]}`)} alt={alt} width="640" height="640" /></div>
      )}
      <p class="stake">
        {status === "banked" && <svg width="20" height="22" viewBox="0 0 11 12" aria-hidden="true"><path d="M3 1h5v1h1v3h1v7H1V5h1V2h1zM4 2v3h3V2zM5 7v3h1V7z" /></svg>}
        <b>{stake}</b>
      </p>
      {gain && status === "open" && <span key={`g${gain.n}`} class="gain" aria-hidden="true">+{gain.points}</span>}
      {shrug && <span class="shrug" aria-hidden="true">=</span>}
    </div>
  );
}
