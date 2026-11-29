"use client";
import { cols as rg, minw } from "@sauti/ui";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AppHeader, Page } from "@/components/shell";
import { Avatar, Drawer, Modal, ModalFoot, ModalHead, Note, PhoneInput, StatTile, Toast } from "@/components/ui";
import { rel } from "@/lib/format";
import { useSession } from "@/lib/session";
import { WARDS, type Agent, type AgentRole } from "@/mocks/fixtures";
import { seedWorkspace } from "@/mocks/workspace-seed";
import { useStore } from "@/mocks/store";
import { useUrlState } from "@/features/geo/useParams";
import { reassignAgent, registerAgent } from "./actions";
import { QUICK_WARDS, ROLES, ROLE_PLURAL, ROLE_TONE, agentStats, filterAgents, gapRows, inScope, leaderboard, registerBlocker, roleCounts } from "./logic";

export function AgentsScreen() {
  const s = useSession();
  const url = useUrlState();
  const agents = useStore((st) => st.agents);
  // `?ward=` (from the candidate briefing's "Assign agents") opens Register prefilled with that ward
  const wardParam = url.get("ward");
  const [register, setRegister] = useState<{ ward: string } | null>(() =>
    wardParam && s.can("agents.write") && WARDS.some((w) => w.name === wardParam) ? { ward: wardParam } : null);
  const [toast, setToast] = useState<string | null>(null);

  const roleParam = url.get("role") as AgentRole | null;
  const role: AgentRole | "all" = roleParam && ROLES.includes(roleParam) ? roleParam : "all";
  const q = url.get("q") ?? "";
  const counts = roleCounts(agents);
  const visible = filterAgents(agents, role, q);
  const selected = agents.find((a) => a.id === url.get("agent")) ?? null;
  const profile = useStore((st) => st.profile);
  // the aggregates already count the seeded roster; only this session's changes move them
  const seedRoster = useMemo(() => seedWorkspace(s.workspace).agents, [s.workspace]);
  const gaps = gapRows(profile.coverageGaps, seedRoster, agents);
  const wardTotal = s.workspace.scopeLevel === "WARD" ? 1 : WARDS.length;
  const canWrite = s.can("agents.write");
  const defaultWard = s.workspace.scopeLevel === "WARD" ? s.workspace.area.replace(/\s+Ward$/i, "") : "Kerio Delta";

  return (
    <>
      <AppHeader
        search={{ placeholder: "Search agents…", value: q, onChange: (v) => url.set({ q: v }) }}
        actions={canWrite ? <button className="btn btn-primary" onClick={() => setRegister({ ward: defaultWard })}>＋ Register Agent</button> : undefined} />
      <Page max={1620} pad="22px 32px 40px">
        <div style={{ display: "grid", ...rg("repeat(4,1fr)", { md: "repeat(2,1fr)", sm: "repeat(2,1fr)" }), gap: 14 }}>
          {agentStats(agents, profile.agents, seedRoster.length, wardTotal).map((st) => <StatTile key={st.label} label={st.label} value={st.value} sub={st.sub} color={st.color} />)}
        </div>

        <div style={{ display: "grid", ...rg("1.6fr 1fr", { lg: "1fr" }), gap: 22, alignItems: "start", marginTop: 20 }}>
          <section className="card" aria-label="Agent roster" style={{ overflow: "hidden" }}>
            <div role="group" aria-label="Filter by role" style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 18px", borderBottom: "1px solid var(--divider-head)", flexWrap: "wrap" }}>
              <span className="mono" style={{ fontSize: 10, color: "var(--faint)", letterSpacing: ".06em", marginRight: 2 }}>ROLE</span>
              {(["all", ...ROLES] as const).map((r) => (
                <button key={r} className="chip chip-sm" aria-pressed={role === r} onClick={() => url.set({ role: r === "all" ? null : r })}>
                  {r === "all" ? "All" : ROLE_PLURAL[r]} <span className="mono" style={{ opacity: 0.6, fontSize: 10 }}>{counts[r]}</span>
                </button>
              ))}
              <span className="mono" style={{ marginLeft: "auto", fontSize: 10.5, color: "var(--faint)" }}>{visible.length} shown</span>
            </div>
            <div className="thead" style={{ display: "grid", ...rg("1.8fr 1.2fr 1fr .9fr", { sm: "1.8fr 1.2fr 1fr .9fr" }), ...minw(560), padding: "11px 18px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
              <div>Agent</div><div>Ward</div><div>Role</div><div>Status</div>
            </div>
            {visible.length === 0 && (
              <div style={{ padding: "36px 18px", textAlign: "center", color: "var(--faint)", fontSize: 13 }}>
                {agents.length === 0 ? "No agents yet. Register your first field agent to start logging." : "No agents match this filter."}
              </div>
            )}
            {visible.map((a) => (
              <button key={a.id} className={`row${selected?.id === a.id ? " row-selected" : ""}`} onClick={() => url.set({ agent: a.id })}
                style={{ display: "grid", ...rg("1.8fr 1.2fr 1fr .9fr", { sm: "1.8fr 1.2fr 1fr .9fr" }), ...minw(560), padding: "12px 18px", width: "100%", border: "none", borderBlockEnd: "1px solid var(--divider)", background: "transparent", textAlign: "left", fontFamily: "var(--font-sans)", color: "var(--ink)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                  <Avatar text={a.initials} bg={a.avBg} fg={a.avFg} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{s.phone(a.phone, "Agent")} · {a.logs} logs</div>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--muted)", alignSelf: "center" }}>{a.ward}</div>
                <div style={{ alignSelf: "center" }}><RoleBadge role={a.role} /></div>
                <div style={{ alignSelf: "center", display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: a.dot }} />{a.status}
                </div>
              </button>
            ))}
          </section>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <section className="card" style={{ padding: "16px 18px" }}>
              <h3 className="card-title" style={{ margin: "0 0 4px" }}>Coverage Gaps</h3>
              <div style={{ fontSize: 12, color: "var(--faint)", marginBottom: 14 }}>Wards needing more agents</div>
              {gaps.length === 0 && <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{agents.length ? "Every ward in scope meets its agent target." : "Targets apply once agents are registered."}</div>}
              {gaps.map((g) => (
                <div key={g.ward} style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 4 }}>
                      <span style={{ fontWeight: 600 }}>{g.ward}</span><span className="mono" style={{ color: g.color }}>{g.have}/{g.need}</span>
                    </div>
                    <div style={{ height: 6, background: "var(--neutral-chip)", borderRadius: 4, overflow: "hidden" }} role="meter" aria-valuenow={g.have} aria-valuemin={0} aria-valuemax={g.need} aria-label={`${g.ward} agents`}>
                      <div style={{ width: `${g.pct}%`, height: "100%", background: g.color, borderRadius: 4 }} />
                    </div>
                  </div>
                  {canWrite && g.have < g.need && (
                    <button className="btn btn-secondary" style={{ fontSize: 11, padding: "6px 10px" }} onClick={() => setRegister({ ward: g.ward })} aria-label={`Assign an agent to ${g.ward}`}>Assign</button>
                  )}
                </div>
              ))}
            </section>

            <section style={{ background: "var(--green-900)", borderRadius: 14, padding: "18px 20px", color: "var(--cream-2)" }}>
              <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "#7FA890", marginBottom: 13 }}>Top Agents · this week</div>
              {leaderboard(agents).map((a, i) => (
                <button key={a.id} onClick={() => url.set({ agent: a.id })} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", border: "none", borderBottom: "1px solid rgba(255,255,255,.08)", background: "none", width: "100%", textAlign: "left", color: "inherit", cursor: "pointer", fontFamily: "var(--font-sans)" }}>
                  <div className="serif" style={{ fontWeight: 700, fontSize: 16, width: 18, color: "var(--green-300)" }}>{i + 1}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{a.name}</div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--hero-muted)" }}>{a.ward}</div>
                  </div>
                  <div className="mono" style={{ fontWeight: 600, fontSize: 14 }}>{a.logs}</div>
                </button>
              ))}
            </section>
          </div>
        </div>
      </Page>

      {selected && <AgentDrawer agent={selected} canWrite={canWrite} onClose={() => url.set({ agent: null })} onReassigned={setToast} />}
      {register && (
        <RegisterModal initialWard={register.ward} onClose={() => { setRegister(null); if (wardParam) url.set({ ward: null }); }}
          onOpenExisting={(id) => { setRegister(null); url.set({ agent: id, ward: null }); }}
          onDone={(a) => { setRegister(null); url.set({ role: null, q: null, ward: null, agent: a.id }); setToast(`Invite sent to ${a.name} · USSD PIN by SMS`); }} />
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function RoleBadge({ role, light }: { role: AgentRole; light?: boolean }) {
  const t = ROLE_TONE[role];
  return light
    ? <span className="mono" style={{ background: "rgba(242,235,220,.16)", color: "var(--cream-2)", borderRadius: 6, padding: "4px 9px", fontSize: 10.5, fontWeight: 600 }}>{role}</span>
    : <span className="badge" style={{ background: t.bg, color: t.fg }}>{role}</span>;
}

function WardChips({ value, onPick, disabled }: { value: string; onPick: (w: string) => void; disabled?: boolean }) {
  const [filter, setFilter] = useState("");
  const f = filter.trim().toLowerCase();
  const names = f ? WARDS.map((w) => w.name).filter((w) => w.toLowerCase().includes(f)) : Array.from(new Set([...QUICK_WARDS, value]));
  return (
    <div>
      <div role="group" aria-label="Ward" style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
        {names.map((w) => (
          <button key={w} type="button" className="chip chip-sm" aria-pressed={value === w} disabled={disabled} onClick={() => onPick(w)} style={disabled ? { cursor: "not-allowed", opacity: value === w ? 1 : 0.6 } : undefined}>{w}</button>
        ))}
        {f && names.length === 0 && <span style={{ fontSize: 12, color: "var(--faint)" }}>No ward matches “{filter}”.</span>}
      </div>
      {!disabled && (
        <input className="input" aria-label="Find another ward" placeholder={`Find another ward (${WARDS.length} in scope)…`} value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginTop: 9, padding: "8px 11px", fontSize: 12.5 }} />
      )}
    </div>
  );
}

