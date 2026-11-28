"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Capability, Role } from "@sauti/rbac";
import { WALLET } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { useSession } from "@/lib/session";
import { daysToPoll, n } from "@/lib/format";
import { Icon } from "./icons";
import { GlobalSearch } from "@/features/search/GlobalSearch";
import { NotificationsBell } from "@/features/notifications/NotificationsBell";

interface NavItem { key: string; label: string; icon: string; cap: Capability; tab?: boolean }
const CAMPAIGN_NAV: NavItem[] = [
  { key: "overview", label: "Overview", icon: "overview", cap: "dashboard.view", tab: true },
  { key: "supporters", label: "Supporters", icon: "supporters", cap: "supporters.read", tab: true },
  { key: "messages", label: "Messages", icon: "messages", cap: "messages.read", tab: true },
  { key: "field-ops", label: "Field Ops", icon: "fieldops", cap: "fieldops.read", tab: true },
  { key: "events", label: "Events", icon: "events", cap: "events.read", tab: true },
  { key: "agents", label: "Agents", icon: "agents", cap: "fieldops.read", tab: true },
  { key: "geo", label: "Geo-Intelligence", icon: "geo", cap: "geo.read", tab: true },
  { key: "donors", label: "Donors", icon: "donors", cap: "donors.log", tab: true },
];
const OFFICE_NAV: NavItem[] = [
  { key: "crm", label: "Constituent CRM", icon: "crm", cap: "crm.read" },
  { key: "constituents", label: "Constituents", icon: "supporters", cap: "supporters.read" },
  { key: "geo", label: "Geo-Intelligence", icon: "geo", cap: "geo.read" },
];

function useSection() {
  const path = usePathname();
  return path.split("/")[3] ?? "overview";
}

