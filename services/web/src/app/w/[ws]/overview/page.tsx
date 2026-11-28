"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppHeader, Page, SmsUnitsPill } from "@/components/shell";
import { Avatar, Modal, ModalFoot, ModalHead, Toast } from "@/components/ui";
import { BAND_COLORS, LAYERS, band, type Layer } from "@/lib/geo";
import { compact, daysToPoll, kes, n, rel } from "@/lib/format";
import { Gate, useSession } from "@/lib/session";
import { DONOR_SUMMARY, SUPPORTER_STATS, WARDS } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";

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
  const layer: Layer = HERO_LAYERS.some(([k]) => k === q) ? (q as Layer) : "coverage";
  const setLayer = (l: Layer) => router.replace(l === "coverage" ? path : `${path}?layer=${l}`, { scroll: false });
  const [brief, setBrief] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const logs = useStore((st) => st.fieldLogs).slice(0, 4);
  const last = useStore((st) => st.broadcasts)[0];
  const events = useStore((st) => st.events);
  const agents = useStore((st) => st.agents);
  const next = events[0];
  const strongPct = Math.round((WARDS.filter((w) => band("coverage", w) === 0).length / WARDS.length) * 100);
  const weakest = [...WARDS].sort((a, b) => a.coverage - b.coverage).slice(0, 4);

  // Each KPI tile needs its own capability; fallbacks keep the strip at 4 (03 §9.1).
  const tiles = [
    s.can("supporters.read") && { label: "Supporters", value: n(SUPPORTER_STATS.total), delta: `▲ ${SUPPORTER_STATS.weekDelta} / wk`, good: true },
    s.can("messages.read") && { label: "SMS Delivery", value: "94.1%", delta: "▲ 1.2 pts", good: true },
    s.can("fieldops.read") && { label: "Agents", value: String(45), delta: "22 wards", good: false },
    s.can("donors.ledger.read") && { label: "Raised", value: compact(DONOR_SUMMARY.raisedKes), delta: "KES · M-Pesa", good: false },
    s.can("events.read") && { label: "Events · 30d", value: String(events.length), delta: "rallies & barazas", good: false },
    { label: "Wards covered", value: `22 / ${WARDS.length}`, delta: "8 gaps", good: false },
    { label: "Days to poll", value: String(daysToPoll(s.workspace.electionDate)), delta: "10 Aug 2027", good: false },
  ].filter(Boolean).slice(0, 4) as { label: string; value: string; delta: string; good: boolean }[];

  return (
    <>
      <AppHeader
        search={{ placeholder: "Search supporters, wards, agents…", value: "", onChange: () => {} }}
        actions={<><SmsUnitsPill /><Gate cap="messages.send"><Link href={`${base}/messages`} className="btn btn-primary">＋ Compose</Link></Gate></>}
      />
      <Page>
        <div style={{ display: "grid", gridTemplateColumns: "1.55fr 1fr", gap: 22, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* hero cartogram */}
            <section style={{ background: "var(--green-900)", borderRadius: 16, padding: "22px 24px", color: "var(--cream-2)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                <div>
                  <div className="mono" style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--hero-eyebrow)" }}>Geo-Intelligence</div>
                  <h2 className="serif" style={{ fontWeight: 700, fontSize: 23, margin: "5px 0 0" }}>Turkana Coverage Map</h2>
                </div>
                <div role="group" aria-label="Map layer" style={{ display: "flex", gap: 6 }}>
                  {HERO_LAYERS.map(([k, l]) => (
                    <button key={k} aria-pressed={layer === k} onClick={() => setLayer(k)} className="mono" style={{ padding: "6px 11px", borderRadius: 6, fontSize: 10, border: "none", cursor: "pointer", background: layer === k ? "var(--cream-2)" : "rgba(255,255,255,.08)", color: layer === k ? "var(--green-900)" : "var(--hero-muted)", fontWeight: layer === k ? 600 : 400 }}>{l}</button>
                  ))}
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 3 }}>
                {WARDS.map((w) => (
                  <Link key={w.id} href={`${base}/geo?unit=${w.id}`} title={`${w.name} · ${LAYERS[layer].display(w)}`} aria-label={`${w.name} ${LAYERS[layer].display(w)}`}
                    style={{ aspectRatio: "1", borderRadius: 2, background: BAND_COLORS[band(layer, w)], transition: "transform .12s" }} />
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 18, fontSize: 11.5, color: "var(--hero-muted)" }}>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                  {LAYERS[layer].legend.map((l, i) => (
                    <span key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: BAND_COLORS[i] }} />{l}</span>
                  ))}
                </div>
                <span className="mono" style={{ color: "var(--cream-2)" }}>{WARDS.length} wards · {strongPct}% strong</span>
              </div>
            </section>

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
                <h3 className="card-title" style={{ margin: 0 }}>Weakest Wards</h3>
                <span className="mono" style={{ fontSize: 10, color: "var(--faint)", letterSpacing: ".06em" }}>NEEDS ATTENTION</span>
              </div>
              <div className="thead" style={{ display: "grid", gridTemplateColumns: "1.5fr .8fr .8fr .8fr .5fr", padding: "0 20px 9px", borderBottom: "1px solid var(--divider-head)" }}><div>Ward</div><div>Reach</div><div>Agents</div><div>SMS</div><div /></div>
              {weakest.map((w) => (
                <Link key={w.id} href={`${base}/geo?unit=${w.id}`} className="row" style={{ display: "grid", gridTemplateColumns: "1.5fr .8fr .8fr .8fr .5fr", padding: "13px 20px", borderBottom: "1px solid var(--divider)", fontSize: 13, alignItems: "center", color: "var(--ink)", textDecoration: "none" }}>
                  <div style={{ fontWeight: 600 }}>{w.name}</div>
                  <div style={{ color: w.coverage < 38 ? "var(--brick)" : "var(--amber-text)", fontWeight: 600 }}>{w.coverage}%</div>
                  <div>{w.volunteers}</div><div>{w.sms}%</div>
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
                <Link href={`${base}/field-ops`} style={{ display: "block", textAlign: "center", padding: 12, fontSize: 12, fontWeight: 600, color: "var(--green-700)", textDecoration: "none" }}>View all 3,200 logs →</Link>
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
                <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "#F2D3CC", marginBottom: 9 }}>Next Rally · Thu Jul 02</div>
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
