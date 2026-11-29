"use client";
import { cols as rg } from "@sauti/ui";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AppHeader, Page } from "@/components/shell";
import { Avatar, Drawer, Forbidden, Modal, ModalFoot, Note, Toast } from "@/components/ui";
import { n, rel } from "@/lib/format";
import { Gate, useSession } from "@/lib/session";
import type { Agent, FieldLog } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { useQuery } from "@/features/events/query";
import {
  acknowledgeIncident, closeIncident, escalateIncident, fieldStats, useTimeline, type Incident, type IncidentStatus,
} from "./actions";
import { UssdPhone, WaPhone } from "./Simulators";

const STATUS_CLS: Record<IncidentStatus, string> = { OPEN: "b-red", ESCALATED: "b-amber", ACKNOWLEDGED: "b-blue", CLOSED: "b-grey" };
const USSD_AGENT = "ag_ekitela";
const WA_AGENT = "ag_joseph";

export function FieldOpsView() {
  const s = useSession();
  const q = useQuery();
  const logs = useStore((st) => st.fieldLogs);
  const profile = useStore((st) => st.profile);
  const incidents = useStore((st) => st.incidents);
  const agents = useStore((st) => st.agents);
  const workspaces = useStore((st) => st.workspaces);
  const [filter, setFilter] = useState<"all" | "incidents">("all");
  const [agentId, setAgentId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const sim = q.get("sim") === "wa" ? "wa" : "ussd";
  const stats = fieldStats(logs, incidents);
  const incident = incidents.find((i) => i.id === q.get("incident")) ?? null;
  const ussdAgent = agents.find((a) => a.id === USSD_AGENT);
  const waAgent = agents.find((a) => a.id === WA_AGENT);
  // Training agent holds two assignments so the campaign step stays visible (03 §9.4, skipIfSingle).
  const ussdCtx = useMemo(() => {
    const other = workspaces.find((w) => w.slug === "nasike-kalokol-mca");
    const label = (name: string) => name.replace(/\s+—\s+/, " ");
    return { ward: ussdAgent?.ward ?? "Kalokol", assignments: [{ id: s.workspace.id, label: label(s.workspace.name) }, ...(other && other.id !== s.workspace.id ? [{ id: other.id, label: label(other.name) }] : [])] };
  }, [workspaces, s.workspace.id, s.workspace.name, ussdAgent?.ward]);

  const field = profile.field;
  if (!s.can("fieldops.read")) return <><AppHeader /><Forbidden what="Field Ops" /></>;

  const shown = filter === "incidents" ? logs.filter((l) => l.type === "Incident") : logs;
  const incidentOf = (l: FieldLog) => (l.incidentId ? incidents.find((i) => i.id === l.incidentId) : undefined);
  const selectedAgent = agents.find((a) => a.id === agentId) ?? null;

  const tiles = [
    { label: "Logs today", value: n(stats.logsToday), sub: `+${stats.lastHour} last hour`, color: "var(--ink)" },
    { label: "Active agents", value: String(field.activeAgents), sub: `${field.wardsActive} ward${field.wardsActive === 1 ? "" : "s"}`, color: "var(--ink)" },
    { label: "Avg log time", value: field.avgLogTime, sub: "under 2 min target", color: "var(--green-700)" },
    { label: "Open incidents", value: String(stats.openIncidents), sub: stats.needReview ? `${stats.needReview} need${stats.needReview === 1 ? "s" : ""} review` : "all handled", color: stats.openIncidents ? "var(--brick)" : "var(--ink)" },
  ];

  return (
    <>
      <AppHeader actions={
        <div style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--green-tint)", border: "1px solid var(--green-tint-border)", borderRadius: 20, padding: "6px 13px", fontSize: 11, color: "var(--green-700)", fontWeight: 600 }}>
          <span className="pulse" style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--green-300)" }} />USSD {s.workspace.ussdCode} LIVE
        </div>
      } />
      <Page max={1620}>
        <div style={{ display: "grid", ...rg("380px minmax(0,1fr)", { lg: "1fr" }), gap: 28, alignItems: "start" }}>
          <div>
            <div className="mono" style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--brick)", marginBottom: 5 }}>Field Agent Interface</div>
            <h1 className="serif" style={{ fontWeight: 700, fontSize: 24, margin: "0 0 14px" }}>{sim === "ussd" ? "USSD Logger" : "WhatsApp Field Bot"}</h1>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
              <div className="seg" role="group" aria-label="Simulator channel">
                <button aria-pressed={sim === "ussd"} onClick={() => q.set({ sim: null })}>📟 USSD</button>
                <button aria-pressed={sim === "wa"} onClick={() => q.set({ sim: "wa" })}>💬 WhatsApp bot</button>
              </div>
              <span className="badge b-amber" title="Sandbox sessions write only to this training feed">TRAINING MODE</span>
            </div>
            {sim === "ussd"
              ? <UssdPhone code={s.workspace.ussdCode} agent={ussdAgent} ctx={ussdCtx} onLogged={setToast} />
              : <WaPhone agent={waAgent} ward={waAgent?.ward ?? "Turkwel"} onLogged={setToast} />}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "grid", ...rg("repeat(4,1fr)", { md: "repeat(2,1fr)", sm: "repeat(2,1fr)" }), gap: 14 }}>
              {tiles.map((t) => (
                <div key={t.label} className="card" style={{ borderRadius: 12, padding: "15px 17px" }}>
                  <div className="eyebrow">{t.label}</div>
                  <div style={{ fontWeight: 700, fontSize: 24, margin: "6px 0 3px", letterSpacing: "-.02em", color: t.color }}>{t.value}</div>
                  <div style={{ fontSize: 11, color: "var(--faint)" }}>{t.sub}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "grid", ...rg("1.3fr 1fr", { lg: "1fr" }), gap: 20, alignItems: "start" }}>
              <section className="card" style={{ overflow: "hidden" }} aria-label="Incoming field logs">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 20px 12px", borderBottom: "1px solid var(--divider-head)" }}>
                  <h2 className="card-title" style={{ margin: 0 }}>Incoming Field Logs</h2>
                  <span className="mono" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, color: "var(--green-700)" }}><span className="pulse" style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--green-300)" }} />LIVE</span>
                </div>
                <div role="group" aria-label="Log filter" style={{ display: "flex", gap: 6, padding: "10px 20px", borderBottom: "1px solid var(--divider)" }}>
                  <button className="chip chip-sm" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All · {logs.length}</button>
                  <button className="chip chip-sm" aria-pressed={filter === "incidents"} onClick={() => setFilter("incidents")}>Incidents ({stats.openIncidents} open)</button>
                </div>
                {shown.length === 0 && <div style={{ padding: 20, fontSize: 13, color: "var(--faint)" }}>No incidents reported.</div>}
                {shown.map((l) => {
                  const inc = incidentOf(l);
                  const agent = agents.find((a) => a.name === l.name);
                  const onClick = () => (inc ? q.set({ incident: inc.id }) : agent && setAgentId(agent.id));
                  return (
                    <button key={l.id} onClick={onClick} className="row"
                      style={{ display: "flex", gap: 12, padding: "13px 20px", width: "100%", textAlign: "left", borderTop: "none", borderLeft: "none", borderRight: "none", borderBottom: "1px solid var(--divider)", background: inc && inc.status !== "CLOSED" ? "var(--red-wash)" : "transparent", boxShadow: inc && inc.status !== "CLOSED" ? "inset 3px 0 0 var(--brick)" : "none", fontFamily: "var(--font-sans)", color: "var(--ink)" }}>
                      <Avatar text={l.initials} bg={l.avBg} fg={l.avFg} size={30} radius={7} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13 }}><strong>{l.name}</strong> · {l.type}{inc && <span className={`badge ${STATUS_CLS[inc.status]}`} style={{ marginLeft: 7, fontSize: 9 }}>{inc.status}</span>}</span>
                        <span style={{ display: "block", fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>{l.detail}</span>
                      </span>
                      <span style={{ textAlign: "right", flexShrink: 0 }}>
                        <span className="mono" style={{ display: "block", fontSize: 10, color: "var(--faint)" }}>{rel(l.at)}</span>
                        <span className={`badge ${l.channel === "USSD" ? "b-green" : "b-blue"}`} style={{ fontSize: 9, padding: "1px 5px", marginTop: 3 }}>{l.channel === "USSD" ? "USSD" : "WA"}</span>
                      </span>
                    </button>
                  );
                })}
              </section>

              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <section className="card" style={{ overflow: "hidden" }} aria-label="Agent roster">
                  <div className="card-title" style={{ padding: "15px 20px 12px", borderBottom: "1px solid var(--divider-head)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    Agent Roster <span className="mono" style={{ fontSize: 10, color: "var(--faint)", fontWeight: 400 }}>{field.activeAgents} ACTIVE</span>
                  </div>
                  {agents.map((a) => (
                    <button key={a.id} onClick={() => setAgentId(a.id)} className="row"
                      style={{ display: "flex", alignItems: "center", gap: 11, padding: "11px 20px", width: "100%", textAlign: "left", borderTop: "none", borderLeft: "none", borderRight: "none", borderBottom: "1px solid var(--divider)", background: "transparent", fontFamily: "var(--font-sans)", color: "var(--ink)" }}>
                      <span aria-label={a.status} style={{ width: 8, height: 8, borderRadius: "50%", background: a.dot, flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</span>
                        <span className="mono" style={{ display: "block", fontSize: 10, color: "var(--faint)" }}>{a.ward} · {a.role.toUpperCase()}</span>
                      </span>
                      <span style={{ textAlign: "right" }}>
                        <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>{a.logs}</span>
                        <span className="mono" style={{ display: "block", fontSize: 9, color: "var(--faint)" }}>LOGS</span>
                      </span>
                    </button>
                  ))}
                </section>

                <section style={{ background: "var(--green-900)", borderRadius: 14, padding: "18px 20px", color: "var(--cream-2)" }}>
                  <div className="mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--hero-eyebrow)", marginBottom: 9 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--green-300)" }} />Alternative · Smartphone</div>
                  <div className="serif" style={{ fontWeight: 700, fontSize: 18 }}>WhatsApp Bot</div>
                  <div style={{ fontSize: 12.5, color: "#C7D2C9", marginTop: 5, lineHeight: 1.45 }}>Agents with smartphones log the same reports, plus a GPS location share that sets their ward automatically.</div>
                  <div className="mono" style={{ display: "flex", gap: 10, marginTop: 13, fontSize: 11 }}>
                    <span style={{ background: "rgba(255,255,255,.08)", borderRadius: 6, padding: "6px 10px" }}>{stats.viaUssd} via USSD</span>
                    <span style={{ background: "rgba(255,255,255,.08)", borderRadius: 6, padding: "6px 10px" }}>{stats.viaWa} via WhatsApp</span>
                  </div>
                  <button className="btn" onClick={() => q.set({ sim: "wa" })} style={{ marginTop: 13, background: "rgba(255,255,255,.08)", border: "1px solid rgba(242,235,220,.3)", color: "var(--cream-2)", fontSize: 12 }}>Try the bot →</button>
                </section>
              </div>
            </div>
          </div>
        </div>
      </Page>

      {incident && <IncidentModal inc={incident} onClose={() => q.set({ incident: null })} onToast={setToast} />}
      {selectedAgent && <AgentDrawer agent={selectedAgent} logs={logs} onClose={() => setAgentId(null)} onToast={setToast} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function IncidentModal({ inc, onClose, onToast }: { inc: Incident; onClose: () => void; onToast: (m: string) => void }) {
  const s = useSession();
  const routes = useStore((st) => st.escalationRoutes);
  const agents = useStore((st) => st.agents);
  const timeline = useTimeline(inc.id);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(false);
  const [resolution, setResolution] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const canEscalate = s.can("fieldops.escalate");
  const agent = agents.find((a) => a.name === inc.agent);
  const shownPhone = agent ? s.phone(agent.phone, "Agent") : null;
  const masked = !!shownPhone && shownPhone.includes("•");
  const notified = routes.filter((r) => inc.routes.includes(r.id));
  const sev = inc.severity === "HIGH" ? "b-red" : "b-amber";
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <Modal label={`Incident: ${inc.title}`} onClose={onClose} width={520}>
      <div style={{ padding: "22px 26px 16px", borderBottom: "1px solid var(--border)", position: "relative" }}>
        <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 20, top: 18, border: "none", background: "var(--cream)", width: 32, height: 32, borderRadius: 8, cursor: "pointer", color: "var(--muted)", fontSize: 16 }}>×</button>
        <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 8 }}>
          <span className={`badge ${sev}`}>{inc.severity} SEVERITY</span>
          <span className={`badge ${STATUS_CLS[inc.status]}`}>{inc.status}</span>
          <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{inc.channel === "USSD" ? "USSD" : "WHATSAPP"} · {rel(inc.at)} ago</span>
        </div>
        <div className="serif" style={{ fontWeight: 700, fontSize: 20, paddingRight: 36 }}>{inc.title}</div>
        <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 6 }}>Reported by {inc.agent} · {inc.ward}</div>
      </div>
      <div style={{ padding: "18px 26px 0" }}>
        {inc.detail
          ? <div style={{ background: "var(--red-wash)", border: "1px solid var(--red-tint-border)", borderRadius: 11, padding: "13px 15px", fontSize: 12.5, color: "#8A2D22", lineHeight: 1.5, marginBottom: 18 }}>&ldquo;{inc.detail}&rdquo;</div>
          : <div style={{ background: "var(--cream)", borderRadius: 11, padding: "13px 15px", fontSize: 12.5, color: "var(--muted)", marginBottom: 18 }}>
              No detail (USSD). Call the agent.{" "}
              {agent && !masked && <a href={`tel:${agent.phone}`} className="mono" style={{ color: "var(--green-700)", fontWeight: 600 }}>{shownPhone}</a>}
              {masked && <span className="mono">{shownPhone}</span>}
            </div>}

        {inc.status === "OPEN" && canEscalate && (
          <>
            <div className="eyebrow-lg" style={{ marginBottom: 10 }}>Escalate to</div>
            <div role="group" aria-label="Escalation routes" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {routes.map((r) => {
                const on = picked.includes(r.id);
                return (
                  <button key={r.id} role="checkbox" aria-checked={on} onClick={() => toggle(r.id)}
                    style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 13px", border: `1px solid ${on ? "var(--green-900)" : "var(--border)"}`, borderRadius: 11, cursor: "pointer", background: on ? "var(--green-wash)" : "var(--card)", textAlign: "left", fontFamily: "var(--font-sans)" }}>
                    <span style={{ width: 32, height: 32, borderRadius: 8, background: r.bg, color: r.fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>{r.icon}</span>
                    <span style={{ flex: 1 }}><span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{r.name}</span><span className="mono" style={{ display: "block", fontSize: 10.5, color: "var(--faint)" }}>{r.desc}</span></span>
                    <span className="checkbox" aria-hidden style={on ? { background: "var(--green-700)", borderColor: "var(--green-700)" } : undefined}>{on ? "✓" : ""}</span>
                  </button>
                );
              })}
            </div>
            <label style={{ display: "block", marginTop: 14 }}>
              <span className="label">Note (optional)</span>
              <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Context for the people you notify" style={{ resize: "vertical" }} />
            </label>
          </>
        )}
        {inc.status === "OPEN" && !canEscalate && <Note tone="info">View only. Your role can&apos;t escalate incidents.</Note>}

        {notified.length > 0 && (
          <>
            <div className="eyebrow-lg" style={{ marginBottom: 10 }}>Routes notified</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {notified.map((r) => <span key={r.id} className="badge b-green" style={{ fontSize: 10.5 }}>✓ {r.icon} {r.name}</span>)}
            </div>
          </>
        )}

        {closing && (
          <label style={{ display: "block", marginTop: 14 }}>
            <span className="label">Resolution note (required)</span>
            <textarea className="input" rows={2} autoFocus value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="e.g. Water bowser delivered at 11:00" style={{ resize: "vertical" }} />
          </label>
        )}

        <div className="eyebrow-lg" style={{ margin: "18px 0 8px" }}>Timeline</div>
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {timeline.map((t, i) => (
            <li key={i} style={{ display: "flex", gap: 10, padding: "7px 0", borderBottom: "1px solid var(--divider)" }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: t.dot, marginTop: 5, flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 12.5 }}>{t.text}</span>
              <span className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{rel(t.at)}</span>
            </li>
          ))}
        </ol>
        {err && <Note tone="red" style={{ marginTop: 12 }}>{err}</Note>}
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>{inc.status === "OPEN" && canEscalate ? "Cancel" : "Close"}</button>
        {inc.status === "OPEN" && canEscalate && (
          <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} disabled={picked.length === 0}
            onClick={() => { const r = escalateIncident(inc.id, picked, note, s.user.name); if (r.ok) { onToast(`Escalated to ${picked.length} route${picked.length > 1 ? "s" : ""}`); setErr(null); } else setErr(r.reason); }}>
            {picked.length ? "Escalate & notify" : "Select a route"}
          </button>
        )}
        {(inc.status === "ESCALATED" || inc.status === "ACKNOWLEDGED") && canEscalate && !closing && (
          <>
            {inc.status === "ESCALATED" && <button className="btn btn-secondary btn-lg" style={{ flex: 1 }} onClick={() => { acknowledgeIncident(inc.id, s.user.name); onToast("Incident acknowledged"); }}>Acknowledge</button>}
            <button className="btn btn-confirm btn-lg" style={{ flex: 1.2 }} onClick={() => setClosing(true)}>Close incident</button>
          </>
        )}
        {closing && (
          <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!resolution.trim()}
            onClick={() => { const r = closeIncident(inc.id, resolution, s.user.name); if (r.ok) { setClosing(false); onToast("Incident closed"); } else setErr(r.reason); }}>
            {resolution.trim() ? "Close incident" : "Add a resolution note"}
          </button>
        )}
      </ModalFoot>
    </Modal>
  );
}

