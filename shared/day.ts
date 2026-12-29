/** The day everyone is playing. It changes at midnight in New York, for the whole world. */
const NEW_YORK = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const dayOf = (ms: number) => NEW_YORK.format(ms);

const DAY = 86_400_000;
/** Day 1, when the game went online. */
const FIRST = Date.parse("2026-12-28T00:00Z");
export const dayNumber = (day: string) => Math.round((Date.parse(`${day}T00:00Z`) - FIRST) / DAY) + 1;

/** When the day after this one starts. New York is 4 or 5 hours behind UTC, depending on the season. */
export function endOf(day: string): number {
  const next = Date.parse(`${day}T00:00Z`) + DAY, summer = next + 4 * 3_600_000;
  return dayOf(summer) > day ? summer : summer + 3_600_000;
}
/** "Day 12, Jan 8" */
export const dayLabel = (day: string) => `Day ${dayNumber(day)}, ${new Date(`${day}T00:00Z`).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" })}`;