export function Rail() {
  const s = useSession();
  const section = useSection();
  const base = `/w/${s.workspace.slug}`;
  const nav = (s.workspace.kind === "OFFICE" ? OFFICE_NAV : CAMPAIGN_NAV).filter((i) => s.can(i.cap));
  const workspaces = useStore((st) => st.workspaces);
  const office = workspaces.find((w) => w.accountId === s.workspace.accountId && w.kind === "OFFICE" && w.status === "ACTIVE");
  const [menu, setMenu] = useState(false);
  return (
    <aside aria-label="Main navigation" style={{ width: 76, flexShrink: 0, background: "var(--card)", borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 0", gap: 7, position: "sticky", top: 0, height: "100vh", zIndex: 6 }}>
      <Link href={`${base}/${s.workspace.kind === "OFFICE" ? "crm" : "overview"}`} aria-label="Sauti home" className="serif" style={{ textDecoration: "none", width: 42, height: 42, borderRadius: 10, background: "var(--green-900)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 23, color: "var(--cream-2)", marginBottom: 16 }}>S</Link>
      {nav.map((i) => <RailLink key={i.key} href={`${base}/${i.key}`} label={i.label} icon={i.icon} active={section === i.key} />)}
      {s.workspace.kind === "CAMPAIGN" && office && <RailLink href={`/w/${office.slug}/crm`} label="Constituent CRM" icon="crm" active={false} />}
      <div style={{ flex: 1 }} />
      <RailLink href={`${base}/settings`} label="Settings" icon="settings" active={section === "settings"} />
      <div style={{ position: "relative" }}>
        <button aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu(!menu)} style={{ width: 36, height: 36, borderRadius: 9, background: "var(--brick)", border: "none", fontWeight: 700, fontSize: 13, color: "var(--cream-2)", cursor: "pointer" }}>{s.user.initials}</button>
        {menu && <AccountMenu onClose={() => setMenu(false)} />}
      </div>
    </aside>
  );
}

function RailLink({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <Link href={href} title={label} aria-label={label} aria-current={active ? "page" : undefined} className="nav-item" style={{ position: "relative" }}>
      <Icon name={icon} />
      {active && <span style={{ position: "absolute", right: 5, top: 5, width: 6, height: 6, borderRadius: "50%", background: "var(--brick)" }} />}
    </Link>
  );
}

function AccountMenu({ onClose }: { onClose: () => void }) {
  const s = useSession();
  const roles: Role[] = ["OWNER", "MANAGER", "FINANCE", "COORDINATOR", "VIEWER"];
  return (
    <div role="menu" style={{ position: "absolute", left: 46, bottom: 0, width: 250, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "var(--shadow-modal)", padding: 8, zIndex: 40 }} onMouseLeave={onClose}>
      <div style={{ padding: "8px 10px 10px", borderBottom: "1px solid var(--divider)" }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{s.user.name}</div>
        <div className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{s.user.email}</div>
      </div>
      <Link href="/account/profile" className="row" style={{ display: "block", padding: "9px 10px", fontSize: 13, color: "var(--ink)", textDecoration: "none", borderRadius: 7 }}>Profile</Link>
      <Link href="/account/security" className="row" style={{ display: "block", padding: "9px 10px", fontSize: 13, color: "var(--ink)", textDecoration: "none", borderRadius: 7 }}>Security · 2FA · sessions</Link>
      <div style={{ padding: "8px 10px 4px" }} className="eyebrow">Preview as role (dev)</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: "0 8px 8px" }}>
        {roles.map((r) => (
          <button key={r} className="chip chip-sm" aria-pressed={s.role === r} onClick={() => s.setPreviewRole(r === s.workspace.role ? null : r)} style={{ fontSize: 10.5, padding: "4px 7px" }}>{r}</button>
        ))}
      </div>
      <Link href="/login" className="row" style={{ display: "block", padding: "9px 10px", fontSize: 13, color: "var(--brick)", textDecoration: "none", borderRadius: 7 }}>Sign out</Link>
    </div>
  );
}

/**
 * Per-route header (03 §4). `search` is a scoped list filter; `globalSearch` shows the global search field
 * (Overview). Ctrl K opens global search on every screen; the notifications bell is always present.
 */
export function AppHeader({ search, globalSearch, actions, tabs = true, title, subtitle, dotColor }: { search?: { placeholder: string; value: string; onChange: (v: string) => void }; globalSearch?: boolean; actions?: ReactNode; tabs?: boolean; title?: ReactNode; subtitle?: string; dotColor?: string }) {
  const s = useSession();
  const w = s.workspace;
  const status = w.status === "ARCHIVED" ? "ARCHIVED · READ-ONLY" : "ACTIVE";
  const sub = subtitle ?? (w.status === "ARCHIVED" ? `${w.area.toUpperCase()} · ${status}` : `${w.area.toUpperCase()} · ${status} · ${daysToPoll(w.electionDate)} DAYS TO POLL`);
  return (
    <>
      <header style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 32px", borderBottom: "1px solid var(--border)", background: "var(--card)", position: "sticky", top: 0, zIndex: 5 }}>
        <Switcher title={title ?? w.name} sub={sub} dot={dotColor ?? (w.status === "ARCHIVED" ? "#B5AC99" : "#5BBF8A")} />
        <div style={{ flex: 1 }} />
        {search && (
          <label style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--cream)", borderRadius: 7, padding: "9px 13px", width: 270, color: "var(--faint)", fontSize: 13 }}>
            <span aria-hidden>⌕</span>
            <input aria-label={search.placeholder} placeholder={search.placeholder} value={search.value} onChange={(e) => search.onChange(e.target.value)} style={{ border: "none", background: "transparent", outline: "none", flex: 1, fontSize: 13, color: "var(--ink)", fontFamily: "var(--font-sans)" }} />
          </label>
        )}
        <GlobalSearch showField={!!globalSearch && !search} />
        <NotificationsBell />
        {actions}
      </header>
      {w.status === "ARCHIVED" && (
        <div role="note" className="mono" style={{ background: "var(--amber-tint)", color: "var(--amber-badge-text)", borderBottom: "1px solid var(--amber-border)", padding: "8px 32px", fontSize: 11, letterSpacing: ".08em", fontWeight: 600 }}>ARCHIVED · READ-ONLY — this campaign is preserved permanently; changes are disabled.</div>
      )}
      {tabs && w.kind === "CAMPAIGN" && <TabStrip />}
    </>
  );
}

function TabStrip() {
  const s = useSession();
  const section = useSection();
  return (
    <nav aria-label="Sections" style={{ display: "flex", gap: 28, padding: "0 32px", borderBottom: "1px solid var(--border)", background: "var(--card)", fontSize: 13.5, overflowX: "auto" }}>
      {CAMPAIGN_NAV.filter((i) => i.tab && s.can(i.cap)).map((i) => {
        const active = section === i.key;
        return (
          <Link key={i.key} href={`/w/${s.workspace.slug}/${i.key}`} aria-current={active ? "page" : undefined}
            style={{ textDecoration: "none", padding: "14px 0", whiteSpace: "nowrap", color: active ? "var(--green-900)" : "var(--faint)", fontWeight: active ? 600 : 400, borderBottom: active ? "2px solid var(--green-900)" : "2px solid transparent" }}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Switcher({ title, sub, dot }: { title: ReactNode; sub: string; dot: string }) {
  const s = useSession();
  const router = useRouter();
  const workspaces = useStore((st) => st.workspaces);
  const accounts = useStore((st) => st.accounts);
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" style={{ display: "flex", alignItems: "center", gap: 11, cursor: "pointer", background: "none", border: "none", textAlign: "left", padding: 0 }}>
        <span style={{ width: 9, height: 9, borderRadius: "50%", background: dot, boxShadow: `0 0 0 3px ${dot}2e` }} />
        <span>
          <span className="serif" style={{ display: "block", fontWeight: 700, fontSize: 17, lineHeight: 1, color: "var(--ink)" }}>{title}</span>
          <span className="mono" style={{ display: "block", fontSize: 10, letterSpacing: ".1em", color: "var(--faint)", marginTop: 3 }}>{sub}</span>
        </span>
        <span style={{ color: "var(--fainter-deco)", marginLeft: 4 }}>⌄</span>
      </button>
      {open && (
        <div role="menu" onMouseLeave={() => setOpen(false)} style={{ position: "absolute", top: 46, left: 0, width: 340, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, boxShadow: "var(--shadow-modal)", padding: 8, zIndex: 40 }}>
          {accounts.map((a) => (
            <div key={a.id}>
              <div className="eyebrow" style={{ padding: "8px 10px 4px" }}>{a.name}</div>
              {!workspaces.some((w) => w.accountId === a.id) && (
                <Link href={`/start?account=${a.id}`} className="row" style={{ display: "block", padding: "8px 10px", fontSize: 12.5, color: "var(--green-700)", fontWeight: 600, textDecoration: "none", borderRadius: 8 }}>No workspaces yet · Set up your first campaign →</Link>
              )}
              {workspaces.filter((w) => w.accountId === a.id).map((w) => (
                <button key={w.id} role="menuitem" className="row" onClick={() => { setOpen(false); router.push(`/w/${w.slug}/${w.kind === "OFFICE" ? "crm" : "overview"}`); }}
                  style={{ display: "flex", width: "100%", gap: 10, alignItems: "center", padding: "8px 10px", border: "none", background: w.slug === s.workspace.slug ? "var(--cream)" : "transparent", borderRadius: 8, textAlign: "left" }}>
                  <span style={{ width: 30, height: 30, borderRadius: 8, background: w.markBg, color: w.markFg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 11 }}>{w.mark}</span>
                  <span style={{ flex: 1 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 600 }}>{w.name}</span>
                    <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{w.kind === "OFFICE" ? "OFFICE" : "CAMPAIGN"} · {w.role}</span>
                  </span>
                  <span className={`badge ${w.status === "ARCHIVED" ? "b-grey" : w.slug === s.workspace.slug ? "b-green" : "b-amber"}`} style={{ fontSize: 9 }}>{w.slug === s.workspace.slug ? "CURRENT" : w.status}</span>
                </button>
              ))}
            </div>
          ))}
          {s.canAccount("campaign.create") && (
            <Link href={`/w/${s.workspace.slug}/settings?section=campaigns&new=1`} style={{ display: "block", padding: "9px 10px", fontSize: 12.5, fontWeight: 600, color: "var(--green-700)", textDecoration: "none" }}>＋ New campaign</Link>
          )}
        </div>
      )}
    </div>
  );
}

export function SmsUnitsPill() {
  const wallet = useStore((st) => st.walletCents);
  const units = Math.floor(wallet / WALLET.smsRateCents);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--green-tint)", border: "1px solid var(--green-tint-border)", borderRadius: 7, padding: "8px 12px" }}>
      <span className="mono" style={{ fontWeight: 600, fontSize: 13, color: "var(--green-700)" }}>{n(units)}</span>
      <span className="mono" style={{ fontSize: 10.5, color: "var(--sms-pill-text)" }}>SMS UNITS</span>
    </div>
  );
}

export function Page({ children, max = 1680, pad = "24px 32px 40px" }: { children: ReactNode; max?: number; pad?: string }) {
  return <div style={{ padding: pad, maxWidth: max, width: "100%" }}>{children}</div>;
}
