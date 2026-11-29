"use client";
import { cols as rg, minw } from "@sauti/ui";
/** Broadcast history (03 §10 gap fill): landing view for roles with messages.read but not messages.send. */
import Link from "next/link";
import { StatTile } from "@/components/ui";
import { kes, n, rel } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useStore } from "@/mocks/store";
import { STATUS_META } from "./ui";

export function History() {
  const s = useSession();
  const base = `/w/${s.workspace.slug}`;
  const broadcasts = useStore((st) => st.broadcasts);
  const sent = broadcasts.filter((b) => (b.status ?? "SENT") === "SENT");
  const totalSent = sent.reduce((a, b) => a + b.sent, 0);
  const avg = totalSent ? sent.reduce((a, b) => a + b.sent * (parseFloat(b.rate) || 0), 0) / totalSent : 0;
  const spend = broadcasts.reduce((a, b) => a + (b.status === "CANCELLED" ? 0 : b.costCents), 0);
  const aggregate = s.access("messages.read") === "aggregate";

  return (
    <div style={{ padding: "22px 32px 40px", maxWidth: 1620, width: "100%" }}>
      <div style={{ marginBottom: 18 }}>
        <div className="eyebrow-lg" style={{ fontSize: 11, letterSpacing: ".14em", color: "var(--brick)", marginBottom: 6 }}>Broadcasts</div>
        <h1 className="h1" style={{ fontSize: 26 }}>Broadcast history</h1>
        <div style={{ fontSize: 13, color: "var(--faint)", marginTop: 6 }}>
          {s.workspace.status === "ARCHIVED" ? "This campaign is archived; sending is disabled." : "Your role can view broadcast results. Sending needs an Owner or Manager."}
        </div>
      </div>
      <div style={{ display: "grid", ...rg("repeat(4,1fr)", { md: "repeat(2,1fr)", sm: "repeat(2,1fr)" }), gap: 14, marginBottom: 18 }}>
        <StatTile label="Broadcasts" value={n(broadcasts.length)} sub="this campaign" />
        <StatTile label="Messages sent" value={n(totalSent)} sub="SMS + WhatsApp" />
        <StatTile label="Avg delivery" value={avg ? avg.toFixed(1) + "%" : "—"} sub="weighted by volume" color="var(--green-700)" />
        <StatTile label="Spend" value={kes(spend)} sub="billed to the SMS wallet" />
      </div>
      <section className="card" style={{ overflow: "hidden" }}>
        <div className="thead" style={{ display: "grid", ...rg("2.2fr 1fr 1fr 1fr 1fr 1fr", { sm: "2.2fr 1fr 1fr 1fr 1fr 1fr" }), ...minw(640), padding: "12px 20px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
          <div>Title</div><div>Channel</div><div>Sent</div><div>Delivery</div><div>Cost</div><div>Date</div>
        </div>
        {broadcasts.map((b) => {
          const st = STATUS_META[b.status ?? "SENT"];
          return (
            <Link key={b.id} href={`${base}/messages/${b.id}`} className="row" style={{ display: "grid", ...rg("2.2fr 1fr 1fr 1fr 1fr 1fr", { sm: "2.2fr 1fr 1fr 1fr 1fr 1fr" }), ...minw(640), padding: "13px 20px", borderBottom: "1px solid var(--divider)", fontSize: 13, alignItems: "center", color: "var(--ink)", textDecoration: "none" }}>
              <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: st.dot }} />{b.title}</div>
              <div className="mono" style={{ fontSize: 11.5, color: "var(--muted)" }}>{b.channel}</div>
              <div>{n(b.sent)}</div>
              <div style={{ color: "var(--green-700)", fontWeight: 600 }}>{b.status && b.status !== "SENT" ? <span style={{ color: st.color }} className="mono">{st.text}</span> : b.rate}</div>
              <div>{kes(b.costCents)}</div>
              <div className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{rel(b.at)} ago</div>
            </Link>
          );
        })}
      </section>
      {aggregate && <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 10 }}>Viewer access shows totals only; per-recipient delivery is hidden.</div>}
    </div>
  );
}
