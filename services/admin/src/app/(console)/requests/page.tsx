"use client";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, Modal, ModalFoot, ModalHead, Note, Toast } from "@sauti/ui";
import { Body, ConsoleHeader } from "@/components/shell";
import type { Dsr } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { completeDsr, dsrDeadline } from "@/lib/actions";
import { date, STATUS_BADGE } from "@/lib/format";

/** Data-subject (erasure) requests across every account (R-6: done within 24 h; F-20 DSR deletions). */
export default function RequestsPage() {
  const dsrs = useStore((s) => s.dsrs);
  const accounts = useStore((s) => s.accounts);
  const [confirm, setConfirm] = useState<Dsr | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const pending = dsrs.filter((d) => d.status === "PENDING").sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  const done = dsrs.filter((d) => d.status === "DONE");
  return (
    <>
      <ConsoleHeader title="Data requests" sub="Erasure requests from every workspace. Each must be completed within 24 hours of receipt (DPA 2019, product rule R-6)." />
      <Body>
        <Note tone="info" icon="ℹ" style={{ marginBottom: 16 }}>Campaign owners and managers handle most requests in their own Settings → Compliance. This queue is for requests escalated to Sauti, suspended accounts, and anything nearing its deadline.</Note>
        <section className="card" style={{ overflow: "hidden" }}>
          {dsrs.length === 0 ? <EmptyState title="No requests" /> : (
            <table className="tbl">
              <thead><tr><th>Requester</th><th>Workspace</th><th>Received</th><th>Deadline</th><th>Status</th><th /></tr></thead>
              <tbody>{[...pending, ...done].map((d) => {
                const dl = dsrDeadline(d.receivedAt);
                const a = accounts.find((x) => x.id === d.accountId);
                return (
                  <tr key={d.id}>
                    <td><strong>{d.requester}</strong><div className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{d.phoneMasked}</div></td>
                    <td>{d.workspace}{a && <div><Link href={`/accounts/${a.id}`} className="mono" style={{ fontSize: 10.5, color: "var(--green-700)", textDecoration: "none" }}>{a.name} →</Link></div>}</td>
                    <td style={{ fontSize: 12, color: "var(--faint)" }}>{date(d.receivedAt)}</td>
                    <td className="mono" style={{ fontSize: 12, fontWeight: 600, color: d.status === "DONE" ? "var(--faint)" : dl.overdue ? "var(--brick)" : dl.msLeft < 4 * 3_600_000 ? "var(--amber-badge-text)" : "var(--green-700)" }}>{d.status === "DONE" ? "—" : dl.label}</td>
                    <td><span className={`badge ${d.status === "DONE" ? STATUS_BADGE.DONE : dl.overdue ? "b-red" : "b-amber"}`}>{d.status === "DONE" ? "ERASED" : dl.overdue ? "OVERDUE" : "PENDING"}</span></td>
                    <td style={{ textAlign: "right" }}>{d.status === "PENDING" && <button className="btn btn-ghost" style={{ padding: "6px 11px", fontSize: 12, color: "var(--brick)" }} onClick={() => setConfirm(d)}>Erase now</button>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
        </section>
      </Body>
      {confirm && (
        <Modal label="Confirm erasure" onClose={() => setConfirm(null)} width={460}>
          <ModalHead eyebrow="DPA erasure · cannot be undone" title={`Erase ${confirm.requester}?`} onClose={() => setConfirm(null)} />
          <div style={{ padding: "14px 24px 0", fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
            The contact and all message history in <strong>{confirm.workspace}</strong> are hard-deleted. The phone stays on the suppression list so it is never imported or messaged again. This action is recorded against your name.
          </div>
          <ModalFoot>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => setConfirm(null)}>Keep</button>
            <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} onClick={() => { completeDsr(confirm.id); setToast(`${confirm.requester} erased`); setConfirm(null); }}>Erase permanently</button>
          </ModalFoot>
        </Modal>
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}
