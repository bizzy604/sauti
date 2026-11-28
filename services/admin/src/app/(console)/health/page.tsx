"use client";
import { Note } from "@sauti/ui";
import { Body, ConsoleHeader } from "@/components/shell";
import { HEALTH } from "@/mocks/fixtures";
import { n, STATUS_BADGE } from "@/lib/format";

/** Platform health (F-20): gateways and pipelines. Live from the api's health + queue metrics in production. */
export default function HealthPage() {
  const degraded = HEALTH.gateways.filter((g) => g.status !== "HEALTHY" && g.status !== "STANDBY");
  return (
    <>
      <ConsoleHeader title="Health" sub="Gateways and background pipelines across all accounts." />
      <Body>
        {degraded.length > 0 && <Note tone="amber" icon="⚠" style={{ marginBottom: 16 }}><strong>{degraded.map((g) => g.name).join(", ")}</strong> degraded: M-Pesa confirmations are slow, so donation verification shows “pending” more often. No action needed unless it lasts over an hour.</Note>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 14, marginBottom: 22 }}>
          {HEALTH.gateways.map((g) => (
            <section key={g.name} className="card" style={{ padding: "16px 18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><strong style={{ fontSize: 14 }}>{g.name}</strong><span className={`badge ${STATUS_BADGE[g.status]}`}>{g.status}</span></div>
              <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 3 }}>{g.role}</div>
              <div className="mono" style={{ display: "flex", gap: 16, marginTop: 12, fontSize: 11.5, color: "var(--muted)" }}>
                <span>p95 {n(g.p95ms)} ms</span>{g.deliveryPct > 0 && <span>delivered {g.deliveryPct}%</span>}{g.rateKes > 0 && <span>KES {g.rateKes.toFixed(2)}/msg</span>}
              </div>
            </section>
          ))}
        </div>
        <section className="card" style={{ overflow: "hidden" }}>
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--divider-head)" }}><h2 className="card-title" style={{ margin: 0 }}>Queues</h2></div>
          <table className="tbl">
            <thead><tr><th>Queue</th><th>Depth</th><th>Oldest job</th><th>Workers</th><th>State</th></tr></thead>
            <tbody>{HEALTH.queues.map((q) => {
              const slow = q.oldestSec > 300;
              return <tr key={q.name}><td className="mono">{q.name}</td><td className="mono">{n(q.depth)}</td><td className="mono" style={{ color: slow ? "var(--brick)" : undefined }}>{q.oldestSec ? `${q.oldestSec}s` : "—"}</td><td>{q.workers}</td><td><span className={`badge ${slow ? "b-amber" : "b-green"}`}>{slow ? "LAGGING" : "OK"}</span></td></tr>;
            })}</tbody>
          </table>
        </section>
      </Body>
    </>
  );
}
