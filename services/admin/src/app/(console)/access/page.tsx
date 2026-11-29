"use client";
import { useState } from "react";
import { Note } from "@sauti/ui";
import { AccessTable } from "@/components/Access";
import { Body, ConsoleHeader } from "@/components/shell";
import { useStore } from "@/mocks/store";
import { statusAt, type AccessStatus } from "@/lib/access";
import { useNow } from "@/lib/clock";

const FILTERS: ("ALL" | AccessStatus)[] = ["ALL", "PENDING", "APPROVED", "EXPIRED", "REVOKED", "DENIED"];

/** Break-glass support access across all accounts (four-eyes approvals, live grants, history). */
export default function AccessPage() {
  const rows = useStore((s) => s.accessRequests);
  const now = useNow();
  const [f, setF] = useState<(typeof FILTERS)[number]>("ALL");
  const count = (k: AccessStatus) => rows.filter((r) => statusAt(r, now) === k).length;
  const shown = rows
    .filter((r) => f === "ALL" || statusAt(r, now) === f)
    .sort((a, b) => Number(statusAt(b, now) === "PENDING") - Number(statusAt(a, now) === "PENDING") || b.requestedAt.localeCompare(a.requestedAt));
  return (
    <>
      <ConsoleHeader title="Access requests" sub="Break-glass, read-only access to a tenant's data. Needs a second staff member's approval; the owner is notified; grants expire on their own." />
      <Body>
        <Note tone="info" icon="ℹ" style={{ marginBottom: 16 }}>To request access, open the account and use <strong>Request support access</strong>. Use the <strong>Acting as</strong> switcher (sidebar, dev only) to play the second approver.</Note>
        <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          {FILTERS.map((k) => <button key={k} className="chip chip-sm" aria-pressed={f === k} onClick={() => setF(k)}>{k === "ALL" ? `All ${rows.length}` : `${k === "APPROVED" ? "Live" : k[0] + k.slice(1).toLowerCase()} ${count(k)}`}</button>)}
        </div>
        <AccessTable rows={shown} showAccount />
      </Body>
    </>
  );
}
