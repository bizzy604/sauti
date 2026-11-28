"use client";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, Field, Modal, ModalFoot, ModalHead, Toast } from "@sauti/ui";
import { Body, ConsoleHeader } from "@/components/shell";
import type { SenderIdRequest } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { decideSenderId } from "@/lib/actions";
import { rel, STATUS_BADGE } from "@/lib/format";

/** Cross-account sender-ID registry (F-20). Staff file with the Communications Authority and record the outcome. */
export default function SenderIdsPage() {
  const rows = useStore((s) => s.senderIds);
  const accounts = useStore((s) => s.accounts);
  const [deciding, setDeciding] = useState<{ r: SenderIdRequest; d: "APPROVED" | "REJECTED" } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const pending = rows.filter((r) => r.status === "PENDING_CA");
  const sorted = [...pending, ...rows.filter((r) => r.status !== "PENDING_CA")];
  return (
    <>
      <ConsoleHeader title="Sender IDs" sub={`${pending.length} waiting on the Communications Authority. CA approval can take several months; campaigns send as SAUTI until then.`} />
      <Body>
        <section className="card" style={{ overflow: "hidden" }}>
          {sorted.length === 0 ? <EmptyState title="No sender ID requests" /> : (
            <table className="tbl">
              <thead><tr><th>Sender ID</th><th>Account</th><th>Purpose</th><th>Submitted</th><th>CA ref</th><th>Status</th><th /></tr></thead>
              <tbody>{sorted.map((r) => {
                const a = accounts.find((x) => x.id === r.accountId);
                return (
                  <tr key={r.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{r.value}</td>
                    <td>{a ? <Link href={`/accounts/${a.id}`} style={{ color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>{a.name}</Link> : r.accountId}</td>
                    <td>{r.purpose}</td>
                    <td style={{ fontSize: 12, color: "var(--faint)" }}>{rel(r.submittedAt)}</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{r.caRef ?? "—"}</td>
                    <td><span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status === "PENDING_CA" ? "WITH CA" : r.status}</span></td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {r.status === "PENDING_CA" && (
                        <span style={{ display: "inline-flex", gap: 8 }}>
                          <button className="btn btn-confirm" style={{ padding: "6px 11px", fontSize: 12 }} onClick={() => setDeciding({ r, d: "APPROVED" })}>Approved</button>
                          <button className="btn btn-ghost" style={{ padding: "6px 11px", fontSize: 12, color: "var(--brick)" }} onClick={() => setDeciding({ r, d: "REJECTED" })}>Rejected</button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
        </section>
      </Body>
      {deciding && <Decide {...deciding} onClose={() => setDeciding(null)} done={(m) => { setDeciding(null); setToast(m); }} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Decide({ r, d, onClose, done }: { r: SenderIdRequest; d: "APPROVED" | "REJECTED"; onClose: () => void; done: (m: string) => void }) {
  const [ref, setRef] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal label="Record CA decision" onClose={onClose} width={460}>
      <ModalHead eyebrow={`CA ${d === "APPROVED" ? "approved" : "rejected"}`} title={r.value} onClose={onClose} eyebrowColor={d === "APPROVED" ? "var(--green-700)" : "var(--brick)"} />
      <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>{d === "APPROVED" ? "The campaign can select this sender in the composer straight away." : "The campaign keeps sending as SAUTI and can request another ID."}</div>
        <Field label="CA reference"><input className="input mono" autoFocus value={ref} onChange={(e) => { setRef(e.target.value); setErr(null); }} placeholder="CA/SID/26/1402" /></Field>
        {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className={`btn ${d === "APPROVED" ? "btn-confirm" : "btn-primary"} btn-lg`} style={{ flex: 1.4 }} onClick={() => { const x = decideSenderId(r.id, d, ref); if (x.ok) done(`${r.value} ${d === "APPROVED" ? "approved" : "rejected"}`); else setErr(x.error); }}>Record {d === "APPROVED" ? "approval" : "rejection"}</button>
      </ModalFoot>
    </Modal>
  );
}