function AgentDrawer({ agent: a, canWrite, onClose, onReassigned }: { agent: Agent; canWrite: boolean; onClose: () => void; onReassigned: (m: string) => void }) {
  const s = useSession();
  const logs = useStore((st) => st.fieldLogs).filter((f) => f.name === a.name);
  const isNew = a.status === "New";
  const training = [
    { label: "Accepted invite & set USSD PIN", done: !isNew },
    { label: "Completed canvassing briefing", done: !isNew },
    { label: "First field log submitted", done: a.logs > 0 },
  ];
  return (
    <Drawer label={`Agent ${a.name}`} onClose={onClose} width={410}>
      <div style={{ background: "var(--green-900)", padding: 24, color: "var(--cream-2)", position: "relative" }}>
        <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 16, top: 16, border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}>×</button>
        <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
          <Avatar text={a.initials} bg="var(--brick)" fg="var(--cream-2)" size={50} radius={13} />
          <div>
            <div className="serif" style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.1 }}>{a.name}</div>
            <div className="mono" style={{ fontSize: 11, color: "var(--hero-muted)", marginTop: 4 }}>{s.phone(a.phone, "Agent")}</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 7, marginTop: 15 }}>
          <RoleBadge role={a.role} light />
          <span className="mono" style={{ background: "rgba(242,235,220,.12)", color: "#E7E4D8", borderRadius: 6, padding: "4px 9px", fontSize: 10.5 }}>{a.ward}</span>
          <span className="mono" style={{ background: "rgba(242,235,220,.12)", color: "#E7E4D8", borderRadius: 6, padding: "4px 9px", fontSize: 10.5 }}>● {a.status}</span>
        </div>
      </div>
      <div style={{ padding: "20px 24px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 20 }}>
          {[["Logs", a.logs], ["Reached", a.reached], ["Events", a.events]].map(([l, v]) => (
            <div key={l} className="card" style={{ borderRadius: 11, padding: "12px 13px", textAlign: "center" }}>
              <div style={{ fontWeight: 700, fontSize: 20 }}>{v}</div>
              <div className="mono" style={{ fontSize: 8.5, letterSpacing: ".05em", color: "var(--faint)", marginTop: 3, textTransform: "uppercase" }}>{l}</div>
            </div>
          ))}
        </div>

        <div className="eyebrow-lg" style={{ marginBottom: 10 }}>Ward assignment</div>
        <WardChips value={a.ward} disabled={!canWrite} onPick={(w) => {
          if (w === a.ward) return;
          reassignAgent(a.id, w);
          onReassigned(`${a.name.split(" ")[0]} reassigned to ${w} · SMS confirmation sent`);
        }} />
        <Note tone="green" style={{ marginTop: 10, fontSize: 11.5 }}>
          {canWrite ? <>Currently assigned to {a.ward}. Tap a ward to reassign — they&apos;ll get an SMS confirmation.</> : <>Assigned to {a.ward}. Your role can view assignments but not change them.</>}
        </Note>
        {!inScope(s.workspace, a.ward) && <Note tone="amber" icon="⚠" style={{ marginTop: 8, fontSize: 11.5 }}>{a.ward} is outside this campaign&apos;s scope ({s.workspace.area}).</Note>}

        <div className="eyebrow-lg" style={{ margin: "20px 0 10px" }}>Onboarding</div>
        {training.map((t) => (
          <div key={t.label} style={{ display: "flex", alignItems: "center", gap: 11, padding: "9px 0", borderBottom: "1px solid var(--divider)" }}>
            <span className="checkbox" aria-hidden style={{ cursor: "default", ...(t.done ? { background: "var(--green-700)", borderColor: "var(--green-700)" } : {}) }}>{t.done ? "✓" : ""}</span>
            <span style={{ flex: 1, fontSize: 12.5, color: t.done ? "var(--faint)" : "var(--ink)" }}>{t.label}</span>
            <span className="mono" style={{ fontSize: 10, color: t.done ? "var(--green-700)" : "var(--amber-badge-text)" }}>{t.done ? "DONE" : "PENDING"}</span>
          </div>
        ))}

        <div className="eyebrow-lg" style={{ margin: "20px 0 10px" }}>Activity</div>
        {logs.length === 0 && <div style={{ fontSize: 12.5, color: "var(--faint)" }}>{isNew ? `Registered. Waiting for their first log via ${s.workspace.ussdCode}.` : `Last seen ${a.lastSeen}.`}</div>}
        {logs.map((f) => (
          <div key={f.id} style={{ display: "flex", gap: 11, padding: "9px 0", borderBottom: "1px solid var(--divider)" }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: f.type === "Incident" ? "var(--brick)" : "var(--green-700)", marginTop: 5, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12.5 }}><strong>{f.type}</strong> · {f.detail}</div>
              <div className="mono" style={{ fontSize: 10, color: "var(--faint)", marginTop: 1 }}>{rel(f.at)} ago · {f.channel === "WHATSAPP" ? "WhatsApp" : "USSD"}</div>
            </div>
          </div>
        ))}
        {s.can("fieldops.read") && (
          <Link href={`/w/${s.workspace.slug}/field-ops`} style={{ display: "block", marginTop: 14, fontSize: 12.5, fontWeight: 600, color: "var(--green-700)", textDecoration: "none" }}>Open Field Ops →</Link>
        )}
      </div>
    </Drawer>
  );
}

