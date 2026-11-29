"use client";
import { cols as rg } from "@sauti/ui";
import { useMemo, useState } from "react";
import { WARDS, type Consent, type Contact } from "@/mocks/fixtures";
import { Modal, ModalFoot, Note, PhoneInput } from "@/components/ui";
import { createContact, restoreContacts, updateContact, type ContactSource, type Mode } from "./actions";
import { fullName, needsEvidence, staffConsentOptions } from "./model";

const CONSENT_LABEL: Record<Consent, string> = {
  OPTED_IN: "Opted-in (in person)", PENDING: "Send opt-in SMS", OPTED_OUT: "Refused (opted out)", REVOKED: "Record withdrawal",
};
const CASEWORK_LABEL: Record<Consent, string> = {
  OPTED_IN: "Yes, they agreed to SMS", PENDING: "Not asked yet", OPTED_OUT: "Declined SMS", REVOKED: "Record withdrawal",
};

const NOTE: Record<Consent, { tone: "green" | "amber" | "red" | "info"; icon: string; text: string }> = {
  OPTED_IN: { tone: "green", icon: "🔒", text: "Verbal/written consent on record. This contact can be messaged immediately. Say where and when consent was given." },
  PENDING: { tone: "amber", icon: "◷", text: "A double opt-in SMS will be sent. The contact stays unmessageable until they reply YES." },
  OPTED_OUT: { tone: "info", icon: "—", text: "The contact refused. They will not be messaged and will not be asked again." },
  REVOKED: { tone: "red", icon: "⊘", text: "Withdrawal is permanent: the number joins the suppression list and only the person can re-opt-in." },
};

