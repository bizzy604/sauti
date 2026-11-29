"use client";
/**
 * @sauti/ui: generic Sauti primitives shared by services/web and services/admin (03 §3.5).
 * Styling comes from @sauti/design-tokens (classes .card .btn .modal .toast …); no app imports here.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { normalizeKenyanMobile } from "@sauti/phone-ke";

export function Avatar({ text, bg, fg, size = 32, radius = 8 }: { text: string; bg: string; fg: string; size?: number; radius?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: radius, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size >= 44 ? 17 : 11, flexShrink: 0 }}>
      {text}
    </div>
  );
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

export function Toast({ msg, onDone, ms = 2600, action }: { msg: string | null; onDone: () => void; ms?: number; action?: { label: string; onClick: () => void } }) {
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => done.current(), ms);
    return () => clearTimeout(t);
  }, [msg, ms]);
  if (!msg) return null;
  return (
    <div role="status" className="toast" style={{ display: "flex", gap: 14, alignItems: "center" }}>
      {msg}
      {action && <button onClick={() => { action.onClick(); done.current(); }} style={{ border: "none", background: "rgba(255,255,255,.14)", color: "var(--cream-2)", fontWeight: 700, fontSize: 12.5, padding: "5px 11px", borderRadius: 999, cursor: "pointer" }}>{action.label}</button>}
    </div>
  );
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

/* ---------- shared form pieces (added for the screen build-out) ---------- */

/** Labelled field wrapper: mono label above any control. */
export function Field({ label, children, hint, style }: { label: string; children: ReactNode; hint?: ReactNode; style?: CSSProperties }) {
  return (
    <label style={{ display: "block", ...style }}>
      <span className="label">{label}</span>
      {children}
      {hint && <span style={{ display: "block", fontSize: 11.5, marginTop: 6, color: "var(--faint)" }}>{hint}</span>}
    </label>
  );
}

/**
 * Kenyan mobile input (03 §9.2.1). Validation is @sauti/phone-ke; the parent receives the raw value
 * and the parse result so it can store E.164 only when valid.
 */
export function PhoneInput({ value, onChange, label = "Phone", autoFocus }: { value: string; onChange: (raw: string, e164: string | null) => void; label?: string; autoFocus?: boolean }) {
  const r = normalizeKenyanMobile(value);
  const hint = !value.trim()
    ? <span style={{ color: "var(--faint)" }}>E.164 format, e.g. +254712004118</span>
    : r.ok
      ? <span style={{ color: "var(--green-700)", fontWeight: 600 }}>✓ Valid Kenyan number · {r.display}</span>
      : <span style={{ color: "var(--amber-badge-text)", fontWeight: 600 }}>⚠ Doesn&apos;t look like a valid +254 number</span>;
  return (
    <Field label={label} hint={hint}>
      <input className="input mono" inputMode="tel" autoComplete="tel" autoFocus={autoFocus} value={value} placeholder="+254 7XX XXX XXX"
        aria-invalid={!!value.trim() && !r.ok}
        onChange={(e) => { const v = e.target.value; const p = normalizeKenyanMobile(v); onChange(v, p.ok ? p.e164 : null); }} />
    </Field>
  );
}

/** Switch. `locked` renders a disabled switch with a lock reason (legal toggles, R-2/R-3). */
export function Toggle({ on, onChange, label, locked }: { on: boolean; onChange?: (v: boolean) => void; label: string; locked?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} aria-disabled={locked || !onChange} className="toggle"
      onClick={() => { if (!locked && onChange) onChange(!on); }}>
      <span />
    </button>
  );
}

/** Segmented control (.seg). */
export function Seg<T extends string>({ options, value, onChange, label }: { options: readonly (T | [T, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>;
      })}
    </div>
  );
}

/** Empty state: one line of copy and at most one primary action (03 §10). */
export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ padding: "40px 24px", textAlign: "center", color: "var(--faint)" }}>
      <div className="serif" style={{ fontWeight: 600, fontSize: 17, color: "var(--ink)" }}>{title}</div>
      {body && <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>{body}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

/** 403 designed state: rendered instead of a page the role cannot open (never a skeleton). */
export function Forbidden({ what }: { what: string }) {
  return (
    <div style={{ padding: 48, display: "flex", justifyContent: "center" }}>
      <div className="card" style={{ maxWidth: 440, padding: "28px 28px 24px", textAlign: "center" }}>
        <div className="eyebrow-lg" style={{ color: "var(--brick)" }}>403 · No access</div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 21, marginTop: 6 }}>You can&apos;t open {what}</div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 8, lineHeight: 1.5 }}>Your role in this workspace doesn&apos;t include this area. Ask the campaign owner if you need access.</div>
      </div>
    </div>
  );
}

/** Small anchored menu (row overflow menus). Closes on outside click via the transparent backdrop. */
export function Menu({ onClose, children, align = "right", style }: { onClose: () => void; children: ReactNode; align?: "left" | "right"; style?: CSSProperties }) {
  useEscape(onClose);
  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 39 }} />
      <div role="menu" style={{ position: "absolute", top: "100%", [align]: 0, marginTop: 6, minWidth: 190, background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, boxShadow: "var(--shadow-modal)", padding: 6, zIndex: 40, ...style }}>
        {children}
      </div>
    </>
  );
}

export function MenuItem({ onClick, children, danger, disabled }: { onClick: () => void; children: ReactNode; danger?: boolean; disabled?: boolean }) {
  return (
    <button role="menuitem" disabled={disabled} onClick={onClick} className="row"
      style={{ display: "block", width: "100%", textAlign: "left", border: "none", background: "transparent", padding: "8px 10px", borderRadius: 7, fontSize: 13, color: disabled ? "var(--disabled)" : danger ? "var(--brick)" : "var(--ink)", cursor: disabled ? "not-allowed" : "pointer", fontFamily: "var(--font-sans)" }}>
      {children}
    </button>
  );
}

/**
 * Responsive grid variables for `.r-grid` (packages/design-tokens): desktop columns, then optional
 * ≤1279 (lg), ≤1023 (md), ≤767 (sm, default one column). CSS does the switching, so SSR and client agree.
 *   <div className="r-grid" style={{ ...cols("1.7fr 1fr", { lg: "1fr" }), gap: 22 }}>
 */
export function cols(desktop: string, o: { lg?: string; md?: string; sm?: string } = {}): CSSProperties {
  const v: Record<string, string> = { "--cols": desktop };
  if (o.lg) v["--cols-lg"] = o.lg;
  if (o.md) v["--cols-md"] = o.md;
  if (o.sm) v["--cols-sm"] = o.sm;
  return v as CSSProperties;
}

/** Minimum row width before a `.r-scroll` block scrolls sideways on phones. */
export const minw = (px: number): CSSProperties => ({ "--minw": `${px}px` }) as CSSProperties;
