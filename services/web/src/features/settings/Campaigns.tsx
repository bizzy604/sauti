"use client";
import { cols as rg } from "@sauti/ui";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Field, Modal, ModalFoot, ModalHead, Note, Stepper } from "@/components/ui";
import { useSession } from "@/lib/session";
import { n } from "@/lib/format";
import { CONSTITUENCIES, IEBC_UNITS, MOCK_NOW, WARDS, type Workspace } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { archiveWorkspace, createCampaign, createOffice } from "./actions";
import { POSITIONS, nextGeneralElection, type PositionKey, type UnitKind } from "./logic";
import { RadioCard, SectionHead } from "./common";

const SCOPE_COLOR = { County: "#0A3F2A", Constituency: "#2A6F9E", Ward: "#A23A2E" } as const;
const SCOPE_NOTES: Record<UnitKind, string> = {
  county: "County seats (Governor, Senator, Woman Rep) cover the whole county — Geo-Intelligence keeps all three zoom levels: County → Constituency → Ward.",
  constituency: "An MP campaign is scoped to one constituency. Geo-Intelligence opens at the constituency and drills down to its wards — no county-wide view.",
  ward: "An MCA campaign is scoped to a single ward. Geo-Intelligence opens at the ward and drills into polling stations. Audiences, events and agents are all ward-local.",
};

/** Units the new workspace loads, from the geo fixture (Turkana is the only county with full units in mocks). */
function unitsToLoad(unit: UnitKind, area: string | null): string {
  if (unit === "county") return area === "Turkana" ? `${CONSTITUENCIES.length} constituencies · ${WARDS.length} wards` : "all constituencies · wards (IEBC list)";
  if (unit === "constituency") { const k = WARDS.filter((w) => w.constituency === area).length; return k ? `${k} wards` : "~5 wards"; }
  const w = WARDS.find((x) => x.name === area);
  return w ? `${w.stations} polling stations` : "polling stations · sub-locations";
}

