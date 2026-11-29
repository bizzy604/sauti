"use client";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PLANS, type PlanKey } from "@sauti/provisioning";
import { Bar, EmptyState, Field, Modal, ModalFoot, ModalHead, Note, Seg, StatTile, Toast } from "@sauti/ui";
import { Body, ConsoleHeader } from "@/components/shell";
import { AuditTable } from "@/components/AuditTable";
import { AccessTable, RequestAccessModal } from "@/components/Access";
import { InvoiceTable } from "@/components/Invoices";
import { CANDIDATE_APP_URL, type AdminAccount } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { adjustWallet, applyTopup, changePlan, inviteUrl, limitsOf, markInviteAccepted, resendInvite, revokeInvite, setSuspended } from "@/lib/actions";
import { contact, date, kes, n, rel, signedKes, STATUS_BADGE } from "@/lib/format";

const TABS = ["Overview", "Invites", "Plan & limits", "Wallet", "Billing", "Sender IDs", "Support access", "Audit"] as const;
type Tab = (typeof TABS)[number];

export default function AccountPageRoute() {
  return <Suspense><AccountPage /></Suspense>;
}

function AccountPage() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const a = useStore((s) => s.accounts.find((x) => x.id === id));
  const [tab, setTab] = useState<Tab>("Overview");
  const [toast, setToast] = useState<string | null>(null);
  // `?suspend=1` comes from the Billing page's overdue shortcut
  const [suspend, setSuspend] = useState(() => sp.get("suspend") === "1");
  const [access, setAccess] = useState(false);

  if (!a) {
    return (<><ConsoleHeader title="Account not found" back={{ href: "/accounts", label: "Accounts" }} /><Body><EmptyState title="No such account" body={`There is no account with id ${id}.`} /></Body></>);
  }
  const suspended = a.status === "SUSPENDED";
  return (
    <>
      <ConsoleHeader back={{ href: "/accounts", label: "Accounts" }}
        title={<span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>{a.name} <span className={`badge ${STATUS_BADGE[a.status]}`}>{a.status}</span></span>}
        sub={`${a.kind === "CANDIDATE" ? "Candidate" : "Organisation"} · ${PLANS[a.plan].label} plan · owner ${a.ownerName} (${contact(a.ownerContact)}) · since ${date(a.createdAt)}`}
        actions={<>
          <button className="btn btn-secondary" onClick={() => setAccess(true)}>🔑 Request support access</button>
          <button className={`btn ${suspended ? "btn-confirm" : "btn-ghost"}`} style={suspended ? undefined : { color: "var(--brick)" }} onClick={() => setSuspend(true)}>{suspended ? "Reactivate account" : "Suspend account"}</button>
        </>} />
      <nav aria-label="Account sections" style={{ display: "flex", gap: 26, padding: "0 32px", borderBottom: "1px solid var(--border)", background: "var(--card)", fontSize: 13.5 }}>
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? "page" : undefined}
            style={{ border: "none", background: "none", cursor: "pointer", padding: "13px 0", fontFamily: "var(--font-sans)", fontSize: 13.5, color: tab === t ? "var(--green-900)" : "var(--faint)", fontWeight: tab === t ? 600 : 400, borderBottom: `2px solid ${tab === t ? "var(--green-900)" : "transparent"}` }}>{t}</button>
        ))}
      </nav>
      <Body>
        {suspended && <Note tone="red" icon="⛔" style={{ marginBottom: 16 }}><strong>Suspended.</strong> Members cannot sign in and nothing sends. Data is kept. Notes: {a.notes || "—"}</Note>}
        {tab === "Overview" && <Overview a={a} />}
        {tab === "Invites" && <Invites a={a} toast={setToast} />}
        {tab === "Plan & limits" && <PlanTab a={a} toast={setToast} />}
        {tab === "Wallet" && <WalletTab a={a} toast={setToast} />}
        {tab === "Billing" && <BillingTab a={a} />}
        {tab === "Sender IDs" && <SenderTab a={a} />}
        {tab === "Support access" && <SupportTab a={a} />}
        {tab === "Audit" && <AuditTab a={a} />}
      </Body>
      {access && <RequestAccessModal account={a} onClose={() => setAccess(false)} done={(m) => { setAccess(false); setTab("Support access"); setToast(m); }} />}
      {suspend && <SuspendModal a={a} onClose={() => setSuspend(false)} done={(m) => { setSuspend(false); setToast(m); }} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Overview({ a }: { a: AdminAccount }) {
  const lim = limitsOf(a);
  const contacts = a.workspaces.reduce((t, w) => t + w.contacts, 0);
  const campaigns = a.workspaces.filter((w) => w.kind === "CAMPAIGN" && w.status === "ACTIVE").length;
  const seats = Math.max(0, ...a.workspaces.map((w) => w.members));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 20, alignItems: "start" }}>
      <section className="card" style={{ overflowX: "auto" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--divider-head)" }}><h2 className="card-title" style={{ margin: 0 }}>Workspaces</h2></div>
        {a.workspaces.length === 0 ? (
          <EmptyState title="No workspaces yet" body={a.status === "INVITED" ? "The owner creates the first campaign after accepting the invite." : "The owner hasn't created a campaign yet."} />
        ) : (
          <table className="tbl">
            <thead><tr><th>Workspace</th><th>Kind</th><th>Contacts</th><th>Members</th><th>Status</th></tr></thead>
            <tbody>{a.workspaces.map((w) => (
              <tr key={w.name}><td style={{ fontWeight: 600 }}>{w.name}</td><td><span className={`badge ${w.kind === "OFFICE" ? "b-blue" : "b-grey"}`}>{w.kind}</span></td><td className="mono">{n(w.contacts)}</td><td>{w.members}</td><td><span className={`badge ${w.status === "ACTIVE" ? "b-green" : "b-grey"}`}>{w.status}</span></td></tr>
            ))}</tbody>
          </table>
        )}
        <div style={{ padding: "12px 18px", fontSize: 12, color: "var(--faint)" }}>Staff see workspace metadata and counts only. Supporter data stays inside the tenant (RLS); support access is a separate, audited break-glass flow.</div>
      </section>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <section className="card" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="card-title" style={{ margin: 0 }}>Usage vs plan</h2>
          <Usage label="Contacts" used={contacts} cap={lim.contacts} />
          <Usage label="Active campaigns" used={campaigns} cap={lim.campaigns} />
          <Usage label="Seats (largest workspace)" used={seats} cap={lim.seats} />
        </section>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <StatTile label="SMS wallet" value={kes(a.walletCents)} sub={`≈ ${n(Math.floor(a.walletCents / 40))} SMS`} />
          <StatTile label="SMS · 30 days" value={n(a.smsSent30d)} sub="segments sent" />
        </div>
        {a.notes && <Note tone="info" icon="✎">{a.notes}</Note>}
      </div>
    </div>
  );
}

