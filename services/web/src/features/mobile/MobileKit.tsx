"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useSession } from "@/lib/session";

/* ---- candidate confirmations (POST /events/{id}/candidate-confirm), kept per tab like the mock store ---- */
let confirmed = new Set<string>();
const subs = new Set<() => void>();
export function confirmAttendance(eventId: string) { confirmed = new Set(confirmed).add(eventId); subs.forEach((f) => f()); }
export function useConfirmed(eventId: string | undefined) {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => !!eventId && confirmed.has(eventId), () => false);
}

/** Mobile column: 430px max, safe-area padding, two-item bottom bar (Home, Briefing). Theme follows the route. */
export function MobileShell({ children }: { children: ReactNode }) {
  const s = useSession();
  const path = usePathname();
  const dark = path.endsWith("/briefing");
  const base = `/m/${s.workspace.slug}`;
  const items: [string, string, string][] = [[base, "Home", "⌂"], [`${base}/briefing`, "Briefing", "✦"]];
  return (
    <div style={{ minHeight: "100vh", background: dark ? "#0B0907" : "#E9E2D3", display: "flex", justifyContent: "center" }}>
      <div style={{ width: 430, maxWidth: "100%", minHeight: "100vh", background: dark ? "var(--dark-bg-2)" : "#F4EFE4", display: "flex", flexDirection: "column", paddingTop: "env(safe-area-inset-top)" }}>
        <div style={{ flex: 1 }}>{children}</div>
        <nav aria-label="Candidate" style={{ position: "sticky", bottom: 0, display: "flex", background: dark ? "#1A1611" : "var(--card)", borderTop: `1px solid ${dark ? "var(--dark-border)" : "var(--border)"}`, paddingBottom: "env(safe-area-inset-bottom)" }}>
          {items.map(([href, label, icon]) => {
            const on = path === href;
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined}
                style={{ flex: 1, textAlign: "center", padding: "10px 0 12px", textDecoration: "none", fontSize: 11, fontWeight: on ? 700 : 500, color: on ? (dark ? "var(--green-300)" : "var(--green-900)") : (dark ? "var(--dark-muted)" : "var(--faint)") }}>
                <div style={{ fontSize: 18, lineHeight: 1 }}>{icon}</div>{label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

/** Avatar with menu: Open full app, Sign out (03 §9.11 delta: avatar menu added). */
export function MobileAvatar({ dark }: { dark?: boolean }) {
  const s = useSession();
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <button aria-label="Account menu" aria-expanded={open} onClick={() => setOpen(!open)} className="serif"
        style={{ width: 44, height: 44, borderRadius: 13, background: dark ? "var(--green-700)" : "var(--green-900)", color: "var(--cream-2)", border: "none", fontWeight: 700, fontSize: 18, cursor: "pointer" }}>{s.workspace.mark}</button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 39 }} />
          <div role="menu" style={{ position: "absolute", right: 0, top: 50, width: 220, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "var(--shadow-modal)", padding: 6, zIndex: 40 }}>
            <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--divider)" }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink)" }}>{s.workspace.candidateName}</div>
              <div className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{s.workspace.name}</div>
            </div>
            <Link role="menuitem" href={`/w/${s.workspace.slug}/overview`} style={{ display: "block", padding: "10px", fontSize: 13, color: "var(--ink)", textDecoration: "none" }}>Open full app →</Link>
            <Link role="menuitem" href="/login" style={{ display: "block", padding: "10px", fontSize: 13, color: "var(--brick)", textDecoration: "none" }}>Sign out</Link>
          </div>
        </>
      )}
    </div>
  );
}

/** Bottom sheet (View brief, Ask why). Escape or backdrop closes. */
export function BottomSheet({ title, eyebrow, onClose, children, dark }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode; dark?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "var(--overlay)", zIndex: 50, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        style={{ width: 430, maxWidth: "100%", maxHeight: "86vh", overflowY: "auto", background: dark ? "var(--dark-card)" : "var(--paper)", color: dark ? "var(--dark-text)" : "var(--ink)", borderRadius: "22px 22px 0 0", padding: "10px 20px calc(22px + env(safe-area-inset-bottom))", boxShadow: "var(--shadow-modal)" }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: dark ? "var(--dark-border)" : "var(--border-btn)", margin: "0 auto 14px" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
          <div>
            {eyebrow && <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: dark ? "#7FB597" : "var(--brick)" }}>{eyebrow}</div>}
            <div className="serif" style={{ fontWeight: 700, fontSize: 20, marginTop: 3 }}>{title}</div>
          </div>
          <button aria-label="Close" onClick={onClose} style={{ border: "none", background: dark ? "rgba(255,255,255,.08)" : "var(--cream)", color: dark ? "var(--dark-muted)" : "var(--muted)", width: 32, height: 32, borderRadius: 8, cursor: "pointer", fontSize: 16 }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}
