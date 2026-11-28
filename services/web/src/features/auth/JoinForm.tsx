"use client";
import { useState } from "react";
import { Checkbox, Field, Note, PhoneInput } from "@/components/ui";
import { WARDS, WORKSPACES, WALLET } from "@/mocks/fixtures";

/**
 * Public opt-in page /join/[ws] (F-19, 03 §10 gap): mobile-first, campaign mark, purpose statement,
 * consent checkbox, SMS confirmation. The contact starts PENDING until they reply YES (double opt-in, R-3).
 */
export function JoinForm({ slug }: { slug: string }) {
  const w = WORKSPACES.find((x) => x.slug === slug)!;
  const wards = w.scopeLevel === "WARD" ? [w.area.replace(/ Ward$/, "")] : WARDS.map((x) => x.name);
  const [first, setFirst] = useState("");
  const [phone, setPhone] = useState("");
  const [e164, setE164] = useState<string | null>(null);
  const [ward, setWard] = useState(wards.length === 1 ? wards[0]! : "");
  const [consent, setConsent] = useState(false);
  const [honey, setHoney] = useState("");
  const [done, setDone] = useState(false);
  const missing = !first.trim() ? "Add your first name" : !e164 ? "Add a valid phone number" : !ward ? "Choose your ward" : !consent ? "Tick the consent box" : null;

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)", display: "flex", justifyContent: "center", padding: "28px 16px 40px" }}>
      <div style={{ width: 440, maxWidth: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
          <span className="serif" style={{ width: 46, height: 46, borderRadius: 12, background: w.markBg, color: w.markFg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 17 }}>{w.mark}</span>
          <div>
            <div className="serif" style={{ fontWeight: 700, fontSize: 18 }}>{w.name}</div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", color: "var(--faint)" }}>{w.area.toUpperCase()}</div>
          </div>
        </div>
        <div className="card" style={{ borderRadius: 18, padding: "22px 22px 20px" }}>
          {done ? (
            <div style={{ textAlign: "center", padding: "10px 4px" }}>
              <div style={{ fontSize: 34 }}>📱</div>
              <div className="serif" style={{ fontWeight: 700, fontSize: 22, marginTop: 8 }}>Check your phone</div>
              <div style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 8, lineHeight: 1.55 }}>We sent an SMS to <strong className="mono">{phone}</strong>. Reply <strong>YES</strong> to confirm. You won&apos;t get campaign messages until you do.</div>
              <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 14 }}>Changed your mind? Reply STOP any time, free, to {WALLET.shortcode}.</div>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (!missing && !honey) setDone(true); }} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <div className="serif" style={{ fontWeight: 700, fontSize: 23, lineHeight: 1.15 }}>Pamoja tunaweza.</div>
                <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 7, lineHeight: 1.5 }}>Join {w.candidateName}&apos;s supporter list to get rally invites, voter registration reminders and campaign news by SMS.</div>
              </div>
              <Field label="First name"><input className="input" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} placeholder="e.g. Akiru" /></Field>
              <PhoneInput value={phone} onChange={(raw, v) => { setPhone(raw); setE164(v); }} label="Mobile number" />
              <Field label="Ward">
                <select className="input" value={ward} onChange={(e) => setWard(e.target.value)}>
                  {wards.length > 1 && <option value="">Choose your ward…</option>}
                  {wards.map((x) => <option key={x}>{x}</option>)}
                </select>
              </Field>
              {/* honeypot: hidden from people, filled by bots */}
              <input tabIndex={-1} autoComplete="off" aria-hidden value={honey} onChange={(e) => setHoney(e.target.value)} name="website" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
              <div style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12.5, lineHeight: 1.5, color: "var(--muted)" }}>
                <Checkbox checked={consent} onChange={() => setConsent(!consent)} label="I agree to receive campaign SMS" />
                <span onClick={() => setConsent(!consent)} style={{ cursor: "pointer" }}>I agree to receive campaign messages from {w.candidateName} by SMS. My number is used only by this campaign and never sold. I can reply STOP any time.</span>
              </div>
              <button className="btn btn-primary btn-lg" type="submit" disabled={!!missing}>{missing ?? "Join the campaign"}</button>
              <Note tone="green" icon="🔒">Kenya Data Protection Act 2019: you&apos;ll get one confirmation SMS, and nothing else until you reply YES.</Note>
            </form>
          )}
        </div>
        <div className="mono" style={{ textAlign: "center", fontSize: 10, letterSpacing: ".1em", color: "var(--fainter-deco)", marginTop: 16 }}>POWERED BY SAUTI</div>
      </div>
    </div>
  );
}
