"use client";
import { cols as rg, minw } from "@sauti/ui";
import Link from "next/link";
import { useState } from "react";
import { Field, Modal, ModalFoot, ModalHead, Note, Toggle } from "@/components/ui";
import { useSession } from "@/lib/session";
import { n, now } from "@/lib/format";
import { WALLET } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { markErasureDone, requestSenderId, updateSettings } from "./actions";
import { erasureDeadline } from "./logic";
import { SectionHead, SubHead } from "./common";

/** Average daily SMS use over the last 30 days (fixture). Drives the runway bar and the amber/red state (03 §4). */
const AVG_DAILY_UNITS = 1450;
const PAYBILL = "4093827";

const GATEWAYS = [
  { icon: "📡", bg: "var(--green-tint)", fg: "var(--green-700)", name: "Africa's Talking", detail: "Primary · healthy · p95 142ms · KES 0.40/SMS", status: "PRIMARY", cls: "b-green" },
  { icon: "☎", bg: "var(--blue-tint)", fg: "var(--blue)", name: "Twilio", detail: "Failover · armed · p95 380ms · KES 0.95/SMS", status: "STANDBY", cls: "b-grey" },
];

export function MessagingSection({ toast }: { toast: (m: string) => void }) {
  const s = useSession();
  const wallet = useStore((st) => st.walletCents);
  const senderIds = useStore((st) => st.senderIds);
  const units = Math.floor(wallet / WALLET.smsRateCents);
  const days = Math.floor(units / AVG_DAILY_UNITS);
  const low = units < AVG_DAILY_UNITS * 3; // < 10% of 30-day use
  const [topUp, setTopUp] = useState(false);
  const [requested, setRequested] = useState(false);
  const [senderOpen, setSenderOpen] = useState(false);
  const canBill = s.canAccount("billing.manage");

  return (
    <>
      <SectionHead title="Messaging & Gateways" desc={<>Sender IDs, SMS balance, and delivery gateways. WhatsApp templates live in <Link href={`/w/${s.workspace.slug}/messages/templates`} style={{ color: "var(--green-700)", fontWeight: 600 }}>Messages → Templates</Link>.</>} />
      <div style={{ display: "grid", ...rg("1fr 1fr"), gap: 14, marginBottom: 8 }}>
        <div style={{ background: "var(--green-900)", borderRadius: 14, padding: "20px 22px", color: "var(--cream-2)" }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--hero-muted)" }}>SMS Balance · shared by the account</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 8 }}><span style={{ fontWeight: 700, fontSize: 32, color: units === 0 ? "#F2A396" : low ? "#E9C27A" : undefined }}>{n(units)}</span><span style={{ fontSize: 13, color: "var(--hero-muted)" }}>units · ≈ {days} days at current use</span></div>
          <div style={{ height: 6, background: "rgba(255,255,255,.12)", borderRadius: 4, marginTop: 13, overflow: "hidden" }}><div style={{ width: `${Math.min(100, (days / 30) * 100)}%`, height: "100%", background: low ? "var(--amber)" : "var(--green-300)", borderRadius: 4 }} /></div>
          {canBill ? (
            <button className="btn" onClick={() => setTopUp(true)} style={{ marginTop: 15, width: "100%", justifyContent: "center", background: "var(--cream-2)", color: "var(--green-900)", fontWeight: 700, padding: 11, borderRadius: 9 }}>{requested ? "✓ Top-up requested · view paybill" : "Top up via M-Pesa"}</button>
          ) : (
            <div style={{ marginTop: 15, fontSize: 11.5, color: "var(--hero-muted)" }}>Only the account owner can top up the balance.</div>
          )}
        </div>
        <div className="card" style={{ padding: "20px 22px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="eyebrow-lg">Sender IDs</div>
            {s.can("messages.send") && <button onClick={() => setSenderOpen(true)} style={{ border: "none", background: "none", color: "var(--green-700)", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>＋ Request</button>}
          </div>
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            {senderIds.map((x) => (
              <div key={x.value} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span className="mono" style={{ fontWeight: 600, fontSize: 14 }}>{x.value}</span>
                <span className={`badge ${x.status === "APPROVED" ? "b-green" : "b-amber"}`}>{x.status === "APPROVED" ? "APPROVED" : "PENDING CA"}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 13, lineHeight: 1.45 }}>Sender IDs are approved by the Communications Authority of Kenya — approval can take several months. Pending IDs can&apos;t be selected in the composer.</div>
        </div>
      </div>

      <SubHead title="Delivery gateways" desc="Automatic failover to the standby gateway when the primary is unhealthy; cost follows the active gateway's rate." />
      <div className="card" style={{ overflow: "hidden" }}>
        {GATEWAYS.map((g) => (
          <div key={g.name} style={{ display: "flex", alignItems: "center", gap: 14, padding: "15px 18px", borderBottom: "1px solid var(--divider)" }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: g.bg, color: g.fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>{g.icon}</div>
            <div style={{ flex: 1 }}><div style={{ fontSize: 14, fontWeight: 600 }}>{g.name}</div><div className="mono" style={{ fontSize: 11, color: "var(--faint)", marginTop: 2 }}>{g.detail}</div></div>
            <span className={`badge ${g.cls}`} style={{ padding: "4px 10px" }}>{g.status}</span>
          </div>
        ))}
      </div>

      {topUp && (
        <Modal label="Top up via M-Pesa" onClose={() => setTopUp(false)} width={460}>
          <ModalHead eyebrow="SMS balance" title="Top up via M-Pesa" onClose={() => setTopUp(false)} />
          <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>Pay from any M-Pesa line using these details. The balance is credited automatically when Safaricom confirms the payment, usually within a minute. Sauti never asks for your M-Pesa PIN.</div>
            <div className="card" style={{ borderRadius: 12, overflow: "hidden" }}>
              {[["Paybill number", PAYBILL], ["Account number", `SAUTI-${s.workspace.mark}${s.workspace.electionDate.slice(2, 4)}`], ["Rate", `KES ${(WALLET.smsRateCents / 100).toFixed(2)} per SMS unit`]].map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid var(--divider)", fontSize: 13 }}><span style={{ color: "var(--faint)" }}>{k}</span><span className="mono" style={{ fontWeight: 600 }}>{v}</span></div>
              ))}
            </div>
            <Note tone="info" icon="ℹ">Paid but not credited after 30 minutes? Send the M-Pesa code to support; unmatched payments are reconciled within one working day.</Note>
          </div>
          <ModalFoot>
            <button className="btn btn-confirm btn-lg" style={{ flex: 1 }} onClick={() => { setTopUp(false); if (!requested) { setRequested(true); toast("Top-up request created · pay to the paybill shown"); } }}>{requested ? "Done" : "I'll pay now"}</button>
          </ModalFoot>
        </Modal>
      )}
      {senderOpen && <SenderIdModal onClose={() => setSenderOpen(false)} taken={senderIds.map((x) => x.value)} onSent={(v) => { setSenderOpen(false); toast(`Sender ID ${v} submitted to the Communications Authority`); }} />}
    </>
  );
}

function SenderIdModal({ onClose, onSent, taken }: { onClose: () => void; onSent: (v: string) => void; taken: string[] }) {
  const [value, setValue] = useState("");
  const [purpose, setPurpose] = useState("");
  const v = value.trim().toUpperCase();
  const problem = !/^[A-Z0-9]{3,11}$/.test(v) ? "3–11 letters or digits" : taken.includes(v) ? "Already requested" : !purpose.trim() ? "Add the purpose" : null;
  return (
    <Modal label="Request sender ID" onClose={onClose} width={460}>
      <ModalHead eyebrow="Sender ID" title="Request a sender ID" onClose={onClose} />
      <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Requested ID" hint="Shown as the SMS sender instead of a number. Letters and digits only, up to 11.">
          <input className="input mono" autoFocus maxLength={11} value={value} onChange={(e) => setValue(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="EKUSI2027" />
        </Field>
        <Field label="Purpose"><textarea className="input" rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Campaign updates and rally invites to opted-in supporters in Turkana County" /></Field>
        <Note tone="amber" icon="⏳">The Communications Authority reviews each request; approval can take several months. Keep using an approved ID meanwhile.</Note>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!problem} onClick={() => { requestSenderId(v, purpose.trim()); onSent(v); }}>{problem ?? "Submit request"}</button>
      </ModalFoot>
    </Modal>
  );
}

const LOCKED = [
  { title: "Double opt-in for new contacts", desc: "Imported and form contacts must confirm via SMS before any broadcast reaches them.", law: "Required: consent must be demonstrable (DPA 2019 s.30, product rule R-3). Can't be switched off." },
  { title: "Auto-append STOP instructions", desc: "Every supporter SMS ends with the opt-out line naming the shortcode.", law: "Required: every message must carry a free opt-out (KICA consumer protection regs, product rule R-2). Can't be switched off." },
];

export function ComplianceSection({ toast }: { toast: (m: string) => void }) {
  const s = useSession();
  const anonymise = useStore((st) => st.settings.anonymiseLogs);
  const requests = useStore((st) => st.erasureRequests);
  const manage = s.can("compliance.manage");
  const queue = s.can("compliance.erasure_queue");
  const [from, setFrom] = useState("2026-06-01");
  const [erasing, setErasing] = useState<(typeof requests)[number] | null>(null);
  const [to, setTo] = useState(now().toISOString().slice(0, 10));
  const pending = requests.filter((r) => r.status === "PENDING").length;

  const row = (title: string, desc: string, toggle: React.ReactNode, note?: string) => (
    <div key={title} className="card" style={{ borderRadius: 13, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ flex: 1 }}><div style={{ fontSize: 14, fontWeight: 600 }}>{title}</div><div style={{ fontSize: 12, color: "var(--faint)", marginTop: 3, lineHeight: 1.45 }}>{desc}</div></div>
        {toggle}
      </div>
      {note && <div className="mono" style={{ marginTop: 10, fontSize: 10.5, color: "var(--green-700)", letterSpacing: ".02em", lineHeight: 1.5 }}>🔒 {note}</div>}
    </div>
  );

  return (
    <>
      <SectionHead title="Compliance & Data" desc="Kenya Data Protection Act (2019) controls for this workspace." />
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {LOCKED.map((l) => row(l.title, l.desc, <Toggle on locked label={l.title} />, l.law))}
        {row("Anonymise field logs after 12 months", "Strip personally-identifiable data from old canvassing logs automatically. Aggregates stay.",
          <Toggle on={anonymise} label="Anonymise field logs after 12 months" onChange={manage ? (v) => { updateSettings({ anonymiseLogs: v }); toast(v ? "Field logs older than 12 months will be anonymised" : "Anonymisation off · logs kept in full"); } : undefined} />,
          manage ? undefined : "Only the owner can change this.")}
        {row("Honour erasure requests within 24h", "Hard-delete a contact and all message history on a verified data-subject request. The phone stays on the suppression list.", <Toggle on locked label="Honour erasure requests within 24h" />, "Required: data-subject rights (DPA 2019 s.40, product rule R-6). Can't be switched off.")}
      </div>

      <SubHead title="Audit log" desc="Every sign-in, export, consent change, broadcast and deletion, with who and when." />
      <div className="card" style={{ padding: "16px 18px", display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <Field label="From"><input className="input mono" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><input className="input mono" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        <button className="btn btn-secondary" disabled={!manage || from > to} onClick={() => toast(`Audit log ${from} → ${to} exported to CSV`)}>Export audit log</button>
      </div>

      {queue && (
        <>
          <SubHead title={`Erasure requests${pending ? ` (${pending})` : ""}`} desc="Verified requests must be completed within 24 hours of receipt." />
          <div className="card" style={{ overflow: "hidden" }}>
            <div className="thead" style={{ display: "grid", ...rg("1.6fr 1.2fr 1fr 1fr .9fr", { sm: "1.6fr 1.2fr 1fr 1fr .9fr" }), ...minw(600), padding: "12px 18px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
              <div>Requester</div><div>Received</div><div>Deadline</div><div>Status</div><div />
            </div>
            {requests.length === 0 && <div style={{ padding: 18, fontSize: 13, color: "var(--faint)" }}>No erasure requests.</div>}
            {requests.map((r) => {
              const d = erasureDeadline(r.receivedAt, now());
              const done = r.status === "DONE";
              return (
                <div key={r.id} style={{ display: "grid", ...rg("1.6fr 1.2fr 1fr 1fr .9fr", { sm: "1.6fr 1.2fr 1fr 1fr .9fr" }), ...minw(600), padding: "13px 18px", borderBottom: "1px solid var(--divider)", alignItems: "center", fontSize: 13 }}>
                  <div><div style={{ fontWeight: 600 }}>{r.requester}</div><div className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{s.phone(r.phone)}</div></div>
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--faint)" }}>{new Date(r.receivedAt).toLocaleString("en-KE", { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })} EAT</div>
                  <div className="mono" style={{ fontSize: 11.5, fontWeight: 600, color: done ? "var(--faint)" : d.overdue ? "var(--brick)" : d.msLeft < 4 * 3_600_000 ? "var(--amber-badge-text)" : "var(--green-700)" }}>{done ? "—" : d.label}</div>
                  <div><span className={`badge ${done ? "b-green" : d.overdue ? "b-red" : "b-amber"}`}>{done ? "ERASED" : "PENDING"}</span></div>
                  <div style={{ textAlign: "right" }}>
                    {!done && <button className="btn btn-ghost" style={{ fontSize: 12, padding: "6px 10px", color: "var(--brick)" }} onClick={() => setErasing(r)}>Erase now</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      {erasing && (
        <Modal label="Confirm erasure" onClose={() => setErasing(null)} width={460}>
          <ModalHead eyebrow="DPA erasure · cannot be undone" title={`Erase ${erasing.requester}?`} onClose={() => setErasing(null)} />
          <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
            <div>The contact record and all message history for <strong className="mono">{s.phone(erasing.phone)}</strong> are hard-deleted now. This cannot be reversed.</div>
            <Note tone="info" icon="🔒">The phone number stays on the suppression list so it is never re-imported or messaged again.</Note>
          </div>
          <ModalFoot>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => setErasing(null)}>Keep</button>
            <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} onClick={() => { markErasureDone(erasing.id); toast(`${erasing.requester} erased · phone kept on suppression list`); setErasing(null); }}>Erase permanently</button>
          </ModalFoot>
        </Modal>
      )}
    </>
  );
}
