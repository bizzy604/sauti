/**
 * Month-calendar math (03 §9.5). Calendar dates are civil dates ("YYYY-MM-DD"), so weekday maths runs
 * in UTC on the date itself; "today" is derived from an instant in EAT (UTC+3, no DST).
 */
export const DOWS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EAT_OFFSET_MS = 3 * 3_600_000;

export const pad2 = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM" → {year, month (1-12)}; throws on malformed input. */
export function parseMonth(m: string): { year: number; month: number } {
  const r = /^(\d{4})-(\d{2})$/.exec(m);
  const month = r ? Number(r[2]) : 0;
  if (!r || month < 1 || month > 12) throw new Error(`bad month ${m}`);
  return { year: Number(r[1]), month };
}
export const isMonth = (m: string | null | undefined): m is string => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
/** 0 = Sunday. */
export function firstWeekday(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}
export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export interface Cell { day: number; iso: string }
/** Grid of whole weeks: leading/trailing nulls around the month's days. */
export function monthGrid(m: string): { year: number; month: number; offset: number; days: number; cells: (Cell | null)[] } {
  const { year, month } = parseMonth(m);
  const offset = firstWeekday(year, month);
  const days = daysInMonth(year, month);
  const total = Math.ceil((offset + days) / 7) * 7;
  const cells: (Cell | null)[] = [];
  for (let i = 0; i < total; i++) {
    const day = i - offset + 1;
    cells.push(day >= 1 && day <= days ? { day, iso: `${year}-${pad2(month)}-${pad2(day)}` } : null);
  }
  return { year, month, offset, days, cells };
}

export function addMonths(m: string, n: number): string {
  const { year, month } = parseMonth(m);
  const idx = year * 12 + (month - 1) + n;
  return `${Math.floor(idx / 12)}-${pad2((idx % 12) + 1)}`;
}

export const monthLabel = (m: string) => { const { year, month } = parseMonth(m); return `${MONTH_NAMES[month - 1]} ${year}`; };

/** Civil date in EAT for an instant. */
export function todayEAT(at: Date): string {
  return new Date(at.getTime() + EAT_OFFSET_MS).toISOString().slice(0, 10);
}

/** Whole days from a to b (civil dates). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

/** "Thu Jul 02" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number) as [number, number, number];
  return `${DOWS[weekdayOf(iso)]} ${MONTH_NAMES[m - 1]!.slice(0, 3)} ${pad2(d)}`;
}
