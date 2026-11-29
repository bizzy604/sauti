"use client";
import Link from "next/link";
import { useState } from "react";
import { Field, Note, PhoneInput, Toast } from "@/components/ui";
import { CURRENT_USER } from "@/mocks/fixtures";

/**
 * Account menu → Profile (03 §4, §10 gap): name, phone, language. User-scoped, not workspace-scoped.
 * Layout mirrors /account/security. `PATCH /v1/me` in production.
 */
const SAVED = { name: CURRENT_USER.name, phone: "+254712004118" };

export default function ProfilePage() {
  const [saved, setSaved] = useState(SAVED);
  const [name, setName] = useState(SAVED.name);
  const [phoneRaw, setPhoneRaw] = useState(SAVED.phone);
  const [phone, setPhone] = useState<string | null>(SAVED.phone);
  const [toast, setToast] = useState<string | null>(null);

  const dirty = name.trim() !== saved.name || phone !== saved.phone;
  const blocker = !name.trim() ? "Add your name" : !phone ? "Enter a valid +254 mobile" : !dirty ? "No changes" : null;

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 32px", borderBottom: "1px solid var(--border)", background: "var(--card)" }}>
        <Link href="/w/ekusi-senate-2027/overview" style={{ fontSize: 13, color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>← Back to workspace</Link>
        <div style={{ flex: 1 }} />
        <div style={{ textAlign: "right" }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{saved.name}</div>
          <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{CURRENT_USER.email}</div>
        </div>
      </header>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "28px 24px 48px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
          <h1 className="serif" style={{ fontWeight: 700, fontSize: 25, margin: 0, flex: 1 }}>Profile</h1>
          <Link href="/account/security" style={{ fontSize: 13, color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>Security →</Link>
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 7, marginBottom: 22 }}>How you appear to your teams. These apply to every workspace you belong to.</div>

        <form onSubmit={(e) => { e.preventDefault(); if (blocker || !phone) return; setSaved({ name: name.trim(), phone }); setToast("Profile saved"); }}
          className="card" style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 16 }}>
          <Field label="Full name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          <PhoneInput label="Mobile (used for sign-in by SMS and password resets)" value={phoneRaw} onChange={(raw, e164) => { setPhoneRaw(raw); setPhone(e164); }} />
          <Field label="Email" hint="To change your sign-in email, contact Sauti support; it moves every workspace membership with it.">
            <input className="input mono" value={CURRENT_USER.email} readOnly aria-readonly="true" style={{ color: "var(--muted)", background: "var(--cream)" }} />
          </Field>
          <Field label="Language">
            <select className="input" value="en" onChange={() => {}}>
              <option value="en">English</option>
              <option value="sw" disabled>Kiswahili (coming soon)</option>
            </select>
          </Field>
          <div><button type="submit" className="btn btn-confirm" disabled={!!blocker}>{blocker ?? "Save profile"}</button></div>
        </form>

        <Note tone="info" icon="ℹ" style={{ marginTop: 14 }}>Your role is set per workspace by its owner (Settings → Team &amp; Roles), not here.</Note>
      </div>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
