import { useEffect, useState } from "preact/hooks";
import { Star } from "./parts";

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
const STEPS = ["-40.png", "-60.png", "-96.png", ".webp"];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The picture gets sharper with every pick, and is whole when the round ends. */
export function Picture({ file, alt, score, top, picks, done }: { file: string; alt: string; score: number | null; top: boolean; picks: number; done: boolean }) {
  const goal = done ? 3 : Math.min(picks, 2);
  const [step, setStep] = useState(goal);
  useEffect(() => {
    for (const s of STEPS) new Image().src = asset(`art/${file}${s}`);
  }, [file]);
  useEffect(() => {
    if (step === goal) return;
    const t = setTimeout(() => setStep(still() ? goal : step + Math.sign(goal - step)), 130);
    return () => clearTimeout(t);
  }, [step, goal]);

  return (
    <div class={`plate ${done ? "whole" : ""}`}>
      <div class="frame"><img class={step === 3 ? "" : "blocky"} src={asset(`art/${file}${STEPS[step]}`)} alt={alt} width="640" height="640" /></div>
      {score !== null && <p class="score">{top && <Star />}<span class="unseen">{top ? "Top score! " : ""}Points this round:</span><b>{score}</b></p>}
    </div>
  );
}
