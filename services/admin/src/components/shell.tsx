"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { STAFF } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";

const NAV = [
  { href: "/accounts", label: "Accounts", icon: "▦" },
  { href: "/sender-ids", label: "Sender IDs", icon: "✉" },
  { href: "/requests", label: "Data requests", icon: "⚖" },
  { href: "/health", label: "Health", icon: "♥" },
  { href: "/audit", label: "Audit log", icon: "☰" },
];

/** Console chrome: dark sidebar (distinct from the candidate app's rail, so staff always know where they are). */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const pendingSid = useStore((s) => s.senderIds.filter((x) => x.status === "PENDING_CA").length);
  const pendingDsr = useStore((s) => s.dsrs.filter((x) => x.status === "PENDING").length);
  const counts: Record<string, number> = { "/sender-ids": pendingSid, "/requests": pendingDsr };
  return (
    <div style={{ minHeight: "100vh", display: "flex" }}>
      <aside aria-label="Console navigation" style={{ width: 232, flexShrink: 0, background: "var(--dark-bg)", color: "var(--dark-text)", display: "flex", flexDirection: "column", padding: "20px 14px", position: "sticky", top: 0, height: "100vh" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "0 6px 22px" }}>
          <span className="serif" style={{ width: 36, height: 36, borderRadius: 9, background: "var(--green-900)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 20, color: "var(--cream-2)" }}>S</span>
          <span>
            <span className="serif" style={{ display: "block", fontWeight: 700, fontSize: 16 }}>Sauti</span>
            <span className="mono" style={{ display: "block", fontSize: 9.5, letterSpacing: ".12em", color: "var(--dark-muted)" }}>PLATFORM CONSOLE</span>
          </span>
        </div>
        <nav style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {NAV.map((i) => {
            const active = path === i.href || path.startsWith(i.href + "/");
            return (
              <Link key={i.href} href={i.href} className="adm-nav" aria-current={active ? "page" : undefined}>
                <span aria-hidden style={{ width: 18, textAlign: "center", opacity: 0.8 }}>{i.icon}</span>
                <span style={{ flex: 1 }}>{i.label}</span>
                {counts[i.href] ? <span className="mono" style={{ fontSize: 10, background: "var(--brick)", color: "#fff", borderRadius: 999, padding: "1px 7px" }}>{counts[i.href]}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div style={{ flex: 1 }} />
        <div style={{ borderTop: "1px solid var(--dark-border)", paddingTop: 14, display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ width: 32, height: 32, borderRadius: 8, background: "var(--brick)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 12, color: "var(--cream-2)" }}>{STAFF.initials}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 12.5, fontWeight: 600 }}>{STAFF.name}</span>
            <span className="mono" style={{ display: "block", fontSize: 9.5, color: "var(--dark-muted)" }}>PLATFORM ADMIN · 2FA</span>
          </span>
          <Link href="/login" title="Sign out" aria-label="Sign out" style={{ color: "var(--dark-muted)", textDecoration: "none", fontSize: 16 }}>⏻</Link>
        </div>
      </aside>
      <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>{children}</main>
    </div>
  );
}

export function ConsoleHeader({ title, sub, actions, back }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header style={{ background: "var(--card)", borderBottom: "1px solid var(--border)", padding: "18px 32px", display: "flex", alignItems: "center", gap: 16, position: "sticky", top: 0, zIndex: 5 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        {back && <Link href={back.href} className="mono" style={{ fontSize: 10.5, color: "var(--green-700)", textDecoration: "none", letterSpacing: ".06em" }}>← {back.label.toUpperCase()}</Link>}
        <h1 className="h1" style={{ fontSize: 24, marginTop: back ? 4 : 0 }}>{title}</h1>
        {sub && <div style={{ fontSize: 12.5, color: "var(--faint)", marginTop: 4 }}>{sub}</div>}
      </div>
      {actions}
    </header>
  );
}

export function Body({ children }: { children: ReactNode }) {
  return <div style={{ padding: "24px 32px 48px", maxWidth: 1400, width: "100%" }}>{children}</div>;
}
