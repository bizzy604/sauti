"use client";
import Link from "next/link";
import { useState } from "react";
import { Avatar, Toast } from "@/components/ui";
import { BAND_COLORS, band } from "@/lib/geo";
import { daysToPoll, n, now, rel } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useStore } from "@/mocks/store";
import { BottomSheet, MobileAvatar, confirmAttendance, useConfirmed } from "@/features/mobile/MobileKit";
import { StaleLine, useOnline } from "@/features/mobile/PwaKit";
import { offlineReason } from "@/features/mobile/pwa";
import { greetingDate, momentum, nextEvent, notableWards, shortDate, sparkline } from "@/features/mobile/logic";

const card = { background: "var(--card)", borderRadius: 18, padding: "16px 18px", boxShadow: "0 1px 2px rgba(28,27,24,.05)" } as const;

export default function CandidateHome() {
  const s = useSession();
  const events = useStore((st) => st.events);
  const agents = useStore((st) => st.agents);
  const logs = useStore((st) => st.fieldLogs).slice(0, 3);
  const [brief, setBrief] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const today = now().toISOString().slice(0, 10);
  const ev = nextEvent(events, today);
  const isConfirmed = useConfirmed(ev?.id);
  const online = useOnline();
  const confirmBlocked = offlineReason(online, "confirm");
  const p = useStore((st) => st.profile);
  const sup = p.supporters;
  // wards in this workspace's scope with campaign activity (MCA: its one ward)
  const scoped = p.wards.filter((w) => w.contacts > 0);
  const m = momentum(p.dailyNew);
  const spark = sparkline(p.dailyNew);
  const wards = notableWards(scoped);
  const covered = scoped.filter((w) => w.volunteers > 0 && band("coverage", w) < 3).length;
  const activeAgents = p.field.activeAgents;

  const tiles = [
    s.can("supporters.read") && { label: "Supporters", value: n(sup.total), delta: `▲ ${sup.weekDelta} this week`, good: true },
    s.can("supporters.read") && { label: "Opted-in", value: sup.total ? `${((sup.optedIn / sup.total) * 100).toFixed(1)}%` : "—", delta: `${n(sup.optedIn)} reachable`, good: false },
    s.can("fieldops.read") && { label: "Active agents", value: String(activeAgents), delta: `${covered} wards covered`, good: false },
    s.can("messages.read") && { label: "SMS delivery", value: p.sms.deliveryPct, delta: p.sms.deltaPts, good: p.sms.deltaPts.startsWith("▲") },
    s.can("events.read") && { label: "Events · 30d", value: String(events.length), delta: "rallies & barazas", good: false },
    { label: "Wards", value: String(scoped.length), delta: `${covered} covered`, good: false },
  ].filter(Boolean).slice(0, 4) as { label: string; value: string; delta: string; good: boolean }[];

  const evAgents = ev ? agents.filter((a) => a.ward === ev.ward || a.role === "Driver") : [];
  const done = ev ? ev.logistics.filter((l) => l.done).length : 0;

  return (
    <div style={{ paddingBottom: 24 }}>
      <div style={{ padding: "18px 22px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div className="mono" style={{ fontSize: 10.5, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--faint-deco)" }}>{greetingDate(now())}</div>
          <h1 className="serif" style={{ fontWeight: 700, fontSize: 25, margin: "4px 0 0", lineHeight: 1.05 }}>Habari, {s.workspace.officeTitle}.</h1>
          <StaleLine />
        </div>
        <MobileAvatar />
      </div>

      <section style={{ margin: "0 16px 14px", background: "var(--green-900)", borderRadius: 22, padding: "20px 22px", color: "var(--cream-2)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "#7FA890" }}>Days to poll</div>
            <div className="serif" style={{ fontWeight: 800, fontSize: 54, lineHeight: 1, marginTop: 6 }}>{daysToPoll(s.workspace.electionDate)}</div>
          </div>
          <div title={`New supporters, last 14 days vs previous 14: ${m.growthPct > 0 ? "+" : ""}${m.growthPct}%`} style={{ textAlign: "right", background: "rgba(91,191,138,.16)", border: "1px solid rgba(91,191,138,.35)", borderRadius: 12, padding: "9px 12px" }}>
            <div style={{ fontSize: 11, color: "var(--hero-muted)" }}>Momentum</div>
            <div style={{ fontWeight: 700, fontSize: 17, marginTop: 2, color: m.tone === "up" ? "var(--green-300)" : m.tone === "down" ? "#E0795F" : "var(--cream-2)" }}>{m.label}</div>
          </div>
        </div>
        <div aria-label="Supporter growth, last 14 days" role="img" style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 42, marginTop: 18 }}>
          {spark.map((h, i) => <div key={i} style={{ flex: 1, background: "linear-gradient(180deg,#5BBF8A,#2E7D55)", borderRadius: 3, height: `${h}%` }} />)}
        </div>
        <div style={{ fontSize: 11, color: "var(--hero-muted)", marginTop: 9 }}>Supporter growth · last 14 days</div>
      </section>

      <div style={{ margin: "0 16px 16px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 11 }}>
        {tiles.map((t) => (
          <div key={t.label} style={{ ...card, padding: "15px 16px" }}>
            <div className="mono" style={{ fontSize: 9, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--faint)" }}>{t.label}</div>
            <div style={{ fontWeight: 700, fontSize: 23, margin: "6px 0 2px", letterSpacing: "-.02em" }}>{t.value}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: t.good ? "var(--green-700)" : "var(--faint)" }}>{t.delta}</div>
          </div>
        ))}
      </div>

      <section style={{ ...card, margin: "0 16px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13 }}>
          <h2 className="serif" style={{ fontWeight: 600, fontSize: 16, margin: 0 }}>Ground Strength</h2>
          <span className="mono" style={{ fontSize: 10, color: "var(--green-700)" }}>{scoped.length} WARD{scoped.length === 1 ? "" : "S"}</span>
        </div>
        {wards.map((w) => (
          <div key={w.id} style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 11 }}>
            <div style={{ width: 86, fontSize: 12.5, fontWeight: 600, flexShrink: 0 }}>{w.name.replace("Township", "Twp")}</div>
            <div style={{ flex: 1, height: 8, background: "var(--neutral-chip)", borderRadius: 5, overflow: "hidden" }}><div style={{ width: `${w.coverage}%`, height: "100%", background: BAND_COLORS[band("coverage", w)], borderRadius: 5 }} /></div>
            <div className="mono" style={{ width: 34, textAlign: "right", fontSize: 11, color: "var(--muted)" }}>{w.coverage}%</div>
          </div>
        ))}
        <Link href={`/w/${s.workspace.slug}/geo`} style={{ display: "block", textAlign: "center", marginTop: 6, fontSize: 12, fontWeight: 600, color: "var(--green-700)", textDecoration: "none" }}>See full map →</Link>
      </section>

      {ev && (
        <section style={{ margin: "0 16px 16px", background: "var(--brick)", borderRadius: 18, padding: "17px 19px", color: "#F7EFE3" }}>
          <div className="mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "#E8B9B0", marginBottom: 8 }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: "#F7EFE3" }} />Your next event</div>
          <div className="serif" style={{ fontWeight: 700, fontSize: 19 }}>{ev.title}</div>
          <div style={{ fontSize: 12.5, color: "#EBC9C2", marginTop: 4 }}>{shortDate(ev.date)} · {ev.time} · {n(ev.expected)} expected</div>
          <div style={{ display: "flex", gap: 9, marginTop: 13 }}>
            <button onClick={() => setBrief(true)} style={{ flex: 1, border: "none", background: "rgba(255,255,255,.12)", color: "#F7EFE3", borderRadius: 10, padding: 9, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-sans)" }}>View brief</button>
            {s.can("events.confirm_attendance") && (
              <button disabled={isConfirmed || !!confirmBlocked} onClick={() => { confirmAttendance(ev.id); setToast(`Confirmed · ${ev.organiser.split(" ")[0]} notified by SMS`); }}
                style={{ flex: 1, border: "none", background: "#F7EFE3", color: "var(--brick)", borderRadius: 10, padding: 9, fontSize: 12.5, fontWeight: 700, cursor: isConfirmed || confirmBlocked ? "default" : "pointer", opacity: isConfirmed || confirmBlocked ? .85 : 1, fontFamily: "var(--font-sans)" }}>
                {isConfirmed ? "✓ Confirmed" : confirmBlocked ?? "Confirm"}
              </button>
            )}
          </div>
        </section>
      )}

      {s.can("fieldops.read") && (
        <section style={{ ...card, margin: "0 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13 }}>
            <h2 className="serif" style={{ fontWeight: 600, fontSize: 16, margin: 0 }}>Today on the Ground</h2>
            <span className="mono" style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "var(--green-700)" }}><span className="pulse" style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--green-300)" }} />LIVE</span>
          </div>
          {logs.map((l) => (
            <div key={l.id} style={{ display: "flex", gap: 11, padding: "9px 0", borderTop: "1px solid var(--divider)" }}>
              <Avatar text={l.initials} bg={l.avBg} fg={l.avFg} size={30} radius={9} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12.5 }}><strong>{l.name.split(" ")[0]}</strong> · {l.type === "Rally" ? "rally count" : l.type.toLowerCase()} — {l.detail}</div>
                <div className="mono" style={{ fontSize: 10, color: "var(--muted-deco)", marginTop: 1 }}>{rel(l.at)} ago · {l.channel === "USSD" ? "USSD" : "WhatsApp"}</div>
              </div>
            </div>
          ))}
        </section>
      )}

      {brief && ev && (
        <BottomSheet eyebrow={`${ev.type} · ${shortDate(ev.date)}`} title={ev.title} onClose={() => setBrief(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 13 }}>
            <div className="card" style={{ borderRadius: 12, overflow: "hidden" }}>
              {[["When", `${shortDate(ev.date)} · ${ev.time}`], ["Where", `${ev.ward} ward`], ["Organiser", `${ev.organiser} · ${s.phone(ev.orgPhone, "Agent")}`], ["RSVP fill", `${n(ev.rsvp)} / ${n(ev.expected)} · ${Math.round((ev.rsvp / ev.expected) * 100)}%`]].map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "11px 14px", borderBottom: "1px solid var(--divider)" }}><span style={{ color: "var(--faint)" }}>{k}</span><span style={{ fontWeight: 600, textAlign: "right" }}>{v}</span></div>
              ))}
            </div>
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Logistics · {done}/{ev.logistics.length} done</div>
              {ev.logistics.map((l) => (
                <div key={l.label} style={{ display: "flex", gap: 9, alignItems: "center", padding: "5px 0", color: l.done ? "var(--faint)" : "var(--ink)" }}>
                  <span style={{ color: l.done ? "var(--green-700)" : "var(--amber)", fontWeight: 700 }}>{l.done ? "✓" : "○"}</span>
                  <span style={{ flex: 1, textDecoration: l.done ? "line-through" : "none" }}>{l.label}</span>
                  <span className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{l.owner}</span>
                </div>
              ))}
            </div>
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Assigned agents · {evAgents.length}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {evAgents.map((a) => <span key={a.id} className="badge b-grey" style={{ fontFamily: "var(--font-sans)", fontSize: 11.5 }}>{a.name} · {a.role}</span>)}
              </div>
            </div>
          </div>
        </BottomSheet>
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
