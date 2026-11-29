"use client";
/**
 * Candidate PWA runtime: service-worker registration, online state and the last successful load time.
 * External stores (useSyncExternalStore) so server and first client render agree (online, no stale line).
 */
import { useEffect, useSyncExternalStore } from "react";
import { LAST_LOADED_KEY, forcedOffline, parseStored, shouldRegisterSw, staleLabel } from "./pwa";

/* ---------- online (with the instant it last changed, so render stays pure) ---------- */
interface OnlineState { online: boolean; at: Date }
let onlineState: OnlineState | null = null;
const SERVER_ONLINE: OnlineState = { online: true, at: new Date(0) };
const readOnline = (): OnlineState => (onlineState ??= { online: navigator.onLine && !forcedOffline(location.search), at: new Date() });
function subscribeOnline(cb: () => void) {
  const update = () => { onlineState = { online: navigator.onLine && !forcedOffline(location.search), at: new Date() }; cb(); };
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
}
const useOnlineState = () => useSyncExternalStore(subscribeOnline, readOnline, () => SERVER_ONLINE);
export const useOnline = () => useOnlineState().online;

/* ---------- last successful load (per device) ---------- */
let lastLoaded: Date | null | undefined; // undefined = not read yet
const lastSubs = new Set<() => void>();
function readLast(): Date | null {
  if (lastLoaded === undefined) {
    try { lastLoaded = parseStored(localStorage.getItem(LAST_LOADED_KEY)); } catch { lastLoaded = null; }
  }
  return lastLoaded;
}
function markLoaded(d: Date) {
  lastLoaded = d;
  try { localStorage.setItem(LAST_LOADED_KEY, d.toISOString()); } catch { /* private mode: label falls back */ }
  lastSubs.forEach((f) => f());
}
const useLastLoaded = () => useSyncExternalStore((cb) => { lastSubs.add(cb); return () => lastSubs.delete(cb); }, readLast, () => null);

/** "Updated 06:00 · offline" while offline, else null. Uses the device clock (freshness, not app data). */
export function useStaleLine(): string | null {
  const { online, at } = useOnlineState();
  const last = useLastLoaded();
  return staleLabel(online, last, at);
}

/** Mounted once in the /m layout: registers /m/sw.js (scope /m/) and records successful online loads. */
export function PwaRuntime() {
  const online = useOnline();
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !shouldRegisterSw(process.env.NODE_ENV, location.search)) return;
    navigator.serviceWorker.register("/m/sw.js", { scope: "/m/" }).catch(() => { /* unsupported or blocked: app still works online */ });
  }, []);
  useEffect(() => { if (online) markLoaded(new Date()); }, [online]);
  return null;
}

/** The designed stale pill (03 §9.11), rendered under the date eyebrow on Home and Briefing. */
export function StaleLine({ dark }: { dark?: boolean }) {
  const line = useStaleLine();
  if (!line) return null;
  return (
    <div role="status" className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 8, fontSize: 10.5, letterSpacing: ".04em", padding: "4px 9px", borderRadius: 999, background: dark ? "rgba(255,255,255,.08)" : "var(--amber-tint)", color: dark ? "#D8CFBF" : "var(--amber-badge-text)", border: dark ? "1px solid var(--dark-border)" : "1px solid var(--amber-border)" }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--amber)" }} />{line}
    </div>
  );
}
