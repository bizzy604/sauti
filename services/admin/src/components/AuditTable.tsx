"use client";
import type { ReactNode } from "react";
import { EmptyState } from "@sauti/ui";
import { rel } from "@/lib/format";

/** Staff action log (F-20: every console action is audited). */
export function AuditTable({ rows, empty, withAccount }: { rows: { id: string; at: string; actor: string; action: string; detail: string; accountId?: string }[]; empty: string; withAccount?: (id?: string) => ReactNode }) {
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      {rows.length === 0 ? <EmptyState title={empty} /> : (
        <table className="tbl">
          <thead><tr><th>When</th><th>Staff</th><th>Action</th>{withAccount && <th>Account</th>}<th>Detail</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}><td style={{ fontSize: 12, color: "var(--faint)", whiteSpace: "nowrap" }}>{rel(r.at)}</td><td style={{ fontSize: 12.5 }}>{r.actor}</td><td className="mono" style={{ fontSize: 11.5 }}>{r.action}</td>{withAccount && <td>{withAccount(r.accountId)}</td>}<td style={{ fontSize: 12.5 }}>{r.detail}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}