function RegisterModal({ initialWard, onClose, onDone, onOpenExisting }: { initialWard: string; onClose: () => void; onDone: (a: Agent) => void; onOpenExisting: (id: string) => void }) {
  const s = useSession();
  const contacts = useStore((st) => st.contacts);
  const agents = useStore((st) => st.agents);
  const [name, setName] = useState("");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [e164, setE164] = useState<string | null>(null);
  const [role, setRole] = useState<AgentRole>("Canvasser");
  const [ward, setWard] = useState(initialWard);

  const dup = useMemo(() => (e164 ? agents.find((a) => a.phone === e164) : undefined), [e164, agents]);
  const contact = e164 ? contacts.find((c) => c.phone === e164 && !c.deletedAt) : undefined;
  const blocker = dup ? "Already an agent" : registerBlocker(name, e164, phoneRaw);

  const save = () => {
    if (blocker || !e164) return;
    const r = registerAgent({ name, phone: e164, role, ward });
    if (r.ok) onDone(r.agent);
  };

  return (
    <Modal label="Register an agent" onClose={onClose}>
      <ModalHead eyebrow="New agent" title="Register an agent" onClose={onClose} />
      <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "grid", ...rg("1fr 1fr"), gap: 12, alignItems: "start" }}>
          <label style={{ display: "block" }}>
            <span className="label">Full name</span>
            <input className="input" autoFocus value={name} placeholder="Full name" onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <PhoneInput value={phoneRaw} onChange={(raw, p) => { setPhoneRaw(raw); setE164(p); }} />
        </div>
        {dup && (
          <Note tone="red" icon="⚠">
            {dup.name} is already registered as an agent with this number.{" "}
            <button type="button" onClick={() => onOpenExisting(dup.id)} style={{ border: "none", background: "none", padding: 0, color: "var(--brick)", fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 12.5 }}>Open existing</button>
          </Note>
        )}
        {!dup && contact && (
          <Note tone="info" icon="🔗">This number belongs to supporter {contact.first} {contact.last}. The agent record will be linked to that contact.</Note>
        )}
        <div>
          <span className="label">Role</span>
          <div role="group" aria-label="Role" style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {ROLES.map((r) => <button key={r} type="button" className="chip" aria-pressed={role === r} onClick={() => setRole(r)}>{r}</button>)}
          </div>
        </div>
        <div>
          <span className="label">Assign to ward</span>
          <WardChips value={ward} onPick={setWard} />
          {!inScope(s.workspace, ward) && <Note tone="amber" icon="⚠" style={{ marginTop: 9, fontSize: 11.5 }}>{ward} is outside this campaign&apos;s scope ({s.workspace.area}). You can still register them.</Note>}
        </div>
        <Note tone="green" icon="📲" style={{ fontSize: 11.5 }}>On registration they&apos;ll get an SMS with the USSD code ({s.workspace.ussdCode}), a link to set their 6-digit PIN, and onboarding steps.</Note>
        <button type="submit" hidden />
      </form>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!!blocker} onClick={save}>{blocker ?? "Register & send invite"}</button>
      </ModalFoot>
    </Modal>
  );
}
