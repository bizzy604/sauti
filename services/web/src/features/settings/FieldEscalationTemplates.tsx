"use client";
import { cols as rg, minw } from "@sauti/ui";
import { useMemo, useState } from "react";
import { analyze, analyzeMessage, renderMerge } from "@sauti/sms-codec";
import { Field, Modal, ModalFoot, ModalHead, Note } from "@/components/ui";
import { useSession } from "@/lib/session";
import { n } from "@/lib/format";
import { CAT_META, WALLET, WARDS } from "@/mocks/fixtures";
import { uid, useStore } from "@/mocks/store";
import { deleteRoute, saveRoute, updateSettings, type Route } from "./actions";
import { defaultWardTarget } from "./logic";
import { ReadOnlyNote, SectionHead, SubHead } from "./common";

function Counter({ text, optOut }: { text: string; optOut: string }) {
  const a = analyzeMessage(text, { optOutLine: optOut });
  const color = a.encoding === "UCS-2" ? "var(--amber-badge-text)" : a.parts > 1 ? "var(--amber-badge-text)" : "var(--green-700)";
  return <span className="mono" style={{ fontSize: 11, color, fontWeight: 600 }}>{a.units} chars · {a.parts} part{a.parts > 1 ? "s" : ""} · {a.encoding}{a.offendingChars.length ? ` · non-GSM: ${a.offendingChars.join(" ")}` : ""}</span>;
}