function Usage({ label, used, cap }: { label: string; used: number; cap: number }) {
  const pct = cap ? (used / cap) * 100 : used ? 100 : 0;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 5 }}><span>{label}</span><span className="mono" style={{ color: pct >= 90 ? "var(--brick)" : "var(--muted)" }}>{n(used)} / {n(cap)}</span></div>
      <Bar pct={pct} color={pct >= 90 ? "var(--brick)" : pct >= 70 ? "var(--amber)" : "var(--green-700)"} />
    </div>
  );
}

function Invites({ a, toast }: { a: AdminAccount; toast: (m: string) => void }) {
  const invites = useStore((s) => s.invites).filter((v) => v.accountId === a.id);
  return (
    <section className="card" style={{ overflowX: "auto" }}>
      <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--divider-head)", display: "flex", alignItems: "center", gap: 12 }}>
        <h2 className="card-title" style={{ margin: 0, flex: 1 }}>Owner invites</h2>
        {a.status === "INVITED" && <button className="btn btn-secondary" onClick={() => { resendInvite(a.id); toast(`New invite sent to ${contact(a.ownerContact)}`); }}>↻ Resend invite</button>}
      </div>
      <table className="tbl">
        <thead><tr><th>Sent to</th><th>Channel</th><th>Sent</th><th>Expires</th><th>Status</th><th /></tr></thead>
        <tbody>
          {invites.map((v) => {
            const link = inviteUrl(CANDIDATE_APP_URL, v.token);
            return (
              <tr key={v.id}>
                <td className="mono" style={{ fontSize: 12 }}>{contact(v.ownerContact)}</td>
                <td>{v.channel === "SMS" ? "SMS" : "Email"}</td>
                <td style={{ color: "var(--faint)", fontSize: 12 }}>{rel(v.issuedAt)}</td>
                <td style={{ color: "var(--faint)", fontSize: 12 }}>{date(v.expiresAt)}</td>
                <td><span className={`badge ${STATUS_BADGE[v.status]}`}>{v.status}</span></td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {v.status === "PENDING" && (
                    <span style={{ display: "inline-flex", gap: 12 }}>
                      <button className="mono" style={linkBtn} onClick={() => { navigator.clipboard?.writeText(link).catch(() => {}); toast("Invite link copied"); }}>COPY LINK</button>
                      <a className="mono" style={linkBtn} href={link} target="_blank" rel="noreferrer">OPEN ↗</a>
                      <button className="mono" style={linkBtn} title="Mock of the api webhook when the owner accepts in the campaign app" onClick={() => { markInviteAccepted(v.id); toast("Marked accepted · account ACTIVE"); }}>MARK ACCEPTED</button>
                      <button className="mono" style={{ ...linkBtn, color: "var(--brick)" }} onClick={() => { revokeInvite(v.id); toast("Invite revoked · the link no longer works"); }}>REVOKE</button>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
const linkBtn = { border: "none", background: "none", padding: 0, cursor: "pointer", fontSize: 10.5, color: "var(--green-700)", fontWeight: 600, textDecoration: "none", letterSpacing: ".04em" } as const;

function PlanTab({ a, toast }: { a: AdminAccount; toast: (m: string) => void }) {
  const [plan, setPlan] = useState<PlanKey>(a.plan);
  const [contactsOv, setContactsOv] = useState(a.overrides.contacts?.toString() ?? "");
  const [seatsOv, setSeatsOv] = useState(a.overrides.seats?.toString() ?? "");
  const [err, setErr] = useState<string | null>(null);
  const overrides = { ...(contactsOv ? { contacts: Number(contactsOv) } : {}), ...(seatsOv ? { seats: Number(seatsOv) } : {}) };
  const dirty = plan !== a.plan || JSON.stringify(overrides) !== JSON.stringify(a.overrides);
  return (
    <section className="card" style={{ padding: "18px 20px", maxWidth: 760, display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 className="card-title" style={{ margin: 0 }}>Plan & limits</h2>
      <Seg label="Plan" options={(Object.keys(PLANS) as PlanKey[]).map((k) => [k, PLANS[k].label] as [PlanKey, string])} value={plan} onChange={(v) => { setPlan(v); setErr(null); }} />
      <div className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>{PLANS[plan].fits} · KES {n(PLANS[plan].monthlyKes)}/month · {n(PLANS[plan].contacts)} contacts · {PLANS[plan].seats} seats · {PLANS[plan].campaigns} active campaign(s)</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Contacts override" hint="Blank = plan default"><input className="input mono" inputMode="numeric" value={contactsOv} onChange={(e) => { setContactsOv(e.target.value.replace(/\D/g, "")); setErr(null); }} placeholder={String(PLANS[plan].contacts)} /></Field>
        <Field label="Seats override" hint="Blank = plan default"><input className="input mono" inputMode="numeric" value={seatsOv} onChange={(e) => { setSeatsOv(e.target.value.replace(/\D/g, "")); setErr(null); }} placeholder={String(PLANS[plan].seats)} /></Field>
      </div>
      {err && <Note tone="red" icon="⚠">{err}</Note>}
      <div><button className="btn btn-confirm" disabled={!dirty} onClick={() => { const r = changePlan(a.id, plan, overrides); if (r.ok) toast("Plan updated"); else setErr(r.error); }}>{dirty ? "Save plan" : "No changes"}</button></div>
    </section>
  );
}

function WalletTab({ a, toast }: { a: AdminAccount; toast: (m: string) => void }) {
  const ledger = useStore((s) => s.ledger).filter((l) => l.accountId === a.id);
  const topups = useStore((s) => s.topups).filter((t) => t.accountId === a.id && t.status === "PENDING");
  const [dir, setDir] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const cents = Number(amount || 0) * 100 * (dir === "credit" ? 1 : -1);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 20, alignItems: "start" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <StatTile label="Wallet balance" value={kes(a.walletCents)} sub={`≈ ${n(Math.floor(a.walletCents / 40))} SMS at KES 0.40 · shared by all workspaces`} />
        {topups.length > 0 && (
          <section className="card" style={{ padding: "14px 16px" }}>
            <h3 className="card-title" style={{ margin: "0 0 4px" }}>M-Pesa top-ups to apply</h3>
            <div style={{ fontSize: 12, color: "var(--faint)", marginBottom: 10 }}>Daraja confirmed these but could not match them to this account automatically.</div>
            {topups.map((t) => (
              <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--divider)" }}>
                <span style={{ flex: 1 }}><strong className="mono">{kes(t.amountCents)}</strong><span className="mono" style={{ display: "block", fontSize: 10.5, color: "var(--faint)" }}>{t.mpesaRef} · {t.payer} · {rel(t.at)}</span></span>
                <button className="btn btn-confirm" style={{ padding: "7px 12px", fontSize: 12 }} onClick={() => { applyTopup(t.id); toast(`${kes(t.amountCents)} applied`); }}>Apply</button>
              </div>
            ))}
          </section>
        )}
        <section className="card" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 className="card-title" style={{ margin: 0 }}>Adjust balance</h3>
          <Seg label="Direction" options={[["credit", "Credit"], ["debit", "Debit"]] as const} value={dir} onChange={setDir} />
          <Field label="Amount (KES)"><input className="input mono" inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/\D/g, "")); setErr(null); }} placeholder="e.g. 2500" /></Field>
          <Field label="Reason (audited, at least 8 characters)"><input className="input" value={reason} onChange={(e) => { setReason(e.target.value); setErr(null); }} placeholder="e.g. Goodwill credit, AT outage 26 Jun" /></Field>
          {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
          <button className="btn btn-primary" disabled={!amount} onClick={() => { const r = adjustWallet(a.id, cents, reason); if (r.ok) { toast(`${signedKes(cents)} recorded`); setAmount(""); setReason(""); } else setErr(r.error); }}>{amount ? `${dir === "credit" ? "Credit" : "Debit"} KES ${n(Number(amount))}` : "Enter an amount"}</button>
        </section>
      </div>
      <section className="card" style={{ overflowX: "auto" }}>
        <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--divider-head)" }}><h2 className="card-title" style={{ margin: 0 }}>Wallet ledger</h2></div>
        {ledger.length === 0 ? <EmptyState title="No wallet movements yet" /> : (
          <table className="tbl">
            <thead><tr><th>When</th><th>Type</th><th>Reason</th><th>By</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
            <tbody>{ledger.map((l) => (
              <tr key={l.id}><td style={{ color: "var(--faint)", fontSize: 12, whiteSpace: "nowrap" }}>{rel(l.at)}</td><td><span className={`badge ${l.kind === "ADJUSTMENT" ? "b-grey" : "b-green"}`}>{l.kind}</span></td><td>{l.reason}</td><td style={{ fontSize: 12 }}>{l.by}</td><td className="mono" style={{ textAlign: "right", color: l.deltaCents < 0 ? "var(--brick)" : "var(--green-700)", fontWeight: 600 }}>{signedKes(l.deltaCents)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function SenderTab({ a }: { a: AdminAccount }) {
  const rows = useStore((s) => s.senderIds).filter((x) => x.accountId === a.id);
  return (
    <section className="card" style={{ overflowX: "auto", maxWidth: 900 }}>
      <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--divider-head)" }}><h2 className="card-title" style={{ margin: 0 }}>Sender IDs</h2><div style={{ fontSize: 12, color: "var(--faint)", marginTop: 3 }}>Decisions are recorded in the cross-account registry (Sender IDs in the sidebar).</div></div>
      {rows.length === 0 ? <EmptyState title="No sender ID requests" body="Messages go out under the shared SAUTI sender until one is approved." /> : (
        <table className="tbl"><thead><tr><th>Sender ID</th><th>Purpose</th><th>Submitted</th><th>CA ref</th><th>Status</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td className="mono" style={{ fontWeight: 600 }}>{r.value}</td><td>{r.purpose}</td><td style={{ fontSize: 12, color: "var(--faint)" }}>{rel(r.submittedAt)}</td><td className="mono" style={{ fontSize: 11.5 }}>{r.caRef ?? "—"}</td><td><span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status === "PENDING_CA" ? "WITH CA" : r.status}</span></td></tr>)}</tbody>
        </table>
      )}
    </section>
  );
}

function AuditTab({ a }: { a: AdminAccount }) {
  const rows = useStore((s) => s.audit).filter((x) => x.accountId === a.id);
  return <AuditTable rows={rows} empty="No staff actions on this account yet." />;
}

function SuspendModal({ a, onClose, done }: { a: AdminAccount; onClose: () => void; done: (m: string) => void }) {
  const suspending = a.status !== "SUSPENDED";
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal label={suspending ? "Suspend account" : "Reactivate account"} onClose={onClose} width={480}>
      <ModalHead eyebrow={suspending ? "Suspend account" : "Reactivate account"} title={a.name} onClose={onClose} />
      <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>{suspending ? "Members are signed out and cannot sign in; broadcasts, USSD and WhatsApp stop. Data is kept and nothing is deleted. The owner sees the reason." : "Members can sign in again and sending resumes."}</div>
        <Field label="Reason (shown to the owner, audited)"><input className="input" autoFocus value={reason} onChange={(e) => { setReason(e.target.value); setErr(null); }} placeholder={suspending ? "e.g. Invoices INV-0418, INV-0451 unpaid" : "e.g. Invoices settled 28 Jun"} /></Field>
        {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className={`btn ${suspending ? "btn-primary" : "btn-confirm"} btn-lg`} style={{ flex: 1.4 }} onClick={() => { const r = setSuspended(a.id, suspending, reason); if (r.ok) done(suspending ? `${a.name} suspended` : `${a.name} reactivated`); else setErr(r.error); }}>{suspending ? "Suspend" : "Reactivate"}</button>
      </ModalFoot>
    </Modal>
  );
}

function BillingTab({ a }: { a: AdminAccount }) {
  const rows = useStore((s) => s.invoices).filter((i) => i.accountId === a.id).sort((x, y) => y.number.localeCompare(x.number));
  return <InvoiceTable rows={rows} />;
}

function SupportTab({ a }: { a: AdminAccount }) {
  const rows = useStore((s) => s.accessRequests).filter((r) => r.accountId === a.id);
  return (
    <>
      <Note tone="info" icon="🔑" style={{ marginBottom: 14 }}>Staff can&apos;t see this account&apos;s supporter data. Break-glass access is read-only, time-boxed, approved by a second staff member, and the owner is emailed when it starts.</Note>
      <AccessTable rows={rows} />
    </>
  );
}
