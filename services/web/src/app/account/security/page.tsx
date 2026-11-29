"use client";
import Link from "next/link";
import { useState } from "react";
import { Modal, ModalFoot, ModalHead, Note, Toast } from "@/components/ui";
import { SetPassword } from "@/features/auth/SetPassword";
import { CURRENT_USER } from "@/mocks/fixtures";

/** Account menu → Security (03 §4, §10 gap): password, 2FA + recovery codes, active sessions. User-scoped, not workspace-scoped. */
const RECOVERY = ["k7tm-29qd", "p3xa-8hwe", "r5nb-4cuy", "z2vf-6jls", "m9gk-1tro", "h4wp-7eiz", "c8qs-3ydn", "u6ej-5bka"];

export default function SecurityPage() {
  const [pwOpen, setPwOpen] = useState(false);
  const [codesOpen, setCodesOpen] = useState(false);
  const [sessions, setSessions] = useState([
    { id: "s1", device: "Chrome on Windows", where: "Lodwar · 41.90.x.x", last: "Active now", current: true },
    { id: "s2", device: "Safari on iPhone", where: "Lodwar · 197.232.x.x", last: "2h ago", current: false },
    { id: "s3", device: "Chrome on Android", where: "Nairobi · 105.163.x.x", last: "3 days ago", current: false },
  ]);
  const [toast, setToast] = useState<string | null>(null);

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 32px", borderBottom: "1px solid var(--border)", background: "var(--card)" }}>
        <Link href="/w/ekusi-senate-2027/overview" style={{ fontSize: 13, color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>← Back to workspace</Link>
        <div style={{ flex: 1 }} />
        <div style={{ textAlign: "right" }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{CURRENT_USER.name}</div>
          <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{CURRENT_USER.email}</div>
        </div>
      </header>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "28px 24px 48px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}><h1 className="serif" style={{ fontWeight: 700, fontSize: 25, margin: 0, flex: 1 }}>Security</h1><Link href="/account/profile" style={{ fontSize: 13, color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>← Profile</Link></div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 7, marginBottom: 22 }}>Your sign-in settings. These apply to every workspace you belong to.</div>

        <section className="card" style={{ padding: "18px 20px", marginBottom: 14, display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Password</div>
            <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 3 }}>Last changed 64 days ago. Changing it signs out your other devices.</div>
          </div>
          <button className="btn btn-secondary" onClick={() => setPwOpen(true)}>Change password</button>
        </section>

        <section className="card" style={{ padding: "18px 20px", marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}><span style={{ fontWeight: 600, fontSize: 14 }}>Two-step verification</span><span className="badge b-green">ON</span></div>
              <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 3 }}>Authenticator app (TOTP). Required for Owner, Manager and Finance roles.</div>
            </div>
            <button className="btn btn-ghost" onClick={() => setCodesOpen(true)}>Recovery codes</button>
          </div>
          <Note tone="info" icon="ℹ" style={{ marginTop: 14 }}>Lost your phone and your recovery codes? The workspace owner can reset 2FA for you from Team &amp; Roles; you&apos;ll enrol again at next sign-in.</Note>
        </section>

        <section className="card" style={{ overflow: "hidden" }}>
          <div style={{ padding: "16px 20px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--divider-head)" }}>
            <h2 className="card-title" style={{ margin: 0 }}>Active sessions</h2>
            {sessions.length > 1 && <button className="btn btn-ghost" style={{ fontSize: 12, padding: "7px 12px" }} onClick={() => { setSessions((s) => s.filter((x) => x.current)); setToast("Signed out of all other devices"); }}>Sign out all others</button>}
          </div>
          {sessions.map((x) => (
            <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 20px", borderBottom: "1px solid var(--divider)" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{x.device} {x.current && <span className="badge b-green" style={{ marginLeft: 6 }}>THIS DEVICE</span>}</div>
                <div className="mono" style={{ fontSize: 11, color: "var(--faint)", marginTop: 2 }}>{x.where} · {x.last}</div>
              </div>
              {!x.current && <button className="btn btn-ghost" style={{ fontSize: 12, padding: "7px 12px", color: "var(--brick)" }} onClick={() => { setSessions((s) => s.filter((y) => y.id !== x.id)); setToast(`Signed out ${x.device}`); }}>Sign out</button>}
            </div>
          ))}
        </section>
      </div>

      {pwOpen && (
        <Modal label="Change password" onClose={() => setPwOpen(false)} width={460}>
          <ModalHead eyebrow="Security" title="Change password" onClose={() => setPwOpen(false)} />
          <div style={{ padding: "16px 24px 22px" }}>
            <SetPassword cta="Save password" onDone={() => { setPwOpen(false); setSessions((s) => s.filter((x) => x.current)); setToast("Password changed · other devices signed out"); }} />
          </div>
        </Modal>
      )}
      {codesOpen && (
        <Modal label="Recovery codes" onClose={() => setCodesOpen(false)} width={460}>
          <ModalHead eyebrow="Two-step verification" title="Recovery codes" onClose={() => setCodesOpen(false)} />
          <div style={{ padding: "14px 24px 0" }}>
            <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5, marginBottom: 14 }}>Each code works once if you lose your authenticator. Store them somewhere safe, away from your phone.</div>
            <div className="mono" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, background: "var(--cream)", borderRadius: 10, padding: 14, fontSize: 14 }}>
              {RECOVERY.map((c) => <span key={c}>{c}</span>)}
            </div>
          </div>
          <ModalFoot>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => { setCodesOpen(false); setToast("New recovery codes generated · old ones no longer work"); }}>Regenerate</button>
            <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} onClick={() => setCodesOpen(false)}>Done</button>
          </ModalFoot>
        </Modal>
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
