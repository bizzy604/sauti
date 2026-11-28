"use client";
import Link from "next/link";
import { useState } from "react";
import { PLANS } from "@sauti/provisioning";
import { EmptyState, StatTile } from "@sauti/ui";
import { Body, ConsoleHeader } from "@/components/shell";
import { ProvisionModal } from "@/components/ProvisionModal";
import { useStore } from "@/mocks/store";
import { contact, kes, n, rel, STATUS_BADGE } from "@/lib/format";
import { limitsOf } from "@/lib/actions";

const FILTERS = ["ALL", "ACTIVE", "INVITED", "SUSPENDED"] as const;

export default function AccountsPage() {
  const accounts = useStore((s) => s.accounts);
  const topups = useStore((s) => s.topups).filter((t) => t.status === "PENDING");
  const [q, setQ] = useState("");
  const [f, setF] = useState<(typeof FILTERS)[number]>("ALL");
  const [open, setOpen] = useState(false);

  const shown = accounts.filter((a) => (f === "ALL" || a.status === f) && (!q.trim() || `${a.name} ${a.ownerName} ${a.ownerContact}`.toLowerCase().includes(q.trim().toLowerCase())));
  const count = (s: string) => accounts.filter((a) => a.status === s).length;
  const float = accounts.reduce((t, a) => t + a.walletCents, 0);
  const mrr = accounts.filter((a) => a.status === "ACTIVE").reduce((t, a) => t + PLANS[a.plan].monthlyKes, 0);

  return (
    <>
      <ConsoleHeader title="Accounts" sub="Candidates and organisations on Sauti. Provisioning is the only way in: there is no public sign-up."
        actions={<button className="btn btn-primary" onClick={() => setOpen(true)}>＋ Provision account</button>} />
      <Body>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 20 }}>
          <StatTile label="Active accounts" value={String(count("ACTIVE"))} sub={`${n(accounts.reduce((t, a) => t + a.workspaces.filter((w) => w.status === "ACTIVE").length, 0))} live workspaces`} />
          <StatTile label="Awaiting owner" value={String(count("INVITED"))} sub="invite sent, not accepted" color={count("INVITED") ? "var(--amber-text)" : undefined} />
          <StatTile label="SMS wallet float" value={kes(float)} sub={topups.length ? `${topups.length} top-up${topups.length === 1 ? "" : "s"} to apply` : "all top-ups applied"} subColor={topups.length ? "var(--brick)" : undefined} />
          <StatTile label="Plan revenue / month" value={`KES ${n(mrr)}`} sub="active accounts, invoiced" />
        </div>

        <section className="card" style={{ overflow: "hidden" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "14px 16px", borderBottom: "1px solid var(--divider-head)", flexWrap: "wrap" }}>
            {FILTERS.map((k) => <button key={k} className="chip chip-sm" aria-pressed={f === k} onClick={() => setF(k)}>{k === "ALL" ? `All ${accounts.length}` : `${k[0]}${k.slice(1).toLowerCase()} ${count(k)}`}</button>)}
            <div style={{ flex: 1 }} />
            <input className="input" aria-label="Search accounts" placeholder="Search name, owner, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 280, padding: "8px 12px", fontSize: 13 }} />
          </div>
          {shown.length === 0 ? (
            <EmptyState title={accounts.length ? "No accounts match" : "No accounts yet"} body={accounts.length ? "Try another filter or search." : "Provision the first candidate to send them an invite."}
              action={!accounts.length ? <button className="btn btn-primary" onClick={() => setOpen(true)}>＋ Provision account</button> : undefined} />
          ) : (
            <table className="tbl">
              <thead><tr><th>Account</th><th>Owner</th><th>Plan</th><th>Workspaces</th><th>Contacts</th><th>SMS wallet</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {shown.map((a) => {
                  const contacts = a.workspaces.reduce((t, w) => t + w.contacts, 0);
                  const lim = limitsOf(a).contacts;
                  return (
                    <tr key={a.id} className="row">
                      <td><Link href={`/accounts/${a.id}`} style={{ color: "var(--ink)", fontWeight: 600, textDecoration: "none" }}>{a.name}</Link><div className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{a.kind === "CANDIDATE" ? "CANDIDATE" : "ORGANISATION"} · {a.id}</div></td>
                      <td>{a.ownerName}<div className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{contact(a.ownerContact)}</div></td>
                      <td><span className="badge b-grey">{PLANS[a.plan].label.toUpperCase()}</span></td>
                      <td>{a.workspaces.filter((w) => w.status === "ACTIVE").length}<span style={{ color: "var(--faint)" }}> / {a.workspaces.length}</span></td>
                      <td className="mono" style={{ fontSize: 12, color: contacts > lim * 0.9 ? "var(--brick)" : undefined }}>{n(contacts)}<span style={{ color: "var(--faint)" }}> / {n(lim)}</span></td>
                      <td className="mono" style={{ fontSize: 12 }}>{kes(a.walletCents)}</td>
                      <td><span className={`badge ${STATUS_BADGE[a.status]}`}>{a.status}</span></td>
                      <td style={{ color: "var(--faint)", fontSize: 12 }}>{rel(a.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </Body>
      {open && <ProvisionModal onClose={() => setOpen(false)} />}
    </>
  );
}