export function CampaignsSection({ toast, openWizard, openOffice, onWizardClosed }: { toast: (m: string) => void; openWizard: boolean; openOffice: boolean; onWizardClosed: () => void }) {
  const s = useSession();
  const router = useRouter();
  const all = useStore((st) => st.workspaces);
  const mine = all.filter((w) => w.accountId === s.workspace.accountId);
  const hasOffice = mine.some((w) => w.kind === "OFFICE");
  const canCreate = s.canAccount("campaign.create");
  const canArchive = s.canAccount("campaign.archive");
  const [wizard, setWizard] = useState(openWizard && canCreate);
  const [office, setOffice] = useState(openOffice && canCreate && !hasOffice);
  const [archive, setArchive] = useState<Workspace | null>(null);
  const account: AccountRef = { id: s.workspace.accountId, candidateName: s.workspace.candidateName, officeTitle: s.workspace.officeTitle, area: s.workspace.area };

  return (
    <>
      <SectionHead title="Campaigns" desc="Each campaign is an isolated workspace. Switch context or spin up a new one — data never crosses between them." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14, marginBottom: 16 }}>
        {mine.map((w) => {
          const current = w.slug === s.workspace.slug;
          const status = current ? "CURRENT" : w.status;
          return (
            <div key={w.id} className="card" style={{ borderRadius: 13, padding: 18, border: `1px solid ${current ? "var(--green-900)" : "var(--border)"}`, boxShadow: current ? "0 0 0 2px rgba(10,63,42,.1)" : undefined }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span className="serif" style={{ width: 38, height: 38, borderRadius: 10, background: w.markBg, color: w.markFg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 16 }}>{w.mark}</span>
                <span style={{ display: "flex", gap: 6 }}>
                  <span className={`badge ${w.kind === "OFFICE" ? "b-blue" : "b-grey"}`} style={{ fontSize: 9 }}>{w.kind}</span>
                  <span className={`badge ${status === "CURRENT" ? "b-green" : status === "ACTIVE" ? "b-amber" : "b-grey"}`} style={{ fontSize: 9 }}>{status}</span>
                </span>
              </div>
              <div className="serif" style={{ fontWeight: 700, fontSize: 17, marginTop: 13 }}>{w.name}</div>
              <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 3 }}>{w.area} · {w.status === "ARCHIVED" ? "archived · read-only" : w.kind === "OFFICE" ? "in office" : w.electionDate.slice(0, 4)}</div>
              <div className="mono" style={{ display: "flex", gap: 16, marginTop: 13, fontSize: 11, color: "var(--muted)" }}><span>{n(w.contacts)} contacts</span><span>{w.team} team</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 13 }}>
                {current
                  ? <span className="mono" style={{ fontSize: 10.5, color: "var(--green-700)", fontWeight: 600 }}>● Active workspace</span>
                  : <button onClick={() => router.push(`/w/${w.slug}/${w.kind === "OFFICE" ? "crm" : "overview"}`)} className="mono" style={{ border: "none", background: "none", padding: 0, fontSize: 10.5, color: "var(--green-700)", fontWeight: 600, cursor: "pointer" }}>Switch to this →</button>}
                {canArchive && w.kind === "CAMPAIGN" && w.status === "ACTIVE" && (
                  <button onClick={() => setArchive(w)} style={{ border: "none", background: "none", padding: 0, fontSize: 11.5, color: "var(--brick)", fontWeight: 600, cursor: "pointer" }}>Archive</button>
                )}
              </div>
            </div>
          );
        })}
        {canCreate && (
          <button onClick={() => setWizard(true)} style={{ border: "2px dashed var(--border-btn)", borderRadius: 13, padding: 18, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--faint)", minHeight: 170, background: "transparent", fontFamily: "var(--font-sans)" }}>
            <span style={{ fontSize: 26, marginBottom: 8 }}>＋</span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>New campaign</span>
            <span style={{ fontSize: 11, marginTop: 3 }}>MCA · MP · Senate · Governor</span>
          </button>
        )}
      </div>
      {canCreate && !hasOffice && (
        <button className="btn btn-secondary" onClick={() => setOffice(true)} style={{ marginBottom: 16 }}>＋ New office workspace</button>
      )}
      <Note tone="green" icon="🔒"><strong>Multi-tenant isolation:</strong> supporters, donors, messages and field logs are partitioned per campaign. Members invited to one workspace cannot see another unless explicitly added. Workspaces of other accounts you belong to are in the switcher at the top.</Note>

      {wizard && <CreateWizard account={account} onClose={() => { setWizard(false); onWizardClosed(); }} />}
      {office && <OfficeModal account={account} onClose={() => setOffice(false)} onCreated={(w) => { setOffice(false); toast(`${w.name} created`); }} />}
      {archive && (
        <Modal label="Archive campaign" onClose={() => setArchive(null)} width={480}>
          <ModalHead eyebrow="Archive campaign" title={archive.name} onClose={() => setArchive(null)} />
          <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5, color: "var(--muted)", lineHeight: 1.5 }}>
            <div>Archiving is <strong>permanent</strong>. The workspace becomes read-only: no broadcasts, imports, field logs or donations. Its data stays available for reports and for resuming in a future campaign.</div>
            {!hasOffice && <Note tone="info" icon="ℹ">Won the seat? Create an office workspace next to keep handling constituents between elections.</Note>}
          </div>
          <ModalFoot>
            <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => setArchive(null)}>Cancel</button>
            <button className="btn btn-primary btn-lg" style={{ flex: 1.4 }} onClick={() => { archiveWorkspace(archive.id); toast(`${archive.name} archived · read-only`); setArchive(null); }}>Archive permanently</button>
          </ModalFoot>
        </Modal>
      )}
    </>
  );
}

/** The account a new workspace is created in (the current workspace's, or the one /start is setting up). */
export interface AccountRef { id: string; candidateName: string; officeTitle?: string; area?: string }

