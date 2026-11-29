"use client";
/** Notifications centre (03 §10, F-21): bell in the header → popover list (type dot, title, detail, time). */
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSession } from "@/lib/session";
import { rel } from "@/lib/format";
import { useStore } from "@/mocks/store";
import { MOCK_NOW } from "@/mocks/fixtures";
import { deriveNotifications, type Notif } from "./notifications";

/* Read state per workspace (keyed by slug); per tab like the rest of the mock store. */
let readBySlug: Record<string, string[]> = {};
const listeners = new Set<() => void>();
function markRead(slug: string, ids: string[]) {
  readBySlug = { ...readBySlug, [slug]: [...new Set([...(readBySlug[slug] ?? []), ...ids])] };
  listeners.forEach((l) => l());
}
const EMPTY: string[] = [];
function useRead(slug: string): string[] {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => readBySlug[slug] ?? EMPTY, () => EMPTY);
}

export function NotificationsBell() {
  const s = useSession();
  const router = useRouter();
  const slug = s.workspace.slug;
  const incidents = useStore((st) => st.incidents);
  const broadcasts = useStore((st) => st.broadcasts);
  const unmatched = useStore((st) => st.unmatched);
  const erasureRequests = useStore((st) => st.erasureRequests);
  const contacts = useStore((st) => st.contacts);
  const issues = useStore((st) => st.issues);
  const walletCents = useStore((st) => st.walletCents);
  const read = useRead(slug);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);

  const items = useMemo(
    () => deriveNotifications({ incidents, broadcasts, unmatched, erasureRequests, contacts, issues, walletCents },
      { can: s.can, canBilling: s.canAccount("billing.manage"), office: s.workspace.kind === "OFFICE", now: MOCK_NOW }),
    [incidents, broadcasts, unmatched, erasureRequests, contacts, issues, walletCents, s],
  );
  const unread = items.filter((n) => !read.includes(n.id)).length;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const go = (n: Notif) => { markRead(slug, [n.id]); setOpen(false); router.push(`/w/${slug}${n.href}`); };

  return (
    <div style={{ position: "relative" }}>
      <button ref={btn} type="button" onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        style={{ position: "relative", width: 38, height: 38, borderRadius: 9, border: "1px solid var(--border)", background: "var(--card)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span className="mono" aria-hidden style={{ position: "absolute", top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, background: "var(--brick)", color: "#fff", fontSize: 10, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 5px", border: "2px solid var(--card)" }}>{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 39 }} />
          <div role="dialog" aria-label="Notifications" style={{ position: "absolute", right: 0, top: 46, width: 360, maxWidth: "calc(100vw - 24px)", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "var(--shadow-modal)", zIndex: 40, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", padding: "13px 16px", borderBottom: "1px solid var(--divider-head)" }}>
              <h2 className="card-title" style={{ margin: 0, flex: 1, fontSize: 15 }}>Notifications</h2>
              {unread > 0 && <button type="button" onClick={() => markRead(slug, items.map((n) => n.id))} style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: "var(--green-700)", fontWeight: 600, fontSize: 12 }}>Mark all read</button>}
            </div>
            {items.length === 0 ? (
              <div style={{ padding: "28px 16px", textAlign: "center", fontSize: 13, color: "var(--faint)" }}>You&apos;re all caught up.</div>
            ) : (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 6 * 66, overflowY: "auto" }}>
                {items.map((n) => {
                  const isUnread = !read.includes(n.id);
                  return (
                    <li key={n.id}>
                      <button type="button" className="row" onClick={() => go(n)}
                        style={{ display: "flex", gap: 11, width: "100%", textAlign: "left", border: "none", borderBottom: "1px solid var(--divider)", background: isUnread ? "var(--green-wash)" : "transparent", padding: "11px 16px", fontFamily: "var(--font-sans)" }}>
                        <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", background: n.dot, marginTop: 5, flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 12.5, fontWeight: isUnread ? 700 : 500, color: "var(--ink)" }}>{n.title}{isUnread && <span className="sr-only" style={{ position: "absolute", left: -9999 }}> (unread)</span>}</span>
                          <span style={{ display: "block", fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>{n.detail}</span>
                        </span>
                        <span className="mono" style={{ fontSize: 10, color: "var(--faint)", whiteSpace: "nowrap" }}>{rel(n.at)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
