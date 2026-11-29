"use client";
import { useState } from "react";
import { StatTile, Toast } from "@sauti/ui";
import { InvoiceTable } from "@/components/Invoices";
import { Body, ConsoleHeader } from "@/components/shell";
import { MOCK_NOW } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { invoiceStatus, periodLabel, periodOf, totalKes, type InvoiceStatus } from "@/lib/billing";
import { generateMonth } from "@/lib/support";
import { n } from "@/lib/format";

const FILTERS: ("ALL" | InvoiceStatus)[] = ["ALL", "DRAFT", "SENT", "OVERDUE", "PAID"];

/** Manual invoicing across accounts (01 §2: no self-serve billing at MVP). */
export default function BillingPage() {
  const invoices = useStore((s) => s.invoices);
  const [f, setF] = useState<(typeof FILTERS)[number]>("ALL");
  const [toast, setToast] = useState<string | null>(null);
  const period = periodOf(MOCK_NOW);
  const st = (i: (typeof invoices)[number]) => invoiceStatus(i, MOCK_NOW);
  const sum = (k: InvoiceStatus) => invoices.filter((i) => st(i) === k).reduce((t, i) => t + totalKes(i), 0);
  const count = (k: InvoiceStatus) => invoices.filter((i) => st(i) === k).length;
  const shown = invoices.filter((i) => f === "ALL" || st(i) === f).sort((a, b) => b.number.localeCompare(a.number));
  return (
    <>
      <ConsoleHeader title="Billing" sub="Monthly plan invoices, sent and reconciled by hand. Terms: 14 days. SMS is prepaid from each account's wallet."
        actions={<button className="btn btn-primary" onClick={() => { const k = generateMonth(); setToast(k ? `${k} draft invoice${k === 1 ? "" : "s"} created for ${periodLabel(period)}` : `Every active account already has a ${periodLabel(period)} invoice`); }}>Generate {periodLabel(period)} invoices</button>} />
      <Body>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 20 }}>
          <StatTile label="Overdue" value={`KES ${n(sum("OVERDUE"))}`} sub={`${count("OVERDUE")} invoice(s)`} color={count("OVERDUE") ? "var(--brick)" : undefined} />
          <StatTile label="Awaiting payment" value={`KES ${n(sum("SENT"))}`} sub={`${count("SENT")} sent, not yet due`} />
          <StatTile label="Drafts" value={String(count("DRAFT"))} sub="not sent yet" />
          <StatTile label="Collected" value={`KES ${n(sum("PAID"))}`} sub={`${count("PAID")} paid`} color="var(--green-700)" />
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          {FILTERS.map((k) => <button key={k} className="chip chip-sm" aria-pressed={f === k} onClick={() => setF(k)}>{k === "ALL" ? `All ${invoices.length}` : `${k[0]}${k.slice(1).toLowerCase()} ${count(k)}`}</button>)}
        </div>
        <InvoiceTable rows={shown} showAccount />
      </Body>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}
