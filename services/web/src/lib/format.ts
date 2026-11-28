import { MOCK_NOW } from "@/mocks/fixtures";

/** The app clock. Mocks freeze it at MOCK_NOW (03 §6.2); the real app will use Date.now(). */
export const now = () => MOCK_NOW;

export const n = (v: number) => v.toLocaleString("en-KE");
export const compact = (v: number) => (v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : String(v));
export const kes = (cents: number) => "KES " + n(Math.round(cents / 100));
export const kesShort = (cents: number) => "KES " + compact(Math.round(cents / 100));

/** Whole days from today (EAT) to the election date, rounded up. */
export function daysToPoll(electionDate: string): number {
  const end = new Date(electionDate + "T00:00:00+03:00").getTime();
  const start = new Date(now().toISOString().slice(0, 10) + "T00:00:00+03:00").getTime();
  return Math.max(0, Math.ceil((end - start) / 86_400_000));
}

export function rel(iso: string): string {
  const mins = Math.round((now().getTime() - new Date(iso).getTime()) / 60_000);
  if (mins < 60) return `${Math.max(mins, 1)}m`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return d <= 7 ? `${d}d` : new Date(iso).toLocaleDateString("en-KE", { month: "short", day: "2-digit" });
}

export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
