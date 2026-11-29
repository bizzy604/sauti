"use client";
import { cols as rg } from "@sauti/ui";
import { useState } from "react";
import { Field, Modal, ModalFoot, ModalHead, Note, PhoneInput, Seg } from "@/components/ui";
import { useSession } from "@/lib/session";
import { CAT_META, CONSTITUENCIES, WARDS, type Consent, type IssueCat, type IssueStatus } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { CATS, resolveMode, resolutionSms, type CrmIssue } from "@/features/crm/model";
import { logIssue, resolveIssue } from "@/features/crm/actions";

const QUICK_WARDS = ["Kalokol", "Lodwar Township", "Turkwel", "Kerio Delta", "Kaaleng", "Lokichar"];

export function LogIssueModal({ status, onClose, onSaved }: { status: Exclude<IssueStatus, "RESOLVED">; onClose: () => void; onSaved: (i: CrmIssue) => void }) {
  const [cat, setCat] = useState<IssueCat>("ROAD");
  const [title, setTitle] = useState("");
  const [reporter, setReporter] = useState("");
  const [phone, setPhone] = useState("");
  const [e164, setE164] = useState<string | null>(null);
  const [ward, setWard] = useState("Kalokol");
  const [priority, setPriority] = useState<CrmIssue["priority"]>("MEDIUM");
  const [consent, setConsent] = useState<Consent | null>(null);

  const phoneBad = !!phone.trim() && !e164;
  const missing = !title.trim() ? "Add a summary" : !reporter.trim() ? "Add the constituent" : phoneBad ? "Fix the phone number" : !consent ? "Answer the SMS question" : consent === "OPTED_IN" && !e164 ? "Add a phone to SMS" : null;
  const statusWord = status === "NEW" ? "New" : status === "TRIAGED" ? "Triaged" : "In Progress";

  return (
    <Modal label="Log a constituent issue" onClose={onClose} width={580}>
      <ModalHead eyebrow="New casework" title="Log a constituent issue" onClose={onClose} />
      <div style={{ padding: "18px 24px 4px", display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <span className="label">Category</span>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }} role="group" aria-label="Category">
            {CATS.map((k) => {
              const m = CAT_META[k], on = cat === k;
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => setCat(k)}
                  style={{ whiteSpace: "nowrap", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7, borderRadius: 20, padding: "6px 12px", fontSize: 12, fontFamily: "var(--font-sans)",
                    ...(on ? { background: m.color, color: m.text, border: `1px solid ${m.color}`, fontWeight: 600 } : { background: "var(--card)", color: "var(--muted)", border: "1px solid var(--border-warm)", fontWeight: 500 }) }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: on ? m.text : m.color }} />{m.label}
                </button>
              );
            })}
          </div>
        </div>
        <Field label="Issue summary">
          <input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Road damage on Turkwel bridge approach" />
        </Field>
        <div style={{ display: "grid", ...rg("1fr 1fr"), gap: 12, alignItems: "start" }}>
          <Field label="Constituent"><input className="input" value={reporter} onChange={(e) => setReporter(e.target.value)} placeholder="Full name" /></Field>
          <PhoneInput value={phone} onChange={(raw, p) => { setPhone(raw); setE164(p); }} />
        </div>
        <div>
          <span className="label">Ward</span>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
            {QUICK_WARDS.map((w) => <button key={w} type="button" className="chip chip-sm" aria-pressed={ward === w} onClick={() => setWard(w)}>{w}</button>)}
            <select aria-label="Other ward" className="chip chip-sm" value={QUICK_WARDS.includes(ward) ? "" : ward} onChange={(e) => e.target.value && setWard(e.target.value)}>
              <option value="">Other ward…</option>
              {CONSTITUENCIES.map((c, ci) => <optgroup key={c} label={c}>{WARDS.filter((w) => w.ci === ci).map((w) => <option key={w.id}>{w.name}</option>)}</optgroup>)}
            </select>
          </div>
        </div>
        <div>
          <span className="label">Priority</span>
          <Seg label="Priority" options={[["HIGH", "High"], ["MEDIUM", "Medium"], ["LOW", "Low"]] as const} value={priority} onChange={setPriority} />
        </div>
        <div>
          <span className="label">May we SMS this person about this request?</span>
          <div style={{ display: "grid", ...rg("1fr 1fr"), gap: 10 }} role="radiogroup" aria-label="SMS consent">
            {([["OPTED_IN", "Yes, they agreed", "Records consent (in person) for casework updates."], ["PENDING", "No / not asked", "No SMS is ever sent automatically."]] as const).map(([v, l, d]) => (
              <button key={v} type="button" role="radio" aria-checked={consent === v} onClick={() => setConsent(v)}
                style={{ textAlign: "left", cursor: "pointer", borderRadius: 10, padding: "11px 13px", fontFamily: "var(--font-sans)", background: consent === v ? "var(--green-wash)" : "var(--card)", border: `1.5px solid ${consent === v ? "var(--green-700)" : "var(--border-warm)"}` }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{l}</div>
                <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 3, lineHeight: 1.4 }}>{d}</div>
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 8 }}>Casework consent is separate from campaign messaging. No opt-in SMS is sent from the CRM.</div>
        </div>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!missing}
          onClick={() => { if (!missing && consent) onSaved(logIssue({ cat, title, reporter, phone: e164, ward, priority, consent, status })); }}>
          {missing ?? `Log issue → ${statusWord}`}
        </button>
      </ModalFoot>
    </Modal>
  );
}

