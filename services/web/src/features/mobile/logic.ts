/** Candidate mobile pure logic (01 F-17). Deterministic; tested in logic.test.ts. */
import { WARDS, type CampaignEvent, type Ward } from "@/mocks/fixtures";
import { band } from "@/lib/geo";

/** New supporters per day, last 28 days (fixture, oldest first). The last 7 sum to SUPPORTER_STATS.weekDelta (318). */
export const DAILY_NEW_SUPPORTERS = [18, 20, 17, 22, 19, 21, 20, 18, 23, 19, 20, 22, 21, 20, 22, 25, 24, 28, 30, 33, 35, 38, 40, 44, 42, 48, 51, 55];

export type Momentum = { label: "▲ Strong" | "Steady" | "▼ Slipping"; tone: "up" | "flat" | "down"; growthPct: number };

/** Momentum: new supporters in the last 14 days vs the previous 14. > +10% Strong, within ±10% Steady, < −10% Slipping. */
export function momentum(daily: number[]): Momentum {
  const last = daily.slice(-14).reduce((a, b) => a + b, 0);
  const prev = daily.slice(-28, -14).reduce((a, b) => a + b, 0);
  const growthPct = prev === 0 ? (last > 0 ? 100 : 0) : Math.round(((last - prev) / prev) * 1000) / 10;
  if (growthPct > 10) return { label: "▲ Strong", tone: "up", growthPct };
  if (growthPct < -10) return { label: "▼ Slipping", tone: "down", growthPct };
  return { label: "Steady", tone: "flat", growthPct };
}

/** 14 sparkline bar heights as % of the max (min 8% so a zero day stays visible). */
export function sparkline(daily: number[]): number[] {
  const last = daily.slice(-14);
  const max = Math.max(1, ...last);
  return last.map((v) => Math.max(8, Math.round((v / max) * 100)));
}

/** Ground Strength: strongest ward, a mid ward, and the weakest ward (the 3 most notable). */
export function notableWards(wards: Ward[] = WARDS): Ward[] {
  const sorted = [...wards].sort((a, b) => b.coverage - a.coverage);
  if (sorted.length <= 3) return sorted;
  const strongest = sorted[0]!, weakest = sorted[sorted.length - 1]!;
  const mid = sorted.find((w) => band("coverage", w) === 1 && w !== strongest) ?? sorted[1]!;
  return [strongest, mid, weakest];
}

/** The candidate's next event on or after today (YYYY-MM-DD compare). */
export function nextEvent(events: CampaignEvent[], todayIso: string): CampaignEvent | undefined {
  return [...events].filter((e) => e.date >= todayIso).sort((a, b) => a.date.localeCompare(b.date))[0];
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** EAT calendar date of an instant: "Sunday · 28 June" (fixes the prototype's Saturday, 03 §6.2). */
export function greetingDate(d: Date): string {
  const eat = new Date(d.getTime() + 3 * 3_600_000);
  return `${WEEKDAYS[eat.getUTCDay()]} · ${eat.getUTCDate()} ${MONTHS_LONG[eat.getUTCMonth()]}`;
}

/** "2026-07-02" → "Thu Jul 02" (fixes the prototype's "Wed Jul 02"). */
export function shortDate(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** War chest: % of goal, clamped 0–100, null when no goal is set (card hidden). */
export function goalPct(raisedKes: number, goalKes: number): number | null {
  if (!goalKes || goalKes <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((raisedKes / goalKes) * 100)));
}