export function ContactModal({ src, mode, editing, onClose, onSaved, onOpenExisting }: {
  src: ContactSource; mode: Mode; editing: Contact | null; onClose: () => void;
  onSaved: (c: { id: string; created: boolean }) => void; onOpenExisting: (id: string) => void;
}) {
  const [first, setFirst] = useState(editing?.first ?? "");
  const [last, setLast] = useState(editing?.last ?? "");
  const [raw, setRaw] = useState(editing?.phone ?? "");
  const [e164, setE164] = useState<string | null>(editing?.phone ?? null);
  const [ward, setWard] = useState(editing?.ward ?? "Lodwar Township");
  const [wardQ, setWardQ] = useState("");
  const [consent, setConsent] = useState<Consent>(editing?.consent ?? "PENDING");
  const [evidence, setEvidence] = useState("");
  const from = editing?.consent ?? null;
  const options = staffConsentOptions(from);
  const labels = mode === "constituents" ? CASEWORK_LABEL : CONSENT_LABEL;

  const all = src.get();
  const dup = e164 ? all.find((c) => c.phone === e164 && c.id !== editing?.id) : undefined;
  const wardMatches = useMemo(() => {
    const q = wardQ.trim().toLowerCase();
    const list = WARDS.filter((w) => !q || w.name.toLowerCase().includes(q) || w.constituency.toLowerCase().includes(q));
    return list.slice(0, 12);
  }, [wardQ]);

  const evidenceNeeded = needsEvidence(from, consent);
  const missing = !first.trim() ? "Add a first name" : !e164 ? "Enter a valid phone" : dup ? "Phone already exists" : !ward ? "Choose a ward" : evidenceNeeded && evidence.trim().length < 6 ? "Add an evidence note" : null;

  function save() {
    if (missing || !e164) return;
    const d = { first, last, phone: e164, ward, consent, evidence };
    if (editing) { updateContact(src, editing.id, d); onSaved({ id: editing.id, created: false }); }
    else { const c = createContact(src, d, mode); onSaved({ id: c.id, created: true }); }
  }

  const note = mode === "constituents" && consent === "PENDING"
    ? { tone: "info" as const, icon: "◷", text: "No SMS is sent automatically from casework. Ask the person next time you speak to them." }
    : NOTE[consent];

  return (
    <Modal label={editing ? "Edit contact" : "Add contact"} onClose={onClose} width={560}>
      <div style={{ padding: "22px 26px 16px", borderBottom: "1px solid var(--border)" }}>
        <div className="mono" style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--brick)", marginBottom: 6 }}>{editing ? "Edit contact" : mode === "constituents" ? "New constituent" : "New contact"}</div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 22 }}>{editing ? "Update contact details" : mode === "constituents" ? "Add a constituent" : "Add a supporter"}</div>
      </div>
      <div style={{ padding: "20px 26px", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "grid", ...rg("1fr 1fr"), gap: 12 }}>
          <label><span className="label">First name</span><input className="input" value={first} onChange={(e) => setFirst(e.target.value)} autoFocus /></label>
          <label><span className="label">Last name</span><input className="input" value={last} onChange={(e) => setLast(e.target.value)} /></label>
        </div>
        <div>
          <PhoneInput label="Phone (+254)" value={raw} onChange={(r, p) => { setRaw(r); setE164(p); }} />
          {dup && (
            <div role="alert" style={{ marginTop: 8 }}>
              <Note tone="amber" icon="⚠">
                {dup.deletedAt ? (
                  <>This number belongs to <strong>{fullName(dup)}</strong>, removed recently.{" "}
                    <button className="btn btn-confirm" style={{ padding: "5px 10px", fontSize: 12, marginLeft: 4 }} onClick={() => { restoreContacts(src, [dup.id]); onOpenExisting(dup.id); }}>Restore contact</button></>
                ) : (
                  <>This number is already saved as <button onClick={() => onOpenExisting(dup.id)} style={{ border: "none", background: "none", padding: 0, color: "var(--green-700)", fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 12.5 }}>{fullName(dup)}</button>. Open the existing contact instead.</>
                )}
              </Note>
            </div>
          )}
        </div>
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span className="label" style={{ margin: 0 }}>Ward · <span style={{ color: "var(--green-700)" }}>{ward || "none"}</span></span>
            <input aria-label="Search wards" className="input" placeholder="Search 30 wards…" value={wardQ} onChange={(e) => setWardQ(e.target.value)} style={{ width: 190, padding: "6px 10px", fontSize: 12.5 }} />
          </div>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }} role="group" aria-label="Ward">
            {wardMatches.map((w) => (
              <button key={w.id} type="button" className="chip chip-sm" aria-pressed={ward === w.name} onClick={() => setWard(w.name)}>{w.name}</button>
            ))}
            {!wardMatches.length && <span style={{ fontSize: 12, color: "var(--faint)" }}>No ward matches “{wardQ}”.</span>}
          </div>
        </div>
        <div>
          <span className="label">{mode === "constituents" ? "May we SMS this person about their requests?" : "DPA Consent basis"}</span>
          {from === "REVOKED" ? (
            <Note tone="red" icon="⊘">This contact withdrew consent. Staff cannot change it: only the person can re-opt-in, through the public sign-up form or the SMS keyword.</Note>
          ) : (
            <>
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }} role="group" aria-label="Consent basis">
                {options.map((o) => (
                  <button key={o} type="button" className="chip chip-sm" aria-pressed={consent === o} onClick={() => setConsent(o)}>
                    {o === from ? `Keep: ${o.replace("_", " ").toLowerCase()}` : labels[o]}
                  </button>
                ))}
              </div>
              {(consent !== from || !editing) && <Note tone={note.tone} icon={note.icon} style={{ marginTop: 12 }}>{note.text}</Note>}
              {evidenceNeeded && (
                <label style={{ display: "block", marginTop: 12 }}>
                  <span className="label">Evidence note (required)</span>
                  <input className="input" value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder={consent === "REVOKED" ? "e.g. asked by phone not to be contacted, 28 Jun" : "e.g. signed form at Kalokol baraza, 12 Mar"} />
                </label>
              )}
            </>
          )}
        </div>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!missing} onClick={save}>{missing ?? (editing ? "Save changes" : mode === "constituents" ? "Add constituent" : "Add contact")}</button>
      </ModalFoot>
    </Modal>
  );
}
