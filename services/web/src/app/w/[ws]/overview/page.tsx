"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppHeader, Page, SmsUnitsPill } from "@/components/shell";
import { Avatar, Modal, ModalFoot, ModalHead, Toast } from "@/components/ui";
import { BAND_COLORS, LAYERS, type Layer } from "@/lib/geo";
import { daysToPoll, kes, n, now, rel } from "@/lib/format";
import { nextEvent, shortDate } from "@/features/mobile/logic";
import { Gate, useSession } from "@/lib/session";
import { WARDS } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { seedWorkspace } from "@/mocks/workspace-seed";
import { summary } from "@/features/donors/ledger";
import { NO_DATA, electionLabel, hero, kpiTiles, onboarding, weakest as weakestUnits } from "@/features/overview/model";

const HERO_LAYERS: [Layer, string][] = [["coverage", "Coverage"], ["sms", "SMS rate"], ["volunteers", "Density"]];

export default function OverviewPage() {
  return <Suspense><Overview /></Suspense>;
}

function Overview() {
  const s = useSession();
  const base = `/w/${s.workspace.slug}`;
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const q = sp.get("layer");
  const profile = useStore((st) => st.profile);
  const layerOk = (k: string | null) => HERO_LAYERS.some(([x]) => x === k) && (s.workspace.scopeLevel !== "WARD" || k === "coverage");
  const layer: Layer = layerOk(q) ? (q as Layer) : "coverage";
  const setLayer = (l: Layer) => router.replace(l === "coverage" ? path : `${path}?layer=${l}`, { scroll: false });
  const [brief, setBrief] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const allLogs = useStore((st) => st.fieldLogs);
  const logs = allLogs.slice(0, 4);
  const broadcasts = useStore((st) => st.broadcasts);
  const last = broadcasts[0];
  const events = useStore((st) => st.events);
  const agents = useStore((st) => st.agents);
  const contacts = useStore((st) => st.contacts);
  const members = useStore((st) => st.members);
  const invites = useStore((st) => st.invites);
  const donations = useStore((st) => st.donations);
  const next = nextEvent(events, now().toISOString().slice(0, 10));
  const h = hero(s.workspace, profile, layer);
  const weak = weakestUnits(s.workspace, profile);
  const seedAgents = seedWorkspace(s.workspace).agents.length;
  const setup = onboarding(base, { contacts: contacts.length, teamInvited: members.length > 1 || invites.length > 0, agents: agents.length, broadcasts: broadcasts.length });

  // Each KPI tile needs its own capability; fallbacks keep the strip at 4 (03 §9.1).
  const tiles = kpiTiles({
    can: (c) => s.can(c), p: profile, raisedKes: summary(donations).raisedKes, agentsAdded: Math.max(0, agents.length - seedAgents),
    events: events.length, wardTotal: s.workspace.scopeLevel === "WARD" ? 1 : WARDS.length,
    daysToPoll: daysToPoll(s.workspace.electionDate), electionLabel: electionLabel(s.workspace.electionDate),
  });

  return (
    <>
      <AppHeader
        search={{ placeholder: "Search supporters, wards, agents…", value: "", onChange: () => {} }}
        actions={<><SmsUnitsPill /><Gate cap="messages.send"><Link href={`${base}/messages`} className="btn btn-primary">＋ Compose</Link></Gate></>}
      />
      <Page>
        <div style={{ display: "grid", gridTemplateColumns: "1.55fr 1fr", gap: 22, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {profile.empty ? <Onboarding steps={setup.steps} done={setup.done} /> : (
            /* hero cartogram */
            <section style={{ background: "var(--green-900)", borderRadius: 16, padding: "22px 24px", color: "var(--cream-2)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                <div>
                  <div className="mono" style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--hero-eyebrow)" }}>Geo-Intelligence</div>
                  <h2 className="serif" style={{ fontWeight: 700, fontSize: 23, margin: "5px 0 0" }}>{h.title}</h2>
                </div>
                <div role="group" aria-label="Map layer" style={{ display: "flex", gap: 6 }}>
                  {HERO_LAYERS.filter(([k]) => h.layers.includes(k)).map(([k, l]) => (
                    <button key={k} aria-pressed={layer === k} onClick={() => setLayer(k)} className="mono" style={{ padding: "6px 11px", borderRadius: 6, fontSize: 10, border: "none", cursor: "pointer", background: layer === k ? "var(--cream-2)" : "rgba(255,255,255,.08)", color: layer === k ? "var(--green-900)" : "var(--hero-muted)", fontWeight: layer === k ? 600 : 400 }}>{l}</button>
                  ))}
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${h.unitWord === "stations" ? Math.min(h.cells.length, 8) : 10}, 1fr)`, gap: 3 }}>
                {h.cells.map((c) => (
                  <Link key={c.id} href={`${base}/geo?unit=${c.unitParam}`} title={`${c.name} · ${c.label}`} aria-label={`${c.name} ${c.label}`}
                    style={{ aspectRatio: "1", borderRadius: 2, background: c.color, transition: "transform .12s" }} />
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 18, fontSize: 11.5, color: "var(--hero-muted)" }}>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                  {LAYERS[layer].legend.map((l, i) => (
                    <span key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: BAND_COLORS[i] }} />{l}</span>
                  ))}
                  {h.cells.some((c) => c.color === NO_DATA) && <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: NO_DATA }} />No data</span>}
                </div>
                <span className="mono" style={{ color: "var(--cream-2)" }}>{h.cells.length} {h.unitWord} · {h.strongPct}% strong</span>
              </div>
            </section>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14 }}>
              {tiles.map((k) => (
                <div key={k.label} className="card" style={{ borderRadius: 12, padding: "16px 17px" }}>
                  <div className="eyebrow">{k.label}</div>
                  <div className="metric" style={{ margin: "7px 0 3px" }}>{k.value}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: k.good ? "var(--green-700)" : "var(--faint)" }}>{k.delta}</div>
                </div>
              ))}
            </div>

            <section className="card" style={{ overflow: "hidden" }}>
              <div style={{ padding: "16px 20px 13px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 className="card-title" style={{ margin: 0 }}>{weak.heading}</h3>
                <span className="mono" style={{ fontSize: 10, color: "var(--faint)", letterSpacing: ".06em" }}>NEEDS ATTENTION</span>
              </div>
              <div className="thead" style={{ display: "grid", gridTemplateColumns: "1.5fr .8fr .8fr .8fr .5fr", padding: "0 20px 9px", borderBottom: "1px solid var(--divider-head)" }}>{weak.cols.map((c) => <div key={c}>{c}</div>)}<div /></div>
              {weak.rows.length === 0 && <div style={{ padding: "16px 20px", fontSize: 13, color: "var(--faint)" }}>No coverage data yet. Ward reach appears once agents start logging canvassing.</div>}
              {weak.rows.map((w) => (
                <Link key={w.id} href={`${base}/geo?unit=${w.unitParam}`} className="row" style={{ display: "grid", gridTemplateColumns: "1.5fr .8fr .8fr .8fr .5fr", padding: "13px 20px", borderBottom: "1px solid var(--divider)", fontSize: 13, alignItems: "center", color: "var(--ink)", textDecoration: "none" }}>
                  <div style={{ fontWeight: 600 }}>{w.name}</div>
                  <div style={{ color: w.reach < 38 ? "var(--brick)" : w.reach < 70 ? "var(--amber-text)" : "var(--green-700)", fontWeight: 600 }}>{w.reach}%</div>
                  <div>{w.c2}</div><div>{w.c3}</div>
                  <div className="mono" style={{ textAlign: "right", color: "var(--fainter-deco)" }}>→</div>
                </Link>
              ))}
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <Gate cap="fieldops.read">
              <section className="card" style={{ overflow: "hidden" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px 13px", borderBottom: "1px solid var(--divider-head)" }}>
                  <h3 className="card-title" style={{ margin: 0 }}>Live Field Feed</h3>
                  <span className="mono" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "var(--green-700)" }}><span className="pulse" style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--green-300)" }} />USSD</span>
                </div>
                {logs.map((f) => (
                  <div key={f.id} className="row" style={{ display: "flex", gap: 11, padding: "13px 20px", borderBottom: "1px solid var(--divider)" }}>
                    <Avatar text={f.initials} bg={f.avBg} fg={f.avFg} size={30} radius={7} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5 }}><strong>{f.name}</strong> · {f.type === "Rally" ? "rally count" : f.type.toLowerCase()}</div>
                      <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 2 }}>{f.detail}</div>
                    </div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{rel(f.at)}</div>
                  </div>
                ))}
                <Link href={`${base}/field-ops`} style={{ display: "block", textAlign: "center", padding: 12, fontSize: 12, fontWeight: 600, color: "var(--green-700)", textDecoration: "none" }}>{profile.field.logsTodayBase || allLogs.length ? "View all field logs →" : "No field logs yet · open Field Ops →"}</Link>
              </section>
            </Gate>

            <Gate cap="messages.read">
              {last && (
                <Link href={`${base}/messages/${last.id}`} className="card" style={{ padding: "16px 20px", textDecoration: "none", color: "var(--ink)", display: "block" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 13 }}><h3 className="card-title" style={{ margin: 0 }}>Last Broadcast</h3><span className="mono" style={{ fontSize: 9.5, color: "var(--faint)" }}>{rel(last.at).toUpperCase()} AGO</span></div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 9, textAlign: "center" }}>
                    <Cell v={n(last.sent)} l="Sent" />
                    <Cell v={last.rate} l="Delivered" green />
                    <Cell v={kes(last.costCents).replace("KES ", "")} l="KES" />
                  </div>
                </Link>
              )}
            </Gate>

            {next && (
              <section style={{ background: "var(--brick)", borderRadius: 14, padding: "18px 20px", color: "#F7EFE3" }}>
                <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "#F2D3CC", marginBottom: 9 }}>Next {next.type} · {shortDate(next.date)}</div>
                <div className="serif" style={{ fontWeight: 700, fontSize: 20 }}>{next.title}</div>
                <div style={{ fontSize: 12, color: "#F2D3CC", marginTop: 5 }}>{next.ward} · {n(next.expected)} expected · {next.organiser}</div>
                <Gate cap="events.write">
                  <button className="btn" onClick={() => setBrief(true)} style={{ marginTop: 14, border: "1px solid rgba(247,239,227,.4)", background: "rgba(255,255,255,.08)", color: "#F7EFE3", fontSize: 12.5, padding: "9px 15px", borderRadius: 8 }}>Brief field agents →</button>
                </Gate>
              </section>
            )}
          </div>
        </div>
      </Page>
      {brief && next && (
        <Modal label="Brief field agents" onClose={() => setBrief(false)} width={460}>
          <ModalHead eyebrow="Event brief" title={next.title} onClose={() => setBrief(false)} />
          <div style={{ padding: "16px 24px 0", fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
            Send the event brief (time, venue, logistics, organiser contact) to the <strong>{agents.filter((a) => a.ward === next.ward || a.role === "Driver").length} assigned agents</strong> by SMS. Agent notices carry no campaign content and no opt-out line.
          </div>
          <ModalFoot>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => setBrief(false)}>Cancel</button>
            <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} onClick={() => { setBrief(false); setToast("Brief sent to field agents"); }}>Send brief</button>
          </ModalFoot>
        </Modal>
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Cell({ v, l, green }: { v: string; l: string; green?: boolean }) {
  return (
    <div style={{ background: green ? "var(--green-tint)" : "var(--cream)", borderRadius: 9, padding: "12px 6px" }}>
      <div style={{ fontWeight: 700, fontSize: 19, color: green ? "var(--green-700)" : "var(--ink)" }}>{v}</div>
      <div className="mono" style={{ fontSize: 9, color: green ? "var(--sms-pill-text)" : "var(--faint)", textTransform: "uppercase", letterSpacing: ".06em", marginTop: 2 }}>{l}</div>
    </div>
  );
}

function Onboarding({ steps, done }: { steps: ReturnType<typeof onboarding>["steps"]; done: number }) {
  return (
    <section aria-label="Set up this campaign" style={{ background: "var(--green-900)", borderRadius: 16, padding: "22px 24px", color: "var(--cream-2)" }}>
      <div className="mono" style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--hero-eyebrow)" }}>Getting started · {done} of {steps.length} done</div>
      <h2 className="serif" style={{ fontWeight: 700, fontSize: 23, margin: "5px 0 14px" }}>Set up this campaign</h2>
      <div style={{ height: 6, background: "rgba(255,255,255,.1)", borderRadius: 4, overflow: "hidden", marginBottom: 16 }}>
        <div style={{ width: `${(done / steps.length) * 100}%`, height: "100%", background: "var(--green-300)" }} />
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {steps.map((st, i) => (
          <li key={st.key} style={{ display: "flex", alignItems: "center", gap: 13, background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.08)", borderRadius: 11, padding: "12px 14px" }}>
            <span aria-hidden className="mono" style={{ width: 26, height: 26, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11.5, fontWeight: 600, flexShrink: 0, background: st.done ? "var(--green-300)" : "rgba(255,255,255,.1)", color: st.done ? "var(--green-900)" : "var(--cream-2)" }}>{st.done ? "✓" : i + 1}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600, fontSize: 14, textDecoration: st.done ? "line-through" : "none", opacity: st.done ? 0.7 : 1 }}>{st.label}</span>
              <span style={{ display: "block", fontSize: 12, color: "var(--hero-muted)", marginTop: 2 }}>{st.detail}</span>
            </span>
            {!st.done && <Link href={st.href} className="btn" style={{ background: "var(--cream-2)", color: "var(--green-900)", fontSize: 12.5, padding: "8px 13px" }}>{st.cta} →</Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
