"use client";
/** Small presentational pieces shared by the Messages screens (prototype styles). */
import type { CSSProperties, ReactNode } from "react";

export const darkSeg = (on: boolean): CSSProperties => ({
  flex: 1, textAlign: "center", padding: 9, borderRadius: 7, border: "none", cursor: "pointer", fontSize: 12.5, fontFamily: "var(--font-sans)",
  background: on ? "var(--cream-2)" : "transparent", color: on ? "var(--green-900)" : "var(--hero-muted)", fontWeight: on ? 600 : 400,
});

export function SummaryRow({ k, children, last }: { k: string; children: ReactNode; last?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, padding: "13px 16px", borderBottom: last ? "none" : "1px solid var(--divider)", fontSize: 13 }}>
      <span style={{ color: "var(--faint)" }}>{k}</span>
      <span style={{ fontWeight: 600, textAlign: "right" }}>{children}</span>
    </div>
  );
}

/** Phone-style SMS bubble (prototype preview). */
export function SmsBubble({ sender, when, text }: { sender: string; when: string; text: string }) {
  return (
    <div style={{ background: "#ECEFF1", borderRadius: 14, padding: "16px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="mono" style={{ textAlign: "center", fontSize: 10, color: "#6B7F89", marginBottom: 4 }}>{sender} · {when}</div>
      <div style={{ background: "#FFFFFF", borderRadius: "4px 14px 14px 14px", padding: "11px 14px", fontSize: 13, lineHeight: 1.5, color: "#263238", boxShadow: "0 1px 1px rgba(0,0,0,.08)", maxWidth: "92%", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</div>
    </div>
  );
}

export function WaBubble({ name, text }: { name: string; text: string }) {
  return (
    <div style={{ background: "#E9E2D6", borderRadius: 14, padding: "16px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="mono" style={{ textAlign: "center", fontSize: 10, color: "#6F6556", marginBottom: 4 }}>WhatsApp · template {name}</div>
      <div style={{ background: "#DCF3D6", borderRadius: "14px 4px 14px 14px", padding: "11px 14px", fontSize: 13, lineHeight: 1.5, color: "#1F2A1D", boxShadow: "0 1px 1px rgba(0,0,0,.08)", maxWidth: "92%", alignSelf: "flex-end", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</div>
    </div>
  );
}

export const STATUS_META = {
  SCHEDULED: { text: "SCHEDULED", color: "var(--amber-text)", dot: "var(--amber)" },
  SENDING: { text: "SENDING…", color: "var(--blue)", dot: "var(--blue)" },
  SENT: { text: "SENT", color: "var(--green-700)", dot: "var(--green-300)" },
  CANCELLED: { text: "CANCELLED", color: "var(--faint)", dot: "var(--fainter-deco)" },
} as const;

export const DELIVERY_BADGE: Record<string, string> = { Delivered: "b-green", Sending: "b-blue", Queued: "b-amber", Failed: "b-red", Cancelled: "b-grey" };