export function ResolveModal({ issue, onClose, onDone }: { issue: CrmIssue; onClose: () => void; onDone: (smsSent: boolean) => void }) {
  const s = useSession();
  const settings = useStore((st) => st.settings);
  const sender = useStore((st) => st.senderIds).find((x) => x.status === "APPROVED")?.value ?? "SAUTI";
  const mode = resolveMode(issue, { write: s.can("crm.write"), notify: s.can("crm.resolve_notify") });
  if (mode === "resolved" || mode === "none") return null;
  const notify = mode === "notify";
  const optedIn = issue.consent === "OPTED_IN";
  const sms = resolutionSms(issue, { template: settings.crmTemplate, optOutLine: settings.optOutLine, officeTitle: s.workspace.officeTitle, candidateName: s.workspace.candidateName });

  return (
    <Modal label="Resolve issue" onClose={onClose} width={480}>
      <ModalHead eyebrow={`Issue #${issue.id}`} eyebrowColor="var(--green-700)" title={notify ? "Resolve & notify constituent" : "Resolve without SMS"} onClose={onClose} />
      <div style={{ padding: "10px 24px 0", fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
        Mark <strong>{issue.title}</strong> as resolved.{notify ? <> A confirmation SMS will be sent to {issue.reporter}.</> : <> {issue.reporter} will not receive an SMS.</>}
      </div>
      <div style={{ margin: "16px 24px 0" }}>
        <span className="label">Resolution SMS preview{notify ? "" : " (not sent)"}</span>
        <div style={{ background: "#ECEFF1", borderRadius: 13, padding: 14, opacity: notify ? 1 : 0.6 }}>
          <div className="mono" style={{ textAlign: "center", fontSize: 10, color: "#78909C", marginBottom: 7 }}>{sender} · now</div>
          <div style={{ background: "#fff", borderRadius: "4px 13px 13px 13px", padding: "11px 14px", fontSize: 13, lineHeight: 1.5, color: "#263238", boxShadow: "0 1px 1px rgba(0,0,0,.08)" }}>
            {sms.text}<span style={{ color: "#78909C" }}>{settings.optOutLine}</span>
          </div>
          <div className="mono" style={{ fontSize: 10, color: "#607D8B", marginTop: 8, textAlign: "right" }}>{sms.analysis.units} chars · {sms.analysis.parts} {sms.analysis.parts === 1 ? "part" : "parts"} · {sms.analysis.encoding} · from the workspace template</div>
        </div>
        <Note tone={notify ? "green" : "amber"} icon={notify ? "🔒" : "⚠"} style={{ marginTop: 14 }}>
          {notify ? "This constituent is OPTED_IN, so the resolution SMS will be delivered."
            : optedIn ? "Your role can resolve casework but not send the resolution SMS. A manager or owner can resolve & notify."
              : "This constituent is not opted-in. The issue will be marked resolved but NO SMS is sent (DPA)."}
        </Note>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        {notify
          ? <button className="btn btn-confirm btn-lg" style={{ flex: 1.5 }} onClick={() => { resolveIssue(issue.id, true); onDone(true); }}>Send SMS &amp; Resolve</button>
          : <button className="btn btn-lg" style={{ flex: 1.5, background: "var(--amber-text)", color: "var(--cream-2)" }} onClick={() => { resolveIssue(issue.id, false); onDone(false); }}>Resolve without SMS</button>}
      </ModalFoot>
    </Modal>
  );
}
