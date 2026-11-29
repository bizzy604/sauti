/**
 * Candidate PWA pure helpers (03 §9.11 offline: "shows *Updated 06:00 · offline* when stale").
 * Deterministic; tested in pwa.test.ts. The React hooks that feed them live in PwaKit.tsx.
 */

/** HH:MM in East Africa Time (UTC+3, no DST) for an instant. */
export function eatClock(d: Date): string {
  const eat = new Date(d.getTime() + 3 * 3_600_000);
  return `${String(eat.getUTCHours()).padStart(2, "0")}:${String(eat.getUTCMinutes()).padStart(2, "0")}`;
}

/**
 * The stale line, or null when online. Offline with a known last load: "Updated 06:00 · offline";
 * offline before any successful load on this device: "Offline · not updated yet".
 * A last load on an earlier EAT day adds the date: "Updated Sat 06:00 · offline".
 */
export function staleLabel(online: boolean, lastLoaded: Date | null, now: Date): string | null {
  if (online) return null;
  if (!lastLoaded) return "Offline · not updated yet";
  const day = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
  const prefix = day(lastLoaded) === day(now) ? "" : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(lastLoaded.getTime() + 3 * 3_600_000).getUTCDay()] + " ";
  return `Updated ${prefix}${eatClock(lastLoaded)} · offline`;
}

/** Why a network action is unavailable, or null when it can run. */
export function offlineReason(online: boolean, action: "confirm" | "assign"): string | null {
  if (online) return null;
  return action === "confirm" ? "Reconnect to confirm" : "Reconnect to assign agents";
}

/** Register the service worker in production, or on any build with `?sw=1` (review/testing). */
export function shouldRegisterSw(env: string | undefined, search: string): boolean {
  return env === "production" || new URLSearchParams(search).get("sw") === "1";
}

/** `?offline=1` simulates offline for design review without unplugging (never set in production links). */
export function forcedOffline(search: string): boolean {
  return new URLSearchParams(search).get("offline") === "1";
}

export const LAST_LOADED_KEY = "sauti:m:lastLoaded";

/** Parse a stored timestamp defensively (storage may hold junk from an older build). */
export function parseStored(v: string | null): Date | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t) : null;
}
