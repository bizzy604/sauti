"use client";
import Link from "next/link";
import { useState } from "react";
import { AuditTable } from "@/components/AuditTable";
import { Body, ConsoleHeader } from "@/components/shell";
import { useStore } from "@/mocks/store";

/** Every staff action across the platform (F-20: all actions audited). Exportable for the DPA regulator. */
export default function AuditPage() {
  const rows = useStore((s) => s.audit);
  const accounts = useStore((s) => s.accounts);
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => !q.trim() || `${r.actor} ${r.action} ${r.detail}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <ConsoleHeader title="Audit log" sub="Every staff action, newest first. Entries cannot be edited or deleted."
        actions={<input className="input" aria-label="Filter audit log" placeholder="Filter by staff, action or detail…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 300, padding: "8px 12px", fontSize: 13 }} />} />
      <Body>
        <AuditTable rows={shown} empty="No matching entries" withAccount={(id) => {
          const a = accounts.find((x) => x.id === id);
          return a ? <Link href={`/accounts/${a.id}`} style={{ color: "var(--green-700)", fontWeight: 600, textDecoration: "none", fontSize: 12.5 }}>{a.name}</Link> : <span style={{ color: "var(--faint)" }}>—</span>;
        }} />
      </Body>
    </>
  );
}
