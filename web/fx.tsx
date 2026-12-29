import { useEffect, useState } from "preact/hooks";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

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

const PAPER = ["#5fe3ff", "#7df58b", "#ff86d4", "#ffd23f", "#ffffff", "#ff5c6c"];
/** Square paper: two bursts from the sides, then a shower from above. It cleans up after itself. */
export function confetti(layer: HTMLElement | null, count = 150) {
  if (!layer || still()) return;
  const { width: w, height: h } = layer.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const bit = document.createElement("i"), shower = i % 5 > 2, left = i % 2 === 0, size = 6 + (i % 3) * 3;
    bit.className = "paper";
    bit.style.cssText = `width:${size}px;height:${i % 4 ? size : size * 2}px;background:${PAPER[i % PAPER.length]}`;
    layer.appendChild(bit);
    const x0 = shower ? Math.random() * w : left ? -10 : w + 10, y0 = shower ? -20 : h * 0.62;
    const x1 = shower ? x0 : x0 + (left ? 1 : -1) * w * (0.1 + 0.75 * Math.random()), y1 = shower ? h * 0.2 : h * (0.02 + 0.4 * Math.random());
    const x2 = x1 + (Math.random() - 0.5) * 140, turn = (Math.random() - 0.5) * 1440;
    const at = (x: number, y: number, r: number) => `translate(${Math.round(x)}px, ${Math.round(y)}px) rotate(${Math.round(r)}deg)`;
    bit.animate(
      [{ transform: at(x0, y0, 0), easing: "cubic-bezier(0.1, 0.8, 0.4, 1)" }, { transform: at(x1, y1, turn / 2), offset: shower ? 0.15 : 0.28, easing: "cubic-bezier(0.4, 0, 0.8, 0.6)" }, { transform: at(x2, h + 30, turn) }],
      { duration: 2300 + Math.random() * 1500, delay: (shower ? 350 : 0) + Math.random() * 500, fill: "both" },
    ).finished.then(() => bit.remove(), () => bit.remove());
  }
}
