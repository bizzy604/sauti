import { MOCK_NOW } from "@/mocks/fixtures";

export const now = () => MOCK_NOW;
export const n = (v: number) => v.toLocaleString("en-KE");
export const kes = (cents: number) => "KES " + n(Math.round(cents / 100));
export const signedKes = (cents: number) => (cents >= 0 ? "+" : "−") + kes(Math.abs(cents));

export function rel(iso: string): string {
  const mins = Math.round((now().getTime() - Date.parse(iso)) / 60_000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d <= 14 ? `${d}d ago` : new Date(iso).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });
}

export const date = (iso: string) => new Date(iso).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

/** "+254 722 118 604" for E.164, emails unchanged. */
export const contact = (v: string) => { const m = /^\+254(\d{3})(\d{3})(\d{3})$/.exec(v); return m ? `+254 ${m[1]} ${m[2]} ${m[3]}` : v; };

export const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "b-green", INVITED: "b-amber", SUSPENDED: "b-red", PENDING: "b-amber", ACCEPTED: "b-green", REVOKED: "b-grey", EXPIRED: "b-grey",
  APPROVED: "b-green", REJECTED: "b-red", PENDING_CA: "b-amber", DONE: "b-green", APPLIED: "b-green",
  HEALTHY: "b-green", STANDBY: "b-grey", DEGRADED: "b-amber", DOWN: "b-red",
};