export function CreateWizard({ onClose, account }: { onClose: () => void; account: AccountRef }) {
  const router = useRouter();
  const all = useStore((st) => st.workspaces);
  const archived = all.filter((w) => w.accountId === account.id && w.status === "ARCHIVED" && w.kind === "CAMPAIGN");
  const [step, setStep] = useState(1);
  const [position, setPosition] = useState<PositionKey | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  /** the suggested name follows position/area until the user types their own */
  const [nameEdited, setNameEdited] = useState(false);
  const [electionDate, setElectionDate] = useState(() => nextGeneralElection(MOCK_NOW));
  const [resume, setResume] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pos = POSITIONS.find((p) => p.key === position);
  const units = useMemo(() => {
    const list = pos ? IEBC_UNITS[pos.unit] : [];
    const qq = q.trim().toLowerCase();
    return qq ? list.filter((u) => u.toLowerCase().includes(qq)) : list;
  }, [pos, q]);
  const wardMeta = (u: string) => { const w = WARDS.find((x) => x.name === u); return w ? `${w.constituency} · Turkana` : ""; };
  const canNext = (step === 1 && !!position) || (step === 2 && !!area) || (step === 3 && !!name.trim() && electionDate > MOCK_NOW.toISOString().slice(0, 10));
  const nextLabel = step === 1 ? (position ? "Continue" : "Choose a position") : step === 2 ? (area ? "Continue" : "Choose an area") : !name.trim() ? "Add a campaign name" : canNext ? "Create workspace" : "Election date must be in the future";

  function next() {
    if (!canNext || !pos) return;
    if (step === 1) { setStep(2); return; }
    if (!area) return;
    if (step === 2) {
      if (!nameEdited) setName(`${account.candidateName} — ${area} ${pos.office} ${electionDate.slice(0, 4)}`);
      setStep(3); return;
    }
    const r = createCampaign({ accountId: account.id, position: pos.key, area, name, electionDate, resumeFrom: resume });
    if (!r.ok) { setError(`This account already has an active ${pos.title} campaign for ${r.existing.area}: “${r.existing.name}”. Archive it first, or open it from the switcher.`); return; }
    onClose();
    router.push(`/w/${r.workspace.slug}/overview`);
  }

  return (
    <Modal label="New campaign workspace" onClose={onClose} width={620}>
      <div style={{ padding: "20px 26px 16px", borderBottom: "1px solid var(--border)" }}>
        <div className="serif" style={{ fontWeight: 700, fontSize: 21, marginBottom: 13 }}>New campaign workspace</div>
        <Stepper labels={["Position", "Scope", "Confirm"]} step={step} />
      </div>
      <div style={{ padding: "22px 26px", minHeight: 300 }}>
        {step === 1 && (
          <>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 16 }}>Which seat is this campaign for? This sets the geographic scope of every feature.</div>
            <div role="radiogroup" aria-label="Position" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {POSITIONS.map((p) => {
                const on = position === p.key, sc = SCOPE_COLOR[p.scope];
                return (
                  <RadioCard key={p.key} on={on} onClick={() => { setPosition(p.key); setArea(null); setQ(""); }}
                    right={<span className="mono" style={{ fontSize: 9.5, fontWeight: 600, borderRadius: 5, padding: "3px 8px", background: sc + "1A", color: sc }}>{p.scope}</span>}>
                    <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
                      <span className="serif" style={{ width: 40, height: 40, borderRadius: 10, background: on ? sc : "var(--cream)", color: on ? "var(--cream-2)" : "var(--muted)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{p.abbr}</span>
                      <div><div style={{ fontSize: 14, fontWeight: 600 }}>{p.title}</div><div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>{p.desc}</div></div>
                    </div>
                  </RadioCard>
                );
              })}
            </div>
          </>
        )}
        {step === 2 && pos && (
          <>
            <Note tone="green" icon="🗺" style={{ marginBottom: 18 }}>{SCOPE_NOTES[pos.unit]}</Note>
            <Field label={`Select ${pos.unit}`}>
              <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${pos.unit === "county" ? "47 counties" : pos.unit === "constituency" ? "290 constituencies" : "~1,450 wards"}…`} />
            </Field>
            <div role="listbox" aria-label={`${pos.unit} options`} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12, maxHeight: 220, overflowY: "auto" }}>
              {units.map((u) => {
                const on = area === u;
                return (
                  <button key={u} role="option" aria-selected={on} onClick={() => setArea(u)} title={pos.unit === "ward" ? `${u} · ${wardMeta(u)}` : u}
                    style={{ cursor: "pointer", borderRadius: 8, padding: "9px 14px", fontSize: 13, fontFamily: "var(--font-sans)", ...(on ? { background: "var(--green-900)", color: "var(--cream-2)", fontWeight: 600, border: "1px solid var(--green-900)" } : { background: "var(--card)", color: "var(--muted)", border: "1px solid var(--border-warm)" }) }}>
                    {u}{pos.unit === "ward" && <span style={{ opacity: .7, fontSize: 11 }}> · {wardMeta(u).split(" · ")[0]}</span>}
                  </button>
                );
              })}
              {units.length === 0 && <div style={{ fontSize: 13, color: "var(--faint)" }}>No {pos.unit} matches “{q}”.</div>}
            </div>
            <div className="mono" style={{ marginTop: 18, fontSize: 11, color: "var(--faint)", lineHeight: 1.6 }}>{area ? `Loads ${unitsToLoad(pos.unit, area)} for ${area}.` : "Pick an area to see what loads."}</div>
          </>
        )}
        {step === 3 && pos && area && (
          <>
            <div style={{ display: "grid", ...rg("1.6fr 1fr"), gap: 14, marginBottom: 16 }}>
              <Field label="Candidate / campaign name"><input className="input" autoFocus value={name} onChange={(e) => { setName(e.target.value); setNameEdited(true); setError(null); }} placeholder="e.g. Nasike for Kalokol MCA" /></Field>
              <Field label="Election date"><input className="input mono" type="date" value={electionDate} onChange={(e) => setElectionDate(e.target.value)} /></Field>
            </div>
            <div className="card" style={{ borderRadius: 13, overflow: "hidden" }}>
              {[["Position", pos.title], ["Scope", pos.scope], ["Area", area], ["IEBC units loaded", unitsToLoad(pos.unit, area)]].map(([k, v], i, arr) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: i < arr.length - 1 ? "1px solid var(--divider)" : undefined, fontSize: 13 }}>
                  <span style={{ color: "var(--faint)" }}>{k}</span><span style={{ fontWeight: 600 }} className={i === 3 ? "mono" : undefined}>{v}</span>
                </div>
              ))}
            </div>
            {archived.length > 0 && (
              <div role="radiogroup" aria-label="Resume from an archived campaign" style={{ marginTop: 16 }}>
                <span className="label">Resume from an archived campaign?</span>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <RadioCard on={resume === null} onClick={() => setResume(null)}><div style={{ fontSize: 13.5, fontWeight: 600 }}>Start fresh</div><div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 2 }}>Empty supporter list; opt-ins are collected again.</div></RadioCard>
                  {archived.map((a) => (
                    <RadioCard key={a.id} on={resume === a.id} onClick={() => setResume(a.id)}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{a.name}</div>
                      <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)", marginTop: 3 }}>{n(a.contacts)} contacts · {a.team} team · {a.area}</div>
                    </RadioCard>
                  ))}
                </div>
                {resume && <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 8 }}>Opted-in contacts carry over with their consent records; revoked numbers stay blocked.</div>}
              </div>
            )}
            {error ? <Note tone="red" icon="⚠" style={{ marginTop: 16 }}>{error}</Note> : (
              <Note tone="amber" icon="🔒" style={{ marginTop: 16 }}>This workspace is isolated — its supporters, donors and field data never mix with your other campaigns. Geo-Intelligence, audiences, events and agents will all be scoped to {area}.</Note>
            )}
          </>
        )}
      </div>
      <div style={{ display: "flex", gap: 11, padding: "16px 26px 22px", borderTop: "1px solid var(--border)" }}>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={() => (step === 1 ? onClose() : (setStep(step - 1), setError(null)))}>{step === 1 ? "Cancel" : "Back"}</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!canNext} onClick={next}>{nextLabel}</button>
      </div>
    </Modal>
  );
}

export function OfficeModal({ onClose, onCreated, account }: { onClose: () => void; onCreated: (w: Workspace) => void; account: AccountRef }) {
  const [title, setTitle] = useState(account.officeTitle ?? "");
  const [area, setArea] = useState(account.area ?? "");
  const [name, setName] = useState(account.officeTitle ? `Office of ${account.officeTitle} ${account.candidateName}` : `Office of ${account.candidateName}`);
  const ok = title.trim() && area.trim() && name.trim();
  return (
    <Modal label="New office workspace" onClose={onClose} width={500}>
      <ModalHead eyebrow="Office workspace" title="Set up your office" onClose={onClose} />
      <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>For sitting officials: casework (Constituent CRM) between elections, with its own consent purpose. One per account.</div>
        <Field label="Office title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Seat area"><input className="input" value={area} onChange={(e) => setArea(e.target.value)} /></Field>
        <Field label="Workspace name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      </div>
      <ModalFoot>
        <button className="btn btn-ghost btn-lg" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
        <button className="btn btn-confirm btn-lg" style={{ flex: 1.4 }} disabled={!ok} onClick={() => onCreated(createOffice({ accountId: account.id, officeTitle: title.trim(), area: area.trim(), name: name.trim(), candidateName: account.candidateName }))}>{ok ? "Create office workspace" : "Fill in every field"}</button>
      </ModalFoot>
    </Modal>
  );
}
