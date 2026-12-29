import { bonus, type Round } from "../shared/engine";
import { Count } from "./fx";
import { lookOf } from "./parts";

export interface Stretch { look: string; points: number }
/** Every answer that earned something, in order. The extra for naming every country is its own stretch. */
export const stretches = (rounds: Round[]): Stretch[] =>
  rounds.flatMap((r) => [...r.guesses.map((g) => ({ look: lookOf(g) as string, points: g.points ?? 0 })), { look: "extra", points: bonus(r) }]).filter((s) => s.points > 0);

/**
 * The day's points as a power bar. Its full length is the most anyone could score today. Each answer adds
 * a stretch in the color of its level, so the bar also shows how the points were made.
 */
export function Power({ list, of, fresh = list.length, big = false, bare = false }: { list: Stretch[]; of: number; /** Stretches from here on have just been won, and grow into place. */ fresh?: number; big?: boolean; /** Without the numbers, where they are already shown. */ bare?: boolean }) {
  const have = list.reduce((t, s) => t + s.points, 0), full = Math.max(of, have, 1), pct = (n: number) => `${(n / full) * 100}%`;
  return (
    <div class={`power ${big ? "big" : ""} ${have >= full ? "max" : ""}`}>
      <div class="tube" role="progressbar" aria-label="Points today" aria-valuemin={0} aria-valuemax={full} aria-valuenow={have} aria-valuetext={`${have} of ${full} possible points`}>
        {list.map((s, i) => <i key={i} class={`fuel ${s.look} ${i >= fresh ? "fresh" : ""}`} style={{ width: pct(s.points), animationDelay: `${450 + (i - fresh) * 220}ms` }} />)}
        <i class="tip" />
        <span class="sheen" style={{ width: pct(have) }} />
      </div>
      {!bare && <p class="tally" aria-hidden="true"><b><Count to={have} /></b><span>/{full}</span></p>}
    </div>
  );
}
