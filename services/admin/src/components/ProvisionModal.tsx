"use client";
import Link from "next/link";
import { useState } from "react";
import { PLANS, planForSeat, type AccountKind, type PlanKey } from "@sauti/provisioning";
import { Field, Modal, ModalFoot, ModalHead, Note, Seg, Stepper } from "@sauti/ui";
import { CANDIDATE_APP_URL, type AdminAccount, type Invite } from "@/mocks/fixtures";
import { inviteUrl, normaliseOwnerContact, provisionAccount, provisionBlocker } from "@/lib/actions";
import { contact, kes, n } from "@/lib/format";

const SEATS = [["GOVERNOR", "Governor"], ["SENATOR", "Senator"], ["WOMAN_REP", "Woman Rep"], ["MP", "MP"], ["MCA", "MCA"]] as const;
const CREDIT_PRESETS = [0, 2_500, 5_000, 10_000, 25_000];

/**
 * Provision a candidate or organisation (F-20; replaces the MVP CLI `provision-account`).
 * Account → Owner → Credit & review → invite link. There is no public sign-up: this is the only way in.
 */
export function ProvisionModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AccountKind>("CANDIDATE");
  const [seat, setSeat] = useState<(typeof SEATS)[number][0] | null>(null);
  const [plan, setPlan] = useState<PlanKey | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [ownerContact, setOwnerContact] = useState("");
  const [creditKes, setCreditKes] = useState(5_000);
  const [notes, setNotes] = useState("");
  const [done, setDone] = useState<{ account: AdminAccount; invite: Invite } | null>(null);
  const [copied, setCopied] = useState(false);

  const input = { name, kind, plan: plan ?? "WARD", ownerName, ownerContact, openingCreditCents: Math.round(creditKes * 100), notes };
  const block1 = !name.trim() ? "Add the account name" : !plan ? "Choose a plan" : provisionBlocker({ ...input, ownerName: "x", ownerContact: "x@sauti.co.ke" });
  const block2 = !ownerName.trim() ? "Add the owner's name" : !normaliseOwnerContact(ownerContact) ? "Add a valid email or +254 mobile" : null;
  const block3 = provisionBlocker(input);
  const normalised = normaliseOwnerContact(ownerContact);

  if (done) {
    const link = inviteUrl(CANDIDATE_APP_URL, done.invite.token);
    return (
      <Modal label="Account provisioned" onClose={onClose} width={560}>
        <ModalHead eyebrow="Invite sent" title={done.account.name} onClose={onClose} eyebrowColor="var(--green-700)" />
        <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
          <Note tone="green" icon="✓">
            Account created on the <strong>{PLANS[done.account.plan].label}</strong> plan with {kes(done.account.walletCents)} SMS credit. An invite went by {done.invite.channel === "SMS" ? "SMS" : "email"} to <strong>{contact(done.account.ownerContact)}</strong>. It expires in 7 days.
          </Note>
          <Field label="Invite link (share only with the owner)">
            <div style={{ display: "flex", gap: 8 }}>
              <input className="input mono" readOnly value={link} onFocus={(e) => e.currentTarget.select()} style={{ fontSize: 11.5 }} />
              <button className="btn btn-secondary" onClick={() => { navigator.clipboard?.writeText(link).catch(() => {}); setCopied(true); }}>{copied ? "✓ Copied" : "Copy"}</button>
            </div>
          </Field>
          <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.5 }}>
            Next for the owner: accept → set password → set up 2FA → create their first campaign. You&apos;ll see the account turn <span className="badge b-green">ACTIVE</span> when they accept.
          </div>
        </div>
        <ModalFoot>
          <Link href={`/accounts/${done.account.id}`} className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Open account</Link>
          <a href={link} target="_blank" rel="noreferrer" className="btn btn-confirm btn-lg" style={{ flex: 1.4 }}>Open invite as owner ↗</a>
        </ModalFoot>
      </Modal>
    );
  }

  return (
    <Modal label="Provision account" onClose={onClose} width={600}>
      <ModalHead eyebrow="New account" title="Provision a candidate or organisation" onClose={onClose} />
      <div style={{ padding: "16px 24px 0" }}><Stepper labels={["Account", "Owner", "Credit & review"]} step={step} /></div>
      <div style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        {step === 1 && (
          <>
            <Seg label="Account kind" options={[["CANDIDATE", "Candidate"], ["ORGANISATION", "Party / organisation"]] as const} value={kind} onChange={setKind} />
            <Field label={kind === "CANDIDATE" ? "Candidate name (account name)" : "Organisation name"}>
              <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "CANDIDATE" ? "e.g. Wanjiru Lokiru" : "e.g. Turkana Youth Caucus"} />
            </Field>
            {kind === "CANDIDATE" && (
              <div>
                <span className="label">Seat they&apos;re contesting (suggests a plan)</span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {SEATS.map(([k, l]) => <button key={k} type="button" className="chip chip-sm" aria-pressed={seat === k} onClick={() => { setSeat(k); setPlan(planForSeat(k)); }}>{l}</button>)}
                </div>
              </div>
            )}
            <div>
              <span className="label">Plan</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {(Object.keys(PLANS) as PlanKey[]).map((k) => {
                  const p = PLANS[k];
                  return (
                    <button key={k} type="button" aria-pressed={plan === k} onClick={() => setPlan(k)}
                      style={{ textAlign: "left", cursor: "pointer", borderRadius: 11, padding: "11px 13px", border: `1.5px solid ${plan === k ? "var(--green-900)" : "var(--border-warm)"}`, background: plan === k ? "var(--green-wash)" : "var(--card)", fontFamily: "var(--font-sans)" }}>
                      <span style={{ display: "flex", justifyContent: "space-between" }}><strong style={{ fontSize: 13.5 }}>{p.label}</strong><span className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>KES {n(p.monthlyKes)}/mo</span></span>
                      <span style={{ display: "block", fontSize: 11.5, color: "var(--faint)", marginTop: 3 }}>{p.fits}</span>
                      <span className="mono" style={{ display: "block", fontSize: 10.5, color: "var(--muted)", marginTop: 6 }}>{n(p.contacts)} contacts · {p.seats} seats · {p.campaigns} campaign{p.campaigns === 1 ? "" : "s"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>The owner becomes <span className="badge b-green">ACCOUNT_OWNER</span>: they create campaigns, invite their team and control billing. Use the candidate&apos;s own email or phone, not a staffer&apos;s.</div>
            <Field label="Owner's full name"><input className="input" autoFocus value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="e.g. Wanjiru Lokiru" /></Field>
            <Field label="Owner's email or mobile" hint={!ownerContact.trim() ? "Email gets the invite by email; a +254 mobile gets it by SMS and signs in with the phone." : normalised ? <span style={{ color: "var(--green-700)", fontWeight: 600 }}>✓ Invite goes by {normalised.startsWith("+") ? "SMS" : "email"} to {contact(normalised)}</span> : <span style={{ color: "var(--amber-badge-text)", fontWeight: 600 }}>⚠ Not a valid email or Kenyan mobile</span>}>
              <input className="input" value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} placeholder="name@example.co.ke or 07XX XXX XXX" />
            </Field>
          </>
        )}
        {step === 3 && (
          <>
            <div>
              <span className="label">Opening SMS credit (account wallet)</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                {CREDIT_PRESETS.map((k) => <button key={k} type="button" className="chip chip-sm" aria-pressed={creditKes === k} onClick={() => setCreditKes(k)}>{k ? `KES ${n(k)}` : "None"}</button>)}
                <input className="input mono" aria-label="Custom credit in KES" inputMode="numeric" value={creditKes} onChange={(e) => setCreditKes(Number(e.target.value.replace(/\D/g, "")) || 0)} style={{ width: 120, padding: "7px 10px", fontSize: 13 }} />
              </div>
              <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 6 }}>≈ {n(Math.floor((creditKes * 100) / 40))} SMS at KES 0.40. Only record credit that was paid or agreed in writing.</div>
            </div>
            <Field label="Internal notes (staff only)"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contract ref, invoicing contact, anything the next staffer should know" /></Field>
            <div className="card" style={{ padding: "12px 14px", display: "grid", gridTemplateColumns: "auto 1fr", gap: "7px 16px", fontSize: 13 }}>
              <span style={{ color: "var(--faint)" }}>Account</span><span><strong>{name}</strong> · {kind === "CANDIDATE" ? "Candidate" : "Organisation"}</span>
              <span style={{ color: "var(--faint)" }}>Plan</span><span>{plan && `${PLANS[plan].label} · KES ${n(PLANS[plan].monthlyKes)}/month (invoiced)`}</span>
              <span style={{ color: "var(--faint)" }}>Owner</span><span>{ownerName} · {normalised && contact(normalised)}</span>
              <span style={{ color: "var(--faint)" }}>SMS credit</span><span className="mono">KES {n(creditKes)}</span>
            </div>
          </>
        )}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={step === 1 ? onClose : () => setStep(step - 1)}>{step === 1 ? "Cancel" : "Back"}</button>
        {step < 3 ? (
          <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={!!(step === 1 ? block1 : block2)} onClick={() => setStep(step + 1)}>{(step === 1 ? block1 : block2) ?? "Continue"}</button>
        ) : (
          <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!block3} onClick={() => setDone(provisionAccount(input))}>{block3 ?? "Provision & send invite"}</button>
        )}
      </ModalFoot>
    </Modal>
  );
}
