"use client";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, Field, Modal, ModalFoot, ModalHead, Seg, Toast } from "@sauti/ui";
import { MOCK_NOW } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { STATUS_BADGE_INVOICE, invoiceStatus, periodLabel, refExample, totalKes, type Invoice, type PaymentMethod } from "@/lib/billing";
import { payInvoice, sendInvoice } from "@/lib/support";
import { date, n } from "@/lib/format";

const kesWhole = (v: number) => `KES ${n(v)}`;

/** Invoice table: the Billing page (all accounts) and an account's Billing tab. */
export function InvoiceTable({ rows, showAccount }: { rows: Invoice[]; showAccount?: boolean }) {
  const accounts = useStore((s) => s.accounts);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  if (!rows.length) return <section className="card"><EmptyState title="No invoices" body="Generate this month's invoices from the Billing page." /></section>;
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      <table className="tbl">
        <thead><tr><th>Invoice</th>{showAccount && <th>Account</th>}<th>Period</th><th style={{ textAlign: "right" }}>Plan fee</th><th style={{ textAlign: "right" }}>SMS on credit</th><th style={{ textAlign: "right" }}>Total</th><th>Due</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((i) => {
            const st = invoiceStatus(i, MOCK_NOW);
            const acc = accounts.find((a) => a.id === i.accountId);
            return (
              <tr key={i.id}>
                <td className="mono" style={{ fontWeight: 600, fontSize: 12 }}>{i.number}</td>
                {showAccount && <td>{acc ? <Link href={`/accounts/${acc.id}`} style={{ color: "var(--green-700)", fontWeight: 600, textDecoration: "none" }}>{acc.name}</Link> : i.accountId}</td>}
                <td>{periodLabel(i.period)}</td>
                <td className="mono" style={{ textAlign: "right", fontSize: 12 }}>{kesWhole(i.planFeeKes)}</td>
                <td className="mono" style={{ textAlign: "right", fontSize: 12, color: i.smsOverageKes ? "var(--brick)" : "var(--faint)" }}>{i.smsOverageKes ? kesWhole(i.smsOverageKes) : "—"}</td>
                <td className="mono" style={{ textAlign: "right", fontSize: 12, fontWeight: 600 }}>{kesWhole(totalKes(i))}</td>
                <td style={{ fontSize: 12, color: st === "OVERDUE" ? "var(--brick)" : "var(--faint)", fontWeight: st === "OVERDUE" ? 600 : 400 }}>{i.status === "DRAFT" ? "on sending" : date(i.dueAt)}</td>
                <td>
                  <span className={`badge ${STATUS_BADGE_INVOICE[st]}`}>{st}</span>
                  {i.paymentRef && <div className="mono" style={{ fontSize: 10, color: "var(--faint)", marginTop: 3 }}>{i.paymentMethod} {i.paymentRef}</div>}
                </td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {i.status === "DRAFT" && <button className="btn btn-secondary" style={{ padding: "6px 11px", fontSize: 12 }} onClick={() => { const r = sendInvoice(i.id); if (r.ok) setToast(`${i.number} sent to the owner`); }}>Send</button>}
                  {i.status === "SENT" && (
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      <button className="btn btn-confirm" style={{ padding: "6px 11px", fontSize: 12 }} onClick={() => setPaying(i)}>Record payment</button>
                      {st === "OVERDUE" && acc && acc.status !== "SUSPENDED" && <Link href={`/accounts/${acc.id}?suspend=1`} className="mono" style={{ fontSize: 10.5, color: "var(--brick)", fontWeight: 600, textDecoration: "none" }}>SUSPEND →</Link>}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {paying && <PayModal inv={paying} onClose={() => setPaying(null)} done={(m) => { setPaying(null); setToast(m); }} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </section>
  );
}

function PayModal({ inv, onClose, done }: { inv: Invoice; onClose: () => void; done: (m: string) => void }) {
  const [method, setMethod] = useState<PaymentMethod>("M-Pesa");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal label="Record payment" onClose={onClose} width={460}>
      <ModalHead eyebrow={`Record payment · ${kesWhole(totalKes(inv))}`} title={inv.number} onClose={onClose} eyebrowColor="var(--green-700)" />
      <div style={{ padding: "14px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <Seg label="Payment method" options={["M-Pesa", "EFT", "Cheque"] as const} value={method} onChange={(m) => { setMethod(m); setErr(null); }} />
        <Field label={`${method} reference`}><input className="input mono" autoFocus value={ref} onChange={(e) => { setRef(e.target.value); setErr(null); }} placeholder={refExample(method)} /></Field>
        {err && <div role="alert" style={{ fontSize: 12.5, color: "var(--brick)", fontWeight: 600 }}>{err}</div>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!ref.trim()} onClick={() => { const r = payInvoice(inv.id, method, ref); if (r.ok) done(`${inv.number} marked paid`); else setErr(r.error); }}>{ref.trim() ? "Mark paid" : "Enter the reference"}</button>
      </ModalFoot>
    </Modal>
  );
}
