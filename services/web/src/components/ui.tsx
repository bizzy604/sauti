"use client";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { Consent } from "@/mocks/fixtures";

export function Avatar({ text, bg, fg, size = 32, radius = 8 }: { text: string; bg: string; fg: string; size?: number; radius?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: radius, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size >= 44 ? 17 : 11, flexShrink: 0 }}>
      {text}
    </div>
  );
}

/** Avatar palette encodes consent for contacts (03 §3.5). */
export const consentPalette = (c: Consent) =>
  c === "OPTED_IN" ? { bg: "#E7F0EA", fg: "#0E5A3B" } : c === "REVOKED" ? { bg: "#FBEDE9", fg: "#A23A2E" } : c === "OPTED_OUT" ? { bg: "#F1ECE2", fg: "#726A5B" } : { bg: "#F6EFD9", fg: "#916321" };

export function ConsentBadge({ c }: { c: Consent }) {
  const cls = c === "OPTED_IN" ? "b-green" : c === "PENDING" ? "b-amber" : c === "REVOKED" ? "b-red" : "b-grey";
  return <span className={`badge ${cls}`}>{c}</span>;
}

export function StatTile({ label, value, sub, color, subColor }: { label: string; value: ReactNode; sub?: ReactNode; color?: string; subColor?: string }) {
  return (
    <div className="card" style={{ borderRadius: 12, padding: "15px 17px" }}>
      <div className="eyebrow">{label}</div>
      <div style={{ fontWeight: 700, fontSize: 24, margin: "6px 0 3px", letterSpacing: "-.02em", color: color ?? "var(--ink)" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: subColor ?? "var(--faint)", fontWeight: subColor ? 600 : 400 }}>{sub}</div>}
    </div>
  );
}

export function Modal({ onClose, children, width = 540, label }: { onClose: () => void; children: ReactNode; width?: number; label: string }) {
  useEscape(onClose);
  return (
    <div className="overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} className="modal" style={{ width }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function ModalHead({ eyebrow, title, onClose, eyebrowColor = "var(--brick)" }: { eyebrow: string; title: string; onClose: () => void; eyebrowColor?: string }) {
  return (
    <div style={{ padding: "22px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      <div>
        <div className="eyebrow-lg" style={{ color: eyebrowColor, letterSpacing: ".12em" }}>{eyebrow}</div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 22, marginTop: 4 }}>{title}</div>
      </div>
      <button aria-label="Close" onClick={onClose} style={{ border: "none", background: "var(--cream)", width: 32, height: 32, borderRadius: 8, cursor: "pointer", color: "var(--muted)", fontSize: 16 }}>×</button>
    </div>
  );
}

export function ModalFoot({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", gap: 10, padding: "16px 24px 22px" }}>{children}</div>;
}

export function Drawer({ onClose, children, label, width = 420 }: { onClose: () => void; children: ReactNode; label: string; width?: number }) {
  useEscape(onClose);
  return (
    <div className="drawer-wrap" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={label} className="drawer" style={{ width }} onClick={(e) => e.stopPropagation()}>
        {children}
      </aside>
    </div>
  );
}

export function DrawerHead({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div style={{ background: "var(--green-900)", color: "var(--cream-2)", padding: "22px 22px 20px", position: "relative" }}>
      <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 16, top: 16, border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}>×</button>
      {children}
    </div>
  );
}

export function Toast({ msg, onDone }: { msg: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return <div role="status" className="toast">{msg}</div>;
}

export function Stepper({ labels, step }: { labels: string[]; step: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {labels.map((l, i) => {
        const n = i + 1, done = n < step, cur = n === step;
        return (
          <div key={l} style={{ display: "flex", alignItems: "center", gap: 8, flex: n < labels.length ? 1 : "none" }}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-mono)", fontSize: 11, fontWeight: 600, color: "#fff", background: done || cur ? "var(--green-700)" : "var(--border-btn)", flexShrink: 0 }}>{done ? "✓" : n}</span>
            <span style={{ fontSize: 12, fontWeight: cur ? 600 : 400, color: cur ? "var(--green-900)" : "var(--faint)", whiteSpace: "nowrap" }}>{l}</span>
            {n < labels.length && <span style={{ flex: 1, height: 2, minWidth: 14, background: done ? "var(--green-700)" : "#E8E0CF" }} />}
          </div>
        );
      })}
    </div>
  );
}

export function Note({ tone, icon, children, style }: { tone: "green" | "amber" | "red" | "info"; icon?: string; children: ReactNode; style?: CSSProperties }) {
  const t = {
    green: { bg: "var(--green-wash)", bd: "var(--green-tint-border)", fg: "var(--green-700)" },
    amber: { bg: "var(--amber-wash)", bd: "var(--amber-border)", fg: "var(--amber-badge-text)" },
    red: { bg: "var(--red-wash)", bd: "var(--red-tint-border)", fg: "var(--brick)" },
    info: { bg: "var(--blue-tint)", bd: "#C9DAE8", fg: "var(--blue)" },
  }[tone];
  return (
    <div style={{ display: "flex", gap: 10, background: t.bg, border: `1px solid ${t.bd}`, color: t.fg, borderRadius: 10, padding: "11px 13px", fontSize: 12.5, lineHeight: 1.45, ...style }}>
      {icon && <span aria-hidden>{icon}</span>}
      <div>{children}</div>
    </div>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <span role="checkbox" aria-checked={checked} aria-label={label} tabIndex={0} className="checkbox"
      onClick={(e) => { e.stopPropagation(); onChange(); }}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onChange(); } }}>
      {checked ? "✓" : ""}
    </span>
  );
}

export function Bar({ pct, color, height = 7, track = "#F1ECE2" }: { pct: number; color: string; height?: number; track?: string }) {
  return (
    <div style={{ height, background: track, borderRadius: 5, overflow: "hidden", flex: 1 }}>
      <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", background: color, borderRadius: 5 }} />
    </div>
  );
}

function useEscape(fn: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && fn();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [fn]);
}
