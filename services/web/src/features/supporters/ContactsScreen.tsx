"use client";
import { cols as rg, minw } from "@sauti/ui";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { MOCK_NOW, TAGS, type Consent, type Contact } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { AppHeader, Page } from "@/components/shell";
import { Avatar, Checkbox, ConsentBadge, EmptyState, Forbidden, Menu, MenuItem, Note, StatTile, Toast, consentPalette } from "@/components/ui";
import { n, rel } from "@/lib/format";
import { useSession } from "@/lib/session";
import { eraseContacts, removeContacts, restoreContacts, sourceFor, tagContacts, untagContact, type Mode } from "./actions";
import { ContactModal } from "./ContactModal";
import { toCsv } from "./csv";
import { DeleteModal } from "./DeleteModal";
import { ImportWizard } from "./ImportWizard";
import { snakeTag } from "./importer";
import { consentCounts, filterContacts, fullName, restorable, type Filters } from "./model";

const PAGE = 50;
const CONSENT_CHIPS: ["all" | Consent, string][] = [["all", "All"], ["OPTED_IN", "Opted-in"], ["PENDING", "Pending"], ["REVOKED", "Revoked"]];
const CONSENT_CARD: Record<Consent, { fg: string; bg: string; border: string; icon: string; status: string }> = {
  OPTED_IN: { fg: "var(--green-700)", bg: "var(--green-wash)", border: "var(--green-tint-border)", icon: "✓", status: "OPTED IN" },
  PENDING: { fg: "var(--amber-text)", bg: "var(--amber-wash)", border: "var(--amber-border)", icon: "◷", status: "PENDING" },
  OPTED_OUT: { fg: "var(--faint)", bg: "#F6F3EC", border: "var(--border-warm)", icon: "—", status: "OPTED OUT" },
  REVOKED: { fg: "var(--brick)", bg: "var(--red-wash)", border: "var(--red-tint-border)", icon: "⊘", status: "REVOKED" },
};
const BULK_BTN = { background: "rgba(242,235,220,.12)", color: "var(--cream-2)", border: "none", borderRadius: 7, padding: "6px 11px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-sans)" } as const;
const initialsOf = (c: Contact) => ((c.first[0] ?? "?") + (c.last[0] ?? "")).toUpperCase();

type ToastState = { msg: string; ms?: number; action?: { label: string; onClick: () => void } } | null;

