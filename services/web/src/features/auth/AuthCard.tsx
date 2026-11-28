import Link from "next/link";
import type { ReactNode } from "react";

/** Auth gap treatment (03 §10): paper background, centred 420px card, S mark, Spectral title. */
export function AuthCard({ eyebrow, title, sub, children, foot }: { eyebrow?: string; title: string; sub?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px" }}>
      <div style={{ width: 420, maxWidth: "100%" }}>
        <Link href="/login" aria-label="Sauti" className="serif" style={{ textDecoration: "none", width: 46, height: 46, borderRadius: 11, background: "var(--green-900)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 25, color: "var(--cream-2)", margin: "0 auto 18px" }}>S</Link>
        <div className="card" style={{ borderRadius: 18, padding: "26px 28px 24px" }}>
          {eyebrow && <div className="eyebrow-lg" style={{ color: "var(--brick)", letterSpacing: ".12em" }}>{eyebrow}</div>}
          <h1 className="serif" style={{ fontWeight: 700, fontSize: 25, margin: "4px 0 0", lineHeight: 1.15 }}>{title}</h1>
          {sub && <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 8, lineHeight: 1.5 }}>{sub}</div>}
          <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>
        </div>
        {foot && <div style={{ textAlign: "center", fontSize: 12.5, color: "var(--faint)", marginTop: 16 }}>{foot}</div>}
        <div className="mono" style={{ textAlign: "center", fontSize: 10, letterSpacing: ".1em", color: "var(--fainter-deco)", marginTop: 18 }}>SAUTI · CAMPAIGN OS · KENYA DPA 2019</div>
      </div>
    </div>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{children}</div>;
}

export function BackToLogin() {
  return <Link href="/login" style={{ color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>← Back to sign in</Link>;
}
