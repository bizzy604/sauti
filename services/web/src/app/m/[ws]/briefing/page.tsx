"use client";
import Link from "next/link";
import { useState } from "react";
import { band } from "@/lib/geo";
import { compact, n } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useStore } from "@/mocks/store";
import { BottomSheet, MobileAvatar } from "@/features/mobile/MobileKit";
import { StaleLine, useOnline } from "@/features/mobile/PwaKit";
import { offlineReason } from "@/features/mobile/pwa";
import { goalPct } from "@/features/mobile/logic";

const panel = { background: "var(--dark-card)", border: "1px solid var(--dark-border)", borderRadius: 20 } as const;

export default function Briefing() {
  const s = useSession();
  const base = `/w/${s.workspace.slug}`;
  const goal = useStore((st) => st.settings.fundraisingGoalKes);
  const broadcasts = useStore((st) => st.broadcasts);
  const logs = useStore((st) => st.fieldLogs);
  const [why, setWhy] = useState(false);
  const assignBlocked = offlineReason(useOnline(), "assign");
  const p = useStore((st) => st.profile);
  const WARDS = p.wards.filter((w) => w.contacts > 0);
  const COVERAGE_GAPS = p.coverageGaps;
  const SUPPORTER_STATS = p.supporters;

  // "The one thing today": cold-band wards with an agent gap, ranked by supporters at stake (deterministic pick).
  const slipping = [...WARDS].filter((w) => band("coverage", w) === 3 && COVERAGE_GAPS.some(([g]) => g === w.name)).sort((a, b) => b.contacts - a.contacts).slice(0, 2);
  const atStake = Math.round(slipping.reduce((a, w) => a + w.contacts, 0) / 10) * 10;
  const reach = Math.round(WARDS.reduce((a, w) => a + w.coverage * w.registered, 0) / Math.max(1, WARDS.reduce((a, w) => a + w.registered, 0)));
  const hot = WARDS.filter((w) => w.coverage < 25).length;
  const bestRally = logs.find((l) => l.type === "Rally");
  const reg = broadcasts.find((b) => b.id === "brd_reg");
  const raisedKes = p.donor.raisedKes;
  const pct = goalPct(raisedKes, goal);
  const showChest = s.can("donors.ledger.read") && pct !== null;

  const stats = [
    { value: `+${SUPPORTER_STATS.weekDelta}`, label: "New / wk", color: "var(--green-300)" },
    { value: `${reach}%`, label: "Reach", color: "var(--dark-text)" },
    { value: String(hot), label: "Hot wards", color: "#E0795F" },
  ];
  const wins = [
    bestRally && { dot: "var(--green-300)", text: `${bestRally.detail.split(" · ")[0]} rally drew ${bestRally.detail.split(" · ")[1]?.replace(" attended", "")} — best yet`, meta: "Yesterday · +2% area momentum" },
    { dot: "var(--green-300)", text: `Voter reg drive added ${SUPPORTER_STATS.weekDelta} supporters`, meta: "This week" },
    reg && { dot: "var(--amber)", text: `${n(reg.sent)} reached on registration SMS`, meta: `${reg.rate} delivered` },
  ].filter(Boolean) as { dot: string; text: string; meta: string }[];

  return (
    <div style={{ color: "#EDE7DA", paddingBottom: 24 }}>
      <div style={{ padding: "18px 22px 18px", display: "flex", alignItems: "center", gap: 13 }}>
        <Link href={`/m/${s.workspace.slug}`} aria-label="Back to home" style={{ fontSize: 26, color: "var(--hero-muted)", textDecoration: "none", lineHeight: 1 }}>‹</Link>
        <div style={{ flex: 1 }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--dark-muted)" }}>AI Daily Briefing</div>
          <h1 className="serif" style={{ fontWeight: 700, fontSize: 22, color: "var(--dark-text)", margin: "3px 0 0" }}>Where you stand</h1>
          <StaleLine dark />
        </div>
        <MobileAvatar dark />
      </div>

      <section style={{ ...panel, margin: "0 16px 14px", padding: "19px 20px" }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "#7FB597", marginBottom: 9 }}>The one thing today</div>
        <div className="serif" style={{ fontWeight: 600, fontSize: 18, lineHeight: 1.4, color: "var(--dark-text)" }}>
          {slipping.map((w) => w.name).join(" and ")} are slipping. Two more canvassers there this week protects {n(atStake)} votes.
        </div>
        <div style={{ display: "flex", gap: 9, marginTop: 15 }}>
          {s.can("agents.write") && slipping[0] && (
            assignBlocked
              ? <span aria-disabled="true" style={{ flex: 1, textAlign: "center", background: "rgba(255,255,255,.06)", color: "var(--dark-muted)", borderRadius: 11, padding: 11, fontSize: 12.5, fontWeight: 700 }}>{assignBlocked}</span>
              : <Link href={`${base}/agents?ward=${encodeURIComponent(slipping[0].name)}`} style={{ flex: 1, textAlign: "center", background: "var(--green-700)", color: "#EAFBEF", borderRadius: 11, padding: 11, fontSize: 12.5, fontWeight: 700, textDecoration: "none" }}>Assign agents</Link>
          )}
          <button onClick={() => setWhy(true)} style={{ flex: 1, background: "rgba(255,255,255,.06)", border: "1px solid var(--dark-border)", borderRadius: 11, padding: 11, fontSize: 12.5, fontWeight: 600, color: "#D8CFBF", cursor: "pointer", fontFamily: "var(--font-sans)" }}>Ask why</button>
        </div>
      </section>

      <div style={{ margin: "0 16px 14px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        {stats.map((b) => (
          <div key={b.label} style={{ ...panel, borderRadius: 15, padding: "13px 12px", textAlign: "center" }}>
            <div style={{ fontWeight: 700, fontSize: 21, color: b.color }}>{b.value}</div>
            <div className="mono" style={{ fontSize: 8.5, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--dark-muted)", marginTop: 4 }}>{b.label}</div>
          </div>
        ))}
      </div>

      <section style={{ ...panel, margin: "0 16px 14px", padding: "8px 18px 14px" }}>
        <h2 className="serif" style={{ fontWeight: 600, fontSize: 16, color: "var(--dark-text)", margin: 0, padding: "12px 0 6px" }}>This week&apos;s wins</h2>
        {wins.map((w) => (
          <div key={w.text} style={{ display: "flex", gap: 12, padding: "11px 0", borderTop: "1px solid #2A2218" }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: w.dot, marginTop: 5, flexShrink: 0 }} />
            <div style={{ flex: 1 }}><div style={{ fontSize: 13, color: "#EDE7DA" }}>{w.text}</div><div className="mono" style={{ fontSize: 10, color: "#7E715B", marginTop: 2 }}>{w.meta}</div></div>
          </div>
        ))}
      </section>

      {showChest && (
        <section style={{ margin: "0 16px", background: "linear-gradient(160deg,#0E5A3B,#0A3F2A)", borderRadius: 20, padding: "19px 20px", color: "#EAFBEF" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div>
              <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "#7FB597" }}>War chest · M-Pesa reconciled</div>
              <div className="serif" style={{ fontWeight: 800, fontSize: 32, marginTop: 6 }}>KES {compact(raisedKes)}</div>
            </div>
            <div style={{ textAlign: "right", fontSize: 12, color: "var(--hero-muted)" }}>of {compact(goal)} goal<div style={{ fontWeight: 700, fontSize: 15, color: "var(--green-300)", marginTop: 2 }}>{pct}%</div></div>
          </div>
          <div style={{ height: 8, background: "rgba(255,255,255,.12)", borderRadius: 5, marginTop: 14, overflow: "hidden" }}><div style={{ width: `${pct}%`, height: "100%", background: "var(--green-300)", borderRadius: 5 }} /></div>
        </section>
      )}

      {why && (
        <BottomSheet dark eyebrow="Ask why" title="Why these two wards" onClose={() => setWhy(false)}>
          <div style={{ fontSize: 13, lineHeight: 1.55, color: "#D8CFBF", marginBottom: 12 }}>Every number below links to the metric it came from.</div>
          {slipping.map((w) => {
            const gap = COVERAGE_GAPS.find(([g]) => g === w.name);
            return (
              <div key={w.id} style={{ ...panel, borderRadius: 14, padding: "13px 14px", marginBottom: 10 }}>
                <div style={{ fontWeight: 700, color: "var(--dark-text)" }}>{w.name} <span className="mono" style={{ fontSize: 10, color: "var(--dark-muted)", fontWeight: 400 }}>· {w.constituency}</span></div>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 12.5, color: "#D8CFBF", lineHeight: 1.7 }}>
                  <li>Canvassing coverage <Link href={`${base}/geo?layer=coverage&unit=${w.id}`} style={{ color: "#E0795F", fontWeight: 700 }}>{w.coverage}%</Link> — {band("coverage", w) === 3 ? "cold band (under 38%)" : "patchy"}</li>
                  {gap && <li>Agents <Link href={`${base}/agents`} style={{ color: "#E0795F", fontWeight: 700 }}>{gap[1]} of {gap[2]}</Link> needed</li>}
                  <li>SMS delivery <Link href={`${base}/geo?layer=sms&unit=${w.id}`} style={{ color: "var(--green-300)", fontWeight: 700 }}>{w.sms}%</Link></li>
                  <li><Link href={`${base}/geo?unit=${w.id}`} style={{ color: "var(--dark-text)", fontWeight: 700 }}>{n(w.contacts)}</Link> supporters on the list here</li>
                </ul>
              </div>
            );
          })}
          <div className="mono" style={{ fontSize: 10, color: "var(--dark-meta)", marginTop: 4 }}>“Votes protected” = supporters in both wards, rounded to 10.</div>
        </BottomSheet>
      )}
    </div>
  );
}
