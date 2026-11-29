"use client";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, Field, Modal, ModalFoot, ModalHead, Note, Toast } from "@sauti/ui";
import type { AdminAccount } from "@/mocks/fixtures";
import { actingStaff, useStore } from "@/mocks/store";
import { DURATIONS, SCOPES, STATUS_BADGE_ACCESS, canDecide, durationLabel, requestBlocker, statusAt, timeLeft, type AccessRequest, type AccessScope } from "@/lib/access";
import { approveAccess, denyAccess, requestAccess, revokeAccess } from "@/lib/support";
import { useNow } from "@/lib/clock";
import { rel } from "@/lib/format";

/** Break-glass grants table: used on the Access requests page (all accounts) and an account's Support access tab. */
export function AccessTable({ rows, showAccount }: { rows: AccessRequest[]; showAccount?: boolean }) {
  const now = useNow();
  const accounts = useStore((s) => s.accounts);
  useStore((s) => s.actingStaffId); // re-render when the acting staff member changes
  const me = actingStaff().name;
  const [denying, setDenying] = useState<AccessRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!rows.length) return <section className="card"><EmptyState title="No support access requests" body="Staff request time-boxed, read-only access here; a second staff member approves it." /></section>;
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      {err && <div style={{ padding: "10px 16px 0" }}><Note tone="red" icon="⚠">{err}</Note></div>}
      <table className="tbl">
        <thead><tr><th>Ticket</th>{showAccount && <th>Account</th>}<th>Workspace · scope</th><th>Requested</th><th>Decision</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => {
            const st = statusAt(r, now);
            const left = timeLeft(r, now);
            const decide = canDecide(r, me);
            const acc = accounts.find((a) => a.id === r.accountId);
            return (
              <tr key={r.id}>
                <td className="mono" style={{ fontWeight: 600, fontSize: 12 }}>{r.ticket}<div style={{ fontWeight: 400, color: "var(--faint)", fontSize: 10.5 }}>{durationLabel(r.durationMin)}</div></td>
                {showAccount && <td>{acc ? <Link href={`/accounts/${acc.id}`} style={{ color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>{acc.name}</Link> : r.accountId}</td>}
                <td style={{ maxWidth: 320 }}>
                  <strong style={{ fontSize: 12.5 }}>{r.workspace}</strong>
                  <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{SCOPES[r.scope].label}</div>
                  <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 3, lineHeight: 1.4 }}>“{r.reason}”</div>
                </td>
                <td style={{ fontSize: 12 }}>{r.requestedBy}<div style={{ color: "var(--faint)", fontSize: 11 }}>{rel(r.requestedAt)}</div></td>
                <td style={{ fontSize: 12 }}>
                  {r.decidedBy ? <>{r.status === "DENIED" ? "Denied" : "Approved"} by {r.decidedBy}<div style={{ color: "var(--faint)", fontSize: 11 }}>{r.denyReason ?? (r.ownerNotifiedAt ? "Owner notified by email" : "")}</div></> : <span style={{ color: "var(--faint)" }}>Needs a second staff member</span>}
                  {r.revokedBy && <div style={{ color: "var(--faint)", fontSize: 11 }}>Revoked by {r.revokedBy}</div>}
                </td>
                <td>
                  <span className={`badge ${STATUS_BADGE_ACCESS[st]}`}>{st === "APPROVED" ? "LIVE" : st}</span>
                  {left && <div className="mono" style={{ fontSize: 10.5, color: "var(--green-700)", marginTop: 4, fontWeight: 600 }}>{left}</div>}
                </td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {st === "PENDING" && (decide.ok ? (
                    <span style={{ display: "inline-flex", gap: 8 }}>
                      <button className="btn btn-confirm" style={{ padding: "6px 11px", fontSize: 12 }} onClick={() => { const x = approveAccess(r.id, now); if (x.ok) { setErr(null); setToast(`${r.ticket} approved · owner notified`); } else setErr(x.error); }}>Approve</button>
                      <button className="btn btn-ghost" style={{ padding: "6px 11px", fontSize: 12, color: "var(--brick)" }} onClick={() => setDenying(r)}>Deny</button>
                    </span>
                  ) : <span title={decide.error} style={{ fontSize: 11.5, color: "var(--faint)" }}>Your request · another staff member decides</span>)}
                  {st === "APPROVED" && <button className="btn btn-ghost" style={{ padding: "6px 11px", fontSize: 12, color: "var(--brick)" }} onClick={() => { const x = revokeAccess(r.id, now); if (x.ok) setToast(`${r.ticket} access revoked`); else setErr(x.error); }}>Revoke now</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {denying && <DenyModal r={denying} onClose={() => setDenying(null)} done={(m) => { setDenying(null); setToast(m); }} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </section>
  );
}

function DenyModal({ r, onClose, done }: { r: AccessRequest; onClose: () => void; done: (m: string) => void }) {
  const now = useNow();
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal label="Deny access request" onClose={onClose} width={460}>
      <ModalHead eyebrow="Deny support access" title={r.ticket} onClose={onClose} />
      <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
        <Field label="Why (audited, shown to the requester)"><input className="input" autoFocus value={reason} onChange={(e) => { setReason(e.target.value); setErr(null); }} placeholder="e.g. Scope too broad: ask for field ops only" /></Field>
        {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} onClick={() => { const x = denyAccess(r.id, now, reason); if (x.ok) done(`${r.ticket} denied`); else setErr(x.error); }}>Deny request</button>
      </ModalFoot>
    </Modal>
  );
}

/** "Request support access" for one account (break-glass, four-eyes). */
export function RequestAccessModal({ account, onClose, done }: { account: AdminAccount; onClose: () => void; done: (m: string) => void }) {
  const active = account.workspaces.filter((w) => w.status === "ACTIVE");
  const [workspace, setWorkspace] = useState(active[0]?.name ?? "");
  const [scope, setScope] = useState<AccessScope | null>(null);
  const [durationMin, setDuration] = useState<number | null>(60);
  const [ticket, setTicket] = useState("");
  const [reason, setReason] = useState("");
  const input = { workspace, scope, durationMin, ticket, reason };
  const block = requestBlocker(input);
  return (
    <Modal label="Request support access" onClose={onClose} width={560}>
      <ModalHead eyebrow="Break-glass · read-only · time-boxed" title={`Support access to ${account.name}`} onClose={onClose} />
      <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <Note tone="amber" icon="🔑">A <strong>second staff member</strong> must approve. When they do, the account owner is emailed, access starts, and it ends on its own. Everything you open is logged.</Note>
        {active.length === 0 ? <Note tone="info" icon="ℹ">This account has no active workspace, so there is nothing to access.</Note> : (
          <>
            <Field label="Workspace">
              <select className="input" value={workspace} onChange={(e) => setWorkspace(e.target.value)}>{active.map((w) => <option key={w.name}>{w.name}</option>)}</select>
            </Field>
            <div>
              <span className="label">Scope (read-only)</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {(Object.keys(SCOPES) as AccessScope[]).map((k) => (
                  <button key={k} type="button" aria-pressed={scope === k} onClick={() => setScope(k)}
                    style={{ textAlign: "left", cursor: "pointer", borderRadius: 10, padding: "9px 12px", border: `1.5px solid ${scope === k ? "var(--green-900)" : "var(--border-warm)"}`, background: scope === k ? "var(--green-wash)" : "var(--card)", fontFamily: "var(--font-sans)" }}>
                    <strong style={{ fontSize: 13 }}>{SCOPES[k].label}</strong>
                    <span style={{ display: "block", fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>{SCOPES[k].detail}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Duration</span>
              <div style={{ display: "flex", gap: 6 }}>{DURATIONS.map((d) => <button key={d} type="button" className="chip chip-sm" aria-pressed={durationMin === d} onClick={() => setDuration(d)}>{durationLabel(d)}</button>)}</div>
            </div>
            <Field label="Support ticket"><input className="input mono" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="SUP-1234" /></Field>
            <Field label="Reason (the approver and the owner see this)"><textarea className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What the owner asked for and what you need to look at" /></Field>
          </>
        )}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={!!block || !active.length} onClick={() => { const r = requestAccess(account.id, input); if (r.ok) done(`${r.request.ticket} sent for approval`); }}>{block ?? "Request approval"}</button>
      </ModalFoot>
    </Modal>
  );
}