export function ContactsScreen({ mode }: { mode: Mode }) {
  const s = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const src = sourceFor(mode);
  const all = src.use();
  const workspaces = useStore((st) => st.workspaces);
  const supStats = useStore((st) => st.profile.supporters);
  const casework = mode === "constituents";
  const resource = casework ? "Constituent" : "Contact";

  const filters: Filters = {
    consent: (params.get("consent") as Filters["consent"]) || "all",
    q: params.get("q") ?? "", tag: params.get("tag") ?? "", ward: params.get("ward") ?? "", removed: params.get("removed") === "1",
  };
  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [modal, setModal] = useState<null | { kind: "add" } | { kind: "edit"; id: string } | { kind: "import" } | { kind: "delete"; ids: string[]; initial: "remove" | "erase" }>(null);
  const [tagMenu, setTagMenu] = useState(false);
  /** below 1280 the detail is a drawer: open only after the user picks a row (CSS hides it otherwise) */
  const [detailOpen, setDetailOpen] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [rowMenu, setRowMenu] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const visible = useMemo(() => filterContacts(all, filters), [all, filters.consent, filters.q, filters.tag, filters.ward, filters.removed]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => consentCounts(all, filters), [all, filters.q, filters.tag, filters.ward]); // eslint-disable-line react-hooks/exhaustive-deps
  const removedCount = all.filter((c) => c.deletedAt).length;
  const allTags = useMemo(() => [...new Set([...TAGS, ...all.flatMap((c) => c.tags)])].sort(), [all]);
  const wardsInList = useMemo(() => [...new Set(all.map((c) => c.ward).filter(Boolean))].sort(), [all]);

  if (!s.can("supporters.read")) return (<><AppHeader tabs={!casework} /><Forbidden what={casework ? "Constituents" : "Supporters"} /></>);

  const canWrite = s.can("supporters.write");
  const canErase = s.can("supporters.erase");
  const canExport = s.can("supporters.export");
  const redacted = s.access("supporters.read") === "redacted";
  const bulkOn = !redacted && (canWrite || canExport || s.can("messages.send"));

  const selected = all.find((c) => c.id === params.get("selected")) ?? visible[0];
  const pickedVisible = visible.filter((c) => picked.has(c.id));
  const allOn = visible.length > 0 && pickedVisible.length === visible.length;
  const toggle = (id: string) => setPicked((p) => { const nx = new Set(p); if (nx.has(id)) nx.delete(id); else nx.add(id); return nx; });
  const base = `/w/${s.workspace.slug}`;

  const doRemove = (ids: string[]) => {
    removeContacts(src, ids);
    setPicked(new Set());
    setModal(null);
    setToast({ msg: ids.length === 1 ? "Contact removed" : `${ids.length} contacts removed`, ms: 10_000, action: { label: "Undo", onClick: () => restoreContacts(src, ids) } });
  };
  const doErase = (ids: string[]) => {
    eraseContacts(src, ids);
    setPicked(new Set());
    setModal(null);
    if (selected && ids.includes(selected.id)) setParams({ selected: null });
    setToast({ msg: `Erasure requested for ${ids.length} contact${ids.length === 1 ? "" : "s"} · completes within 24 h` });
  };
  const doExport = (rows: Contact[]) => {
    const csv = toCsv(["first_name", "last_name", "phone", "ward", "consent", "tags"], rows.map((c) => [c.first, c.last, c.phone, c.ward, c.consent, c.tags.join(";")]));
    const href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
    setToast({ msg: `Export ready · ${n(rows.length)} contacts`, ms: 8000, action: { label: "Download", onClick: () => { const a = document.createElement("a"); a.href = href; a.download = `${mode}_${MOCK_NOW.toISOString().slice(0, 10)}.csv`; a.click(); } } });
  };
  const applyTag = (raw: string) => {
    const t = snakeTag(raw);
    if (!t) return;
    tagContacts(src, pickedVisible.map((c) => c.id), t);
    setTagMenu(false); setNewTag("");
    setToast({ msg: `Tagged ${pickedVisible.length} with “${t}”` });
  };

  /* header */
  const activeCampaign = workspaces.some((w) => w.accountId === s.workspace.accountId && w.kind === "CAMPAIGN" && w.status === "ACTIVE");
  const header = casework ? (
    <AppHeader tabs={false}
      title={`${s.workspace.officeTitle} ${s.workspace.candidateName} — ${s.workspace.area.replace(/ County$/, "")}`}
      subtitle={activeCampaign ? "IN OFFICE · CAMPAIGN ACTIVE" : "OFF-CYCLE · NO ACTIVE CAMPAIGN · IN OFFICE"}
      dotColor={activeCampaign ? "#5BBF8A" : "#B5AC99"}
      search={{ placeholder: "Search constituents by name or phone…", value: filters.q, onChange: (v) => setParams({ q: v || null }) }}
      actions={canWrite && <button className="btn btn-primary" onClick={() => setModal({ kind: "add" })}>＋ Add Constituent</button>} />
  ) : (
    <AppHeader
      search={{ placeholder: "Search supporters by name or phone…", value: filters.q, onChange: (v) => setParams({ q: v || null }) }}
      actions={canWrite && <><button className="btn btn-secondary" onClick={() => setModal({ kind: "import" })}>↑ Import CSV</button><button className="btn btn-primary" onClick={() => setModal({ kind: "add" })}>＋ Add Contact</button></>} />
  );

  /* stats */
  const active = all.filter((c) => !c.deletedAt);
  const tally = (k: Consent) => active.filter((c) => c.consent === k).length;
  const stats = casework
    ? [
      { label: "Constituents", value: n(active.length), sub: "from casework intake", color: "var(--ink)" },
      { label: "SMS consent", value: n(tally("OPTED_IN")), sub: `${active.length ? Math.round((tally("OPTED_IN") / active.length) * 1000) / 10 : 0}% agreed to updates`, color: "var(--green-700)" },
      { label: "Not asked yet", value: n(tally("PENDING")), sub: "no SMS until they agree", color: "var(--amber)" },
      { label: "Withdrawn", value: n(tally("REVOKED") + tally("OPTED_OUT")), sub: "blocked from messaging", color: "var(--brick)" },
    ]
    : [
      { label: "Total Supporters", value: n(supStats.total), sub: `+${supStats.weekDelta} this week`, color: "var(--ink)" },
      { label: "Opted-in", value: n(supStats.optedIn), sub: `${supStats.total ? ((supStats.optedIn / supStats.total) * 100).toFixed(1) : "0"}% consented`, color: "var(--green-700)" },
      { label: "Pending consent", value: n(supStats.pending), sub: "awaiting reply", color: "var(--amber)" },
      { label: "Revoked", value: n(supStats.revoked), sub: "blocked from messaging", color: "var(--brick)" },
    ];

  const cols = bulkOn ? "40px 2fr 1.4fr 1.2fr 1fr" : "2fr 1.4fr 1.2fr 1fr";
  const filtered = filters.consent !== "all" || filters.q || filters.tag || filters.ward || filters.removed;
  const editing = modal?.kind === "edit" ? all.find((c) => c.id === modal.id) ?? null : null;

  return (
    <>
      {header}
      <Page max={1620} pad="22px 32px 40px">
        <div style={{ display: "grid", ...rg("repeat(4,1fr)", { md: "repeat(2,1fr)", sm: "repeat(2,1fr)" }), gap: 14 }}>
          {stats.map((st) => <StatTile key={st.label} label={st.label} value={st.value} sub={st.sub} color={st.color} />)}
        </div>

        {active.length === 0 && !filters.removed ? (
          <div className="card" style={{ marginTop: 20 }}>
            <EmptyState title={casework ? "No constituents yet" : "No supporters yet"}
              body={casework ? "Constituents are added when the office logs an issue, or you can add one now." : <>Import a CSV, add contacts by hand, or share the public sign-up form at <span className="mono">/join/{s.workspace.slug}</span>.</>}
              action={canWrite && <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>{!casework && <button className="btn btn-secondary" onClick={() => setModal({ kind: "import" })}>↑ Import CSV</button>}<button className="btn btn-primary" onClick={() => setModal({ kind: "add" })}>＋ Add contact</button></div>} />
          </div>
        ) : (
          <div style={{ display: "grid", ...rg("1.7fr 1fr", { lg: "1fr" }), gap: 22, alignItems: "start", marginTop: 20 }}>
            {/* LIST */}
            <section className="card" style={{ overflow: "visible" }} aria-label={casework ? "Constituents" : "Supporters"}>
              {pickedVisible.length > 0 && bulkOn ? (
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 18px", borderBottom: "1px solid var(--divider-head)", background: "var(--green-900)", color: "var(--cream-2)", borderRadius: "14px 14px 0 0", position: "relative" }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{pickedVisible.length} selected</span>
                  <div style={{ width: 1, height: 18, background: "rgba(255,255,255,.18)" }} />
                  {!casework && s.can("messages.send") && (
                    <button style={BULK_BTN} onClick={() => router.push(`${base}/messages?audience=selection:${pickedVisible.map((c) => c.id).join(",")}`)}>✉ Message</button>
                  )}
                  {canWrite && (
                    <span style={{ position: "relative" }}>
                      <button style={BULK_BTN} aria-expanded={tagMenu} onClick={() => setTagMenu(!tagMenu)}>＋ Tag</button>
                      {tagMenu && (
                        <Menu onClose={() => setTagMenu(false)} align="left" style={{ width: 240, color: "var(--ink)" }}>
                          <form onSubmit={(e) => { e.preventDefault(); applyTag(newTag); }} style={{ padding: 4 }}>
                            <input className="input" autoFocus aria-label="New tag" placeholder="New tag, e.g. boda_riders" value={newTag} onChange={(e) => setNewTag(e.target.value)} style={{ padding: "7px 10px", fontSize: 12.5 }} />
                            {newTag && <div className="mono" style={{ fontSize: 10.5, color: snakeTag(newTag) ? "var(--green-700)" : "var(--brick)", margin: "5px 2px" }}>{snakeTag(newTag) ? `↵ create “${snakeTag(newTag)}”` : "letters or digits only"}</div>}
                          </form>
                          <div style={{ maxHeight: 220, overflowY: "auto" }}>
                            {allTags.filter((t) => !newTag || t.includes(snakeTag(newTag))).map((t) => <MenuItem key={t} onClick={() => applyTag(t)}><span className="mono" style={{ fontSize: 12 }}>{t}</span></MenuItem>)}
                          </div>
                        </Menu>
                      )}
                    </span>
                  )}
                  {canExport && <button style={BULK_BTN} onClick={() => doExport(pickedVisible)}>↓ Export CSV</button>}
                  {canWrite && (
                    <button onClick={() => setModal({ kind: "delete", ids: pickedVisible.map((c) => c.id), initial: "remove" })}
                      style={{ ...BULK_BTN, background: "rgba(224,90,72,.2)", color: "#F4C4BB", border: "1px solid rgba(224,90,72,.4)" }}>🗑 Delete</button>
                  )}
                  <div style={{ flex: 1 }} />
                  <button onClick={() => setPicked(new Set())} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 12, color: "var(--hero-muted)" }}>Clear</button>
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 18px", borderBottom: "1px solid var(--divider-head)", flexWrap: "wrap" }}>
                  <span className="mono" style={{ fontSize: 10, color: "var(--faint)", letterSpacing: ".06em", marginRight: 2 }}>CONSENT</span>
                  {CONSENT_CHIPS.map(([k, l]) => (
                    <button key={k} className="chip chip-sm" aria-pressed={!filters.removed && filters.consent === k} onClick={() => setParams({ consent: k === "all" ? null : k, removed: null })}>
                      {l} <span className="mono" style={{ opacity: 0.6, fontSize: 10 }}>{counts[k]}</span>
                    </button>
                  ))}
                  <select aria-label="Filter by tag" value={filters.tag} onChange={(e) => setParams({ tag: e.target.value || null })} style={selectStyle(!!filters.tag)}>
                    <option value="">Tag: any</option>
                    {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select aria-label="Filter by ward" value={filters.ward} onChange={(e) => setParams({ ward: e.target.value || null })} style={selectStyle(!!filters.ward)}>
                    <option value="">Ward: any</option>
                    {wardsInList.map((w) => <option key={w} value={w}>{w}</option>)}
                  </select>
                  {(removedCount > 0 || filters.removed) && (
                    <button className="chip chip-sm" aria-pressed={filters.removed} onClick={() => setParams({ removed: filters.removed ? null : "1", consent: null })}>
                      Recently removed <span className="mono" style={{ opacity: 0.6, fontSize: 10 }}>{removedCount}</span>
                    </button>
                  )}
                  <div style={{ flex: 1 }} />
                  <span className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{n(visible.length)} shown</span>
                </div>
              )}

              <div className="thead" role="row" style={{ display: "grid", ...rg(cols, { sm: cols }), ...minw(560), alignItems: "center", padding: "11px 18px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}>
                {bulkOn && <div><Checkbox checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(visible.map((c) => c.id)))} label={`Select all ${visible.length} shown`} /></div>}
                <div>Contact</div><div>Phone</div><div>Ward</div><div>{filters.removed ? "Removed" : "Consent"}</div>
              </div>

              {visible.length === 0 ? (
                <EmptyState title={filters.removed ? "Nothing removed in the last 30 days" : "No contacts match these filters"}
                  action={filtered && <button className="btn btn-ghost" onClick={() => setParams({ consent: null, q: null, tag: null, ward: null, removed: null })}>Clear filters</button>} />
              ) : (
                visible.slice(0, limit).map((c) => {
                  const pal = consentPalette(c.consent);
                  const isSel = selected?.id === c.id;
                  return (
                    <div key={c.id} role="row" aria-selected={isSel} tabIndex={0} className={`row${isSel ? " row-selected" : ""}`}
                      onClick={() => { setParams({ selected: c.id }); setDetailOpen(true); }} onKeyDown={(e) => { if (e.key === "Enter") { setParams({ selected: c.id }); setDetailOpen(true); } }}
                      style={{ display: "grid", ...rg(cols, { sm: cols }), ...minw(560), alignItems: "center", padding: "12px 18px", borderBottom: "1px solid var(--divider)" }}>
                      {bulkOn && <div><Checkbox checked={picked.has(c.id)} onChange={() => toggle(c.id)} label={`Select ${fullName(c)}`} /></div>}
                      <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                        <Avatar text={initialsOf(c)} bg={pal.bg} fg={pal.fg} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{fullName(c)}</div>
                          <div className="mono" style={{ fontSize: 10.5, color: "var(--muted-deco)" }}>{c.tagline}</div>
                        </div>
                      </div>
                      <div className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>{s.phone(c.phone, resource)}</div>
                      <div style={{ fontSize: 12.5, color: c.ward ? "var(--muted)" : "var(--amber-text)" }}>{c.ward || "Unassigned"}</div>
                      <div>
                        {filters.removed ? (
                          canWrite && restorable(c, MOCK_NOW)
                            ? <button className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: 12 }} onClick={(e) => { e.stopPropagation(); restoreContacts(src, [c.id]); setToast({ msg: `${fullName(c)} restored` }); }}>↺ Restore</button>
                            : <span className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{rel(c.deletedAt!)} ago</span>
                        ) : <ConsentBadge c={c.consent} />}
                      </div>
                    </div>
                  );
                })
              )}
              {visible.length > limit && (
                <button onClick={() => setLimit(limit + PAGE)} style={{ display: "block", width: "100%", border: "none", background: "transparent", padding: 12, fontSize: 12, fontWeight: 600, color: "var(--green-700)", cursor: "pointer" }}>
                  Show {Math.min(PAGE, visible.length - limit)} more of {n(visible.length - limit)} →
                </button>
              )}
            </section>

            {/* DETAIL */}
            {selected ? (
              <>
              {detailOpen && <div className="r-detail-scrim" onClick={() => setDetailOpen(false)} />}
              <aside className="card r-detail" data-open={detailOpen} aria-label="Contact detail" style={{ overflow: "visible", position: "sticky", top: 96 }}>
                <button className="r-detail-close" aria-label="Close contact detail" onClick={() => setDetailOpen(false)}
                  style={{ position: "absolute", left: 12, top: 12, zIndex: 2, border: "none", background: "rgba(255,255,255,.14)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer", alignItems: "center", justifyContent: "center" }}>×</button>
                <div className="r-detail-head" style={{ background: "var(--green-900)", padding: "22px 22px 18px", color: "var(--cream-2)", borderRadius: "14px 14px 0 0", position: "relative" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
                    <Avatar text={initialsOf(selected)} bg="var(--brick)" fg="var(--cream-2)" size={52} radius={13} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="serif" style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.1 }}>{fullName(selected)}</div>
                      <div className="mono" style={{ fontSize: 11, color: "var(--hero-muted)", marginTop: 4 }}>{s.phone(selected.phone, resource)} · {selected.ward || "Unassigned"}</div>
                    </div>
                    {(canWrite || canErase) && !selected.deletedAt && (
                      <span style={{ position: "relative", alignSelf: "flex-start" }}>
                        <button aria-label="More actions" aria-expanded={rowMenu} onClick={() => setRowMenu(!rowMenu)} style={{ border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer", fontSize: 15 }}>⋯</button>
                        {rowMenu && (
                          <Menu onClose={() => setRowMenu(false)}>
                            {canWrite && <MenuItem onClick={() => { setRowMenu(false); setModal({ kind: "delete", ids: [selected.id], initial: "remove" }); }}>Remove · recoverable 30 days</MenuItem>}
                            {canErase && <MenuItem danger onClick={() => { setRowMenu(false); setModal({ kind: "delete", ids: [selected.id], initial: "erase" }); }}>Erase (DPA request)</MenuItem>}
                          </Menu>
                        )}
                      </span>
                    )}
                  </div>
                  {selected.deletedAt ? (
                    <div style={{ marginTop: 15, display: "flex", gap: 8, alignItems: "center", fontSize: 12, color: "var(--hero-muted)" }}>
                      Removed {rel(selected.deletedAt)} ago.
                      {canWrite && restorable(selected, MOCK_NOW) && <button className="btn" onClick={() => restoreContacts(src, [selected.id])} style={{ background: "var(--cream-2)", color: "var(--green-900)", padding: "7px 12px", fontSize: 12.5 }}>↺ Restore</button>}
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 7, marginTop: 15 }}>
                      {casework ? (
                        s.can("crm.read") && <Link href={`${base}/crm`} className="btn" style={{ flex: 1, justifyContent: "center", background: "var(--cream-2)", color: "var(--green-900)", fontSize: 12.5, padding: 9, borderRadius: 8 }}>Open casework →</Link>
                      ) : s.can("messages.send") && (
                        selected.consent === "OPTED_IN"
                          ? <Link href={`${base}/messages?audience=contact:${selected.id}`} className="btn" style={{ flex: 1, justifyContent: "center", background: "var(--cream-2)", color: "var(--green-900)", fontSize: 12.5, padding: 9, borderRadius: 8 }}>✉ Message</Link>
                          : <button className="btn" disabled title="Only opted-in contacts can be messaged" style={{ flex: 1, justifyContent: "center", fontSize: 12, padding: 9, borderRadius: 8 }}>✉ {selected.consent === "PENDING" ? "Awaiting consent" : "Not messageable"}</button>
                      )}
                      {canWrite && <button className="btn" onClick={() => setModal({ kind: "edit", id: selected.id })} style={{ flex: 1, justifyContent: "center", border: "1px solid rgba(242,235,220,.3)", background: "transparent", color: "var(--cream-2)", fontSize: 12.5, padding: 9, borderRadius: 8 }}>Edit</button>}
                    </div>
                  )}
                </div>

                <div style={{ padding: "18px 22px" }}>
                  <div className="eyebrow-lg" style={{ marginBottom: 11 }}>{casework ? "Casework SMS consent" : "DPA Consent Profile"}</div>
                  {selected.telcoBlocked && <Note tone="red" icon="⛔" style={{ marginBottom: 10 }}>Blocked at network: this number sent STOP to the operator (*456*9*5#). The telco drops our messages until they unblock.</Note>}
                  {(() => {
                    const cm = CONSENT_CARD[selected.consent];
                    return (
                      <div style={{ border: `1px solid ${cm.border}`, background: cm.bg, borderRadius: 11, padding: "14px 15px" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: cm.fg }}>{cm.status}</span>
                          <span style={{ fontSize: 18, color: cm.fg }} aria-hidden>{cm.icon}</span>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 12, fontSize: 12 }}>
                          <Row k="Channel" v={selected.channel} />
                          <Row k="Date" v={<span className="mono" style={{ fontSize: 11 }}>{selected.date}</span>} />
                          <Row k="Source" v={selected.source} />
                        </div>
                      </div>
                    );
                  })()}

                  <div className="eyebrow-lg" style={{ margin: "18px 0 10px" }}>Tags</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {selected.tags.length === 0 && <span style={{ fontSize: 12, color: "var(--faint)" }}>No tags</span>}
                    {selected.tags.map((t) => (
                      <span key={t} className="mono" style={{ background: "var(--cream)", color: "var(--muted)", border: "1px solid #E8E0CF", borderRadius: 6, padding: "5px 10px", fontSize: 11, display: "inline-flex", gap: 6, alignItems: "center" }}>
                        {t}
                        {canWrite && !selected.deletedAt && <button aria-label={`Remove tag ${t}`} onClick={() => untagContact(src, selected.id, t)} style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: "var(--fainter-deco)", fontSize: 12 }}>×</button>}
                      </span>
                    ))}
                  </div>

                  <div className="eyebrow-lg" style={{ margin: "18px 0 10px" }}>Activity</div>
                  <div>
                    {selected.activity.map((a, i) => (
                      <div key={i} style={{ display: "flex", gap: 11, padding: "9px 0", borderBottom: "1px solid var(--divider)" }}>
                        <div style={{ width: 7, height: 7, borderRadius: "50%", background: a.dot, marginTop: 5, flexShrink: 0 }} />
                        <div style={{ flex: 1 }}><div style={{ fontSize: 12.5 }}>{a.text}</div><div className="mono" style={{ fontSize: 10, color: "var(--muted-deco)", marginTop: 1 }}>{a.when}</div></div>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
              </>
            ) : <div />}
          </div>
        )}
      </Page>

      {(modal?.kind === "add" || modal?.kind === "edit") && (
        <ContactModal src={src} mode={mode} editing={editing} onClose={() => setModal(null)}
          onSaved={({ id, created }) => { setModal(null); if (created) setParams({ selected: id, consent: null, removed: null, q: null }); setToast({ msg: created ? "Contact added" : "Changes saved" }); }}
          onOpenExisting={(id) => { setModal(null); setParams({ selected: id, consent: null, removed: null, q: null, tag: null, ward: null }); }} />
      )}
      {modal?.kind === "import" && (
        <ImportWizard src={src} mode={mode} onClose={() => setModal(null)} onImported={(count) => setToast({ msg: `${n(count)} contacts imported as PENDING` })} />
      )}
      {modal?.kind === "delete" && (
        <DeleteModal count={modal.ids.length} name={modal.ids.length === 1 ? fullName(all.find((c) => c.id === modal.ids[0]) ?? { first: "", last: "" }) : undefined}
          initial={modal.initial} canRemove={canWrite} canErase={canErase} onClose={() => setModal(null)}
          onRemove={() => doRemove(modal.ids)} onErase={() => doErase(modal.ids)} />
      )}
      <Toast msg={toast?.msg ?? null} ms={toast?.ms} action={toast?.action} onDone={() => setToast(null)} />
    </>
  );
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "var(--faint)" }}>{k}</span><span style={{ fontWeight: 600 }}>{v}</span></div>;
}

function selectStyle(on: boolean) {
  return {
    border: `1px solid ${on ? "var(--green-900)" : "var(--border-warm)"}`, background: on ? "var(--green-900)" : "var(--card)", color: on ? "var(--cream-2)" : "var(--muted)",
    borderRadius: 7, padding: "6px 8px", fontSize: 12, fontWeight: on ? 600 : 500, fontFamily: "var(--font-sans)", cursor: "pointer",
  } as const;
}

