"use client";
import type { ReactNode } from "react";
import type { Role } from "@sauti/rbac";

export function SectionHead({ title, desc, action }: { title: string; desc: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 22 }}>
      <div>
        <h1 className="serif" style={{ fontWeight: 700, fontSize: 25, margin: 0 }}>{title}</h1>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 7, lineHeight: 1.5 }}>{desc}</div>
      </div>
      {action}
    </div>
  );
}

export function SubHead({ title, desc }: { title: string; desc?: string }) {
  return (
    <div style={{ margin: "26px 0 14px" }}>
      <div className="serif" style={{ fontWeight: 600, fontSize: 18 }}>{title}</div>
      {desc && <div style={{ fontSize: 12.5, color: "var(--faint)", marginTop: 4 }}>{desc}</div>}
    </div>
  );
}

const ROLE_COLORS: Record<Role, [string, string]> = {
  OWNER: ["#FBEDE9", "#A23A2E"], MANAGER: ["#E7F0EA", "#0E5A3B"], FINANCE: ["#E6EEF5", "#2A6F9E"], COORDINATOR: ["#F6EFD9", "#916321"], VIEWER: ["#F1ECE2", "#726A5B"],
};
export const roleTitle = (r: Role) => r[0] + r.slice(1).toLowerCase();

export function RoleBadge({ role }: { role: Role }) {
  const [bg, fg] = ROLE_COLORS[role];
  return <span className="badge" style={{ background: bg, color: fg, padding: "3px 10px" }}>{roleTitle(role)}</span>;
}

/** Radio card (invite roles, wizard positions): bordered card with a round check at the right. */
export function RadioCard({ on, onClick, children, right }: { on: boolean; onClick: () => void; children: ReactNode; right?: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick}
      style={{ display: "flex", alignItems: "center", gap: 13, width: "100%", textAlign: "left", border: `1px solid ${on ? "var(--green-900)" : "var(--border)"}`, borderRadius: 12, padding: "12px 14px", cursor: "pointer", background: on ? "var(--green-wash)" : "var(--card)", fontFamily: "var(--font-sans)", color: "var(--ink)" }}>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {right}
      <span aria-hidden style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, borderRadius: "50%", flexShrink: 0, fontSize: 10, fontWeight: 700, ...(on ? { background: "var(--green-700)", color: "#fff" } : { border: "1.5px solid #CFC7B5" }) }}>{on ? "✓" : ""}</span>
    </button>
  );
}

export function ReadOnlyNote({ children }: { children: ReactNode }) {
  return <div className="mono" style={{ fontSize: 10.5, letterSpacing: ".06em", color: "var(--faint)", marginBottom: 14 }}>🔒 {children}</div>;
}