function AgentDrawer({ agent, logs, onClose, onToast }: { agent: Agent; logs: FieldLog[]; onClose: () => void; onToast: (m: string) => void }) {
  const s = useSession();
  const activity = logs.filter((l) => l.name === agent.name);
  const dot = (t: FieldLog["type"]) => (t === "Incident" ? "#A23A2E" : t === "Other" ? "#857C6B" : "#0E5A3B");
  return (
    <Drawer label={`Agent: ${agent.name}`} onClose={onClose} width={400}>
      <div style={{ background: "var(--green-900)", padding: "24px 24px 20px", color: "var(--cream-2)", position: "relative" }}>
        <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 16, top: 16, border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}>×</button>
        <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
          <Avatar text={agent.initials} bg="var(--brick)" fg="var(--cream-2)" size={50} radius={13} />
          <div>
            <div className="serif" style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.1 }}>{agent.name}</div>
            <div className="mono" style={{ fontSize: 11, color: "var(--hero-muted)", marginTop: 4 }}>{agent.role.toUpperCase()} · {agent.ward}</div>
            <div className="mono" style={{ fontSize: 11, color: "var(--hero-muted)", marginTop: 2 }}>{s.phone(agent.phone, "Agent")}</div>
          </div>
        </div>
        <div className="mono" style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 15, fontSize: 11, color: "var(--hero-muted)" }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: agent.dot }} />{agent.status} · last seen {agent.lastSeen}</div>
      </div>
      <div style={{ padding: "20px 24px" }}>
        <div style={{ display: "flex", gap: 11, marginBottom: 20 }}>
          {[["LOGS · 30D", agent.logs], ["REACHED", agent.reached], ["EVENTS", agent.events]].map(([l, v]) => (
            <div key={l as string} className="card" style={{ flex: 1, borderRadius: 11, padding: "13px 14px" }}>
              <div className="mono" style={{ fontSize: 9, letterSpacing: ".06em", color: "var(--faint)" }}>{l}</div>
              <div style={{ fontWeight: 700, fontSize: 21, marginTop: 4 }}>{n(v as number)}</div>
            </div>
          ))}
        </div>
        <div className="eyebrow-lg" style={{ marginBottom: 12 }}>Recent activity</div>
        {activity.length === 0 && <div style={{ fontSize: 12.5, color: "var(--faint)", padding: "6px 0" }}>No logs in the live feed yet.</div>}
        {activity.map((a) => (
          <div key={a.id} style={{ display: "flex", gap: 11, padding: "10px 0", borderBottom: "1px solid var(--divider)" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: dot(a.type), marginTop: 5, flexShrink: 0 }} />
            <div style={{ flex: 1 }}><div style={{ fontSize: 12.5 }}>{a.type} · {a.detail}</div><div className="mono" style={{ fontSize: 10, color: "var(--faint)", marginTop: 1 }}>{rel(a.at)} ago · {a.channel === "USSD" ? "USSD" : "WhatsApp"}</div></div>
          </div>
        ))}
        <div style={{ display: "flex", gap: 9, marginTop: 18 }}>
          <Gate cap="agents.write">
            <button className="btn btn-confirm" style={{ flex: 1, justifyContent: "center", padding: 11, borderRadius: 9 }} onClick={() => onToast(`Transactional SMS sent to ${agent.name.split(" ")[0]}`)}>Message agent →</button>
          </Gate>
          <Link href={`/w/${s.workspace.slug}/agents?agent=${agent.id}`} className="btn btn-ghost" style={{ padding: "11px 16px", borderRadius: 9 }}>Open in Agents</Link>
        </div>
      </div>
    </Drawer>
  );
}