/* ---------------- Field settings ---------------- */
export function FieldSection({ toast }: { toast: (m: string) => void }) {
  const s = useSession();
  const settings = useStore((st) => st.settings);
  const edit = s.can("team.manage");
  const [keyword, setKeyword] = useState(settings.optInKeyword);
  const [optOut, setOptOut] = useState(settings.optOutLine.trim());
  const [goal, setGoal] = useState(String(settings.fundraisingGoalKes));
  const [targets, setTargets] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(settings.wardTargets).map(([k, v]) => [k, String(v)])));
  const wards = s.workspace.scopeLevel === "WARD" ? WARDS.filter((w) => s.workspace.area.startsWith(w.name)) : WARDS;
  const kwProblem = !/^[A-Z0-9]{3,12}$/.test(keyword) ? "Keyword: 3–12 letters or digits" : null;
  const ooProblem = !/STOP/.test(optOut) ? "Opt-out line must contain the word STOP (R-2)" : !optOut.includes(WALLET.shortcode) ? `Opt-out line must name the shortcode ${WALLET.shortcode}` : null;
  const goalProblem = !/^\d+$/.test(goal) ? "Goal: whole shillings only" : null;
  const problem = kwProblem ?? ooProblem ?? goalProblem;
  const oo = analyze(" " + optOut);

  function save() {
    const wardTargets: Record<string, number> = {};
    for (const [k, v] of Object.entries(targets)) if (/^\d+$/.test(v)) wardTargets[k] = Number(v);
    updateSettings({ optInKeyword: keyword, optOutLine: " " + optOut, fundraisingGoalKes: Number(goal), wardTargets });
    toast("Field settings saved");
  }

  return (
    <>
      <SectionHead title="Field settings" desc="Opt-in keyword, opt-out line, election details, fundraising goal and agent targets."
        action={edit && <button className="btn btn-confirm" disabled={!!problem} onClick={save}>{problem ? "Fix errors to save" : "Save changes"}</button>} />
      {!edit && <ReadOnlyNote>READ-ONLY · ONLY THE OWNER CHANGES WORKSPACE SETTINGS</ReadOnlyNote>}
      <fieldset disabled={!edit} style={{ border: "none", padding: 0, margin: 0 }}>
        <div className="card" style={{ padding: "18px 20px", display: "grid", ...rg("1fr 1fr"), gap: 16 }}>
          <Field label="SMS opt-in keyword" hint={kwProblem ? <span style={{ color: "var(--amber-badge-text)", fontWeight: 600 }}>⚠ {kwProblem}</span> : <>Supporters text <strong className="mono">JOIN {keyword}</strong> to {WALLET.shortcode}. Unique across Sauti.</>}>
            <input className="input mono" value={keyword} maxLength={12} onChange={(e) => setKeyword(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
          </Field>
          <Field label="USSD code" hint="Assigned by Africa's Talking; agents dial it to log field reports.">
            <input className="input mono" value={s.workspace.ussdCode} readOnly />
          </Field>
          <Field label="Opt-out line (appended to every supporter SMS)" style={{ gridColumn: "1 / -1" }}
            hint={ooProblem ? <span style={{ color: "var(--amber-badge-text)", fontWeight: 600 }}>⚠ {ooProblem}</span> : <span className="mono" style={{ fontSize: 11 }}>{oo.units} chars · {oo.encoding} · counted in every message&apos;s parts</span>}>
            <input className="input mono" value={optOut} onChange={(e) => setOptOut(e.target.value)} />
          </Field>
          <Field label="Election date" hint="Drives days-to-poll everywhere. Set when the workspace was created."><input className="input mono" value={s.workspace.electionDate} readOnly /></Field>
          <Field label="Fundraising goal (KES)" hint={goalProblem ? <span style={{ color: "var(--amber-badge-text)", fontWeight: 600 }}>⚠ {goalProblem}</span> : `Shown on the candidate's war-chest card: KES ${n(Number(goal) || 0)}`}>
            <input className="input mono" inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value.replace(/[^\d]/g, ""))} />
          </Field>
          <Field label="Office title"><input className="input" value={s.workspace.officeTitle} readOnly /></Field>
          <Field label="Candidate name"><input className="input" value={s.workspace.candidateName} readOnly /></Field>
        </div>

        <SubHead title="Agent targets per ward" desc="Default is max(2, ⌈registered voters ÷ 2,000⌉). Override any ward; Coverage Gaps on Agents uses these." />
        <div className="card" style={{ overflow: "hidden" }}>
          <div className="thead" style={{ display: "grid", ...rg("1.6fr 1.4fr 1fr 1fr 1fr", { sm: "1.6fr 1.4fr 1fr 1fr 1fr" }), ...minw(600), padding: "12px 18px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
            <div>Ward</div><div>Constituency</div><div style={{ textAlign: "right" }}>Registered</div><div style={{ textAlign: "right" }}>Default</div><div style={{ textAlign: "right" }}>Target</div>
          </div>
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {wards.map((w) => {
              const def = defaultWardTarget(w.registered);
              const v = targets[w.name] ?? "";
              return (
                <div key={w.id} style={{ display: "grid", ...rg("1.6fr 1.4fr 1fr 1fr 1fr", { sm: "1.6fr 1.4fr 1fr 1fr 1fr" }), ...minw(600), padding: "8px 18px", borderBottom: "1px solid var(--divider)", alignItems: "center", fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{w.name}</div>
                  <div style={{ color: "var(--faint)" }}>{w.constituency}</div>
                  <div className="mono" style={{ textAlign: "right", fontSize: 12 }}>{n(w.registered)}</div>
                  <div className="mono" style={{ textAlign: "right", fontSize: 12, color: "var(--faint)" }}>{def}</div>
                  <div style={{ textAlign: "right" }}>
                    <input aria-label={`Agent target for ${w.name}`} className="input mono" inputMode="numeric" placeholder={String(def)} value={v}
                      onChange={(e) => setTargets((t) => ({ ...t, [w.name]: e.target.value.replace(/[^\d]/g, "").slice(0, 3) }))}
                      style={{ width: 70, padding: "6px 8px", fontSize: 12.5, textAlign: "right", fontWeight: v ? 700 : 400 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </fieldset>
    </>
  );
}

/* ---------------- Escalation routes ---------------- */
const ROUTE_PALETTE: [string, string][] = [["#FBEDE9", "#A23A2E"], ["#E7F0EA", "#0E5A3B"], ["#EDE8F3", "#6B4FA0"], ["#E6EEF5", "#2A6F9E"], ["#F6EFD9", "#916321"]];
const ROUTE_ICONS = ["🛡", "📋", "⚖", "🚑", "📞", "🚒"];

export function EscalationSection({ toast }: { toast: (m: string) => void }) {
  const s = useSession();
  const routes = useStore((st) => st.escalationRoutes);
  const edit = s.can("team.manage");
  const [editing, setEditing] = useState<Route | null>(null);
  return (
    <>
      <SectionHead title="Escalation routes" desc="Where field incidents go. Agents' incident reports offer these routes in the escalation modal."
        action={edit && <button className="btn btn-primary" onClick={() => setEditing({ id: "", icon: "📞", name: "", desc: "", bg: ROUTE_PALETTE[3]![0], fg: ROUTE_PALETTE[3]![1] })}>＋ Add route</button>} />
      {!edit && <ReadOnlyNote>READ-ONLY · ONLY THE OWNER EDITS ROUTES</ReadOnlyNote>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
        {routes.map((r) => (
          <div key={r.id} className="card" style={{ borderRadius: 13, padding: "16px 18px" }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span style={{ width: 40, height: 40, borderRadius: 10, background: r.bg, color: r.fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>{r.icon}</span>
              <div style={{ flex: 1 }}><div style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</div><div style={{ fontSize: 12, color: "var(--faint)", marginTop: 2 }}>{r.desc}</div></div>
            </div>
            {edit && (
              <div style={{ display: "flex", gap: 14, marginTop: 12, justifyContent: "flex-end" }}>
                <button onClick={() => setEditing(r)} style={{ border: "none", background: "none", color: "var(--green-700)", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>Edit</button>
                <button onClick={() => { deleteRoute(r.id); toast(`${r.name} removed`); }} disabled={routes.length <= 1} title={routes.length <= 1 ? "Keep at least one route" : undefined} style={{ border: "none", background: "none", color: routes.length <= 1 ? "var(--disabled)" : "var(--brick)", fontWeight: 600, fontSize: 12, cursor: routes.length <= 1 ? "not-allowed" : "pointer" }}>Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {editing && <RouteModal route={editing} onClose={() => setEditing(null)} onSaved={(r) => { saveRoute(r); setEditing(null); toast(`${r.name} saved`); }} />}
    </>
  );
}

function RouteModal({ route, onClose, onSaved }: { route: Route; onClose: () => void; onSaved: (r: Route) => void }) {
  const [r, setR] = useState(route);
  const ok = r.name.trim() && r.desc.trim();
  return (
    <Modal label="Escalation route" onClose={onClose} width={480}>
      <ModalHead eyebrow="Escalation route" title={route.id ? "Edit route" : "New route"} onClose={onClose} />
      <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Name"><input className="input" autoFocus value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="County Security Desk" /></Field>
        <Field label="Description & phone numbers" hint="Who gets notified, how to reach them."><input className="input" value={r.desc} onChange={(e) => setR({ ...r, desc: e.target.value })} placeholder="Police liaison · 24/7 · +254 700 000 000" /></Field>
        <div>
          <span className="label">Icon & colour</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {ROUTE_ICONS.map((i) => <button key={i} aria-pressed={r.icon === i} className="chip" onClick={() => setR({ ...r, icon: i })} style={{ fontSize: 16 }}>{i}</button>)}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            {ROUTE_PALETTE.map(([bg, fg]) => <button key={fg} aria-label={`Colour ${fg}`} aria-pressed={r.fg === fg} onClick={() => setR({ ...r, bg, fg })} style={{ width: 30, height: 30, borderRadius: 8, background: bg, border: r.fg === fg ? `2px solid ${fg}` : "1px solid var(--border)", color: fg, cursor: "pointer", fontWeight: 700 }}>{r.fg === fg ? "✓" : ""}</button>)}
          </div>
        </div>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!ok} onClick={() => onSaved({ ...r, id: r.id || uid("route"), name: r.name.trim(), desc: r.desc.trim() })}>{ok ? "Save route" : "Add name & description"}</button>
      </ModalFoot>
    </Modal>
  );
}

/* ---------------- Message templates (CRM resolution SMS) ---------------- */
const TAGS = ["first_name", "category", "ward", "office_title", "candidate_name"];

export function TemplatesSection({ toast }: { toast: (m: string) => void }) {
  const s = useSession();
  const settings = useStore((st) => st.settings);
  const sender = useStore((st) => st.senderIds.find((x) => x.status === "APPROVED")?.value ?? "SAUTI");
  const edit = s.can("crm.resolve_notify");
  const [body, setBody] = useState(settings.crmTemplate);
  const sample = useMemo(() => ({ first_name: "Ekitela", category: CAT_META.ROAD.word, ward: "Kalokol", office_title: s.workspace.officeTitle, candidate_name: s.workspace.candidateName }), [s.workspace]);
  const rendered = renderMerge(body, sample);
  const unknown = Array.from(body.matchAll(/\{([a-z_]+)\}/g)).map((m) => m[1]!).filter((t) => !TAGS.includes(t));
  const problem = !body.trim() ? "Template can't be empty" : unknown.length ? `Unknown tag {${unknown[0]}}` : null;
  return (
    <>
      <SectionHead title="Message templates" desc={<>The SMS sent when a casework issue is resolved with notification. WhatsApp templates live in Messages → Templates.</>}
        action={edit && <button className="btn btn-confirm" disabled={!!problem || body === settings.crmTemplate} onClick={() => { updateSettings({ crmTemplate: body }); toast("Resolution template saved"); }}>{problem ?? (body === settings.crmTemplate ? "Saved" : "Save template")}</button>} />
      {!edit && <ReadOnlyNote>READ-ONLY · OWNER OR MANAGER EDITS TEMPLATES</ReadOnlyNote>}
      <div style={{ display: "grid", ...rg("1.3fr 1fr", { lg: "1fr" }), gap: 16, alignItems: "start" }}>
        <div className="card" style={{ padding: "18px 20px" }}>
          <Field label="CRM resolution SMS">
            <textarea className="input" rows={5} value={body} readOnly={!edit} onChange={(e) => setBody(e.target.value)} style={{ resize: "vertical", lineHeight: 1.5 }} />
          </Field>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {TAGS.map((t) => <button key={t} disabled={!edit} className="chip chip-sm mono" style={{ fontSize: 11 }} onClick={() => setBody((b) => `${b}${b.endsWith(" ") || !b ? "" : " "}{${t}}`)}>{`{${t}}`}</button>)}
            </div>
          </div>
          <div style={{ marginTop: 10 }}><Counter text={rendered} optOut={settings.optOutLine} /></div>
          <Note tone="green" icon="🔒" style={{ marginTop: 12 }}>Sent only to constituents who agreed to SMS about their request. The opt-out line is appended automatically and counted above.</Note>
        </div>
        <div style={{ background: "var(--dark-bg)", borderRadius: 18, padding: 18 }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", color: "var(--dark-meta)", marginBottom: 10 }}>PREVIEW · SAMPLE CONSTITUENT</div>
          <div style={{ background: "#2A241C", color: "var(--dark-text)", borderRadius: "14px 14px 14px 4px", padding: "11px 13px", fontSize: 13.5, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>{rendered}{settings.optOutLine}</div>
          <div className="mono" style={{ fontSize: 10, color: "var(--dark-meta)", marginTop: 8 }}>From {sender} · to +254 7•• ••• 902</div>
        </div>
      </div>
    </>
  );
}
