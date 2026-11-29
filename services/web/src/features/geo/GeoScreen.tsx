"use client";
import { cols as rg } from "@sauti/ui";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AppHeader } from "@/components/shell";
import { Toast } from "@/components/ui";
import { BAND_COLORS, LAYERS, wardStatus, type Layer } from "@/lib/geo";
import { MONTHS, n, rel } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Ward } from "@/mocks/fixtures";
import { useStore, type State } from "@/mocks/store";
import { HexMap } from "./HexMap";
import { LEVEL_LABEL, place, sizeFor, slug, unitsFor, type Placed } from "./layout";
import { evaluate, layerLabel, legendFor, openIssuesByWard, overlayFor, type Evaluated, type MapLayer } from "./layers";
import { levelsFor, resolveView, scopeWard, toCsv } from "./scope";
import { byLowestReach, reachTone, stationsFor } from "./stations";
import { useUrlState } from "./useParams";

const CAMPAIGN_LAYERS: Layer[] = ["coverage", "sms", "fieldops", "volunteers", "events"];
const RANGES = ["7d", "30d", "Campaign", "Custom"] as const;

export function GeoScreen() {
  const s = useSession();
  const ws = s.workspace;
  const url = useUrlState();
  const office = ws.kind === "OFFICE";
  const issues = useStore((st) => st.issues);
  const fieldLogs = useStore((st) => st.fieldLogs);
  const events = useStore((st) => st.events);
  const workspaces = useStore((st) => st.workspaces);
  // ward metrics of the ACTIVE workspace (an MCA campaign has data for its one ward; a new one has none)
  const WARDS = useStore((st) => st.profile.wards);
  const [table, setTable] = useState(false);
  const [range, setRange] = useState<(typeof RANGES)[number]>("Campaign");
  const [toast, setToast] = useState<string | null>(null);

  const layers: MapLayer[] = office ? ["issues"] : CAMPAIGN_LAYERS;
  const rawLayer = url.get("layer") as MapLayer | null;
  const layer: MapLayer = rawLayer && layers.includes(rawLayer) ? rawLayer : layers[0]!;
  const view = resolveView(ws, { level: url.get("level"), parent: url.get("parent"), unit: url.get("unit") });
  const levels = levelsFor(ws.scopeLevel);
  const scopeUnit = scopeWard(ws);
  const mcaWard = scopeUnit ? WARDS.find((w) => w.id === scopeUnit.id) ?? scopeUnit : undefined;
  const areaName = ws.area.replace(/\s+County$/i, "");

  const openByWard = useMemo(() => openIssuesByWard(issues), [issues]);
  const size = sizeFor(view.level, view.parent);
  // 30-1,450 units: cheap to recompute; the React Compiler memoises this component.
  const { placed, labels, viewBox } = place(unitsFor(view.level, view.parent, WARDS, areaName), size, view.level);
  const values = new Map(placed.map((u) => [u.id, evaluate(layer, u, { wards: WARDS, openByWard })]));

  const selWard: Ward = WARDS.find((w) => w.id === view.unit) ?? WARDS.find((w) => view.unit.startsWith("st_" + w.id.slice(3) + "_")) ?? WARDS[0]!;
  const selectedId = view.level === "ward" ? selWard.id : view.level === "constituency" ? "cn_" + slug(selWard.constituency) : view.level === "county" ? "county" : view.unit.startsWith("st_") ? view.unit : null;

  const activate = (u: Placed) => {
    if (u.kind === "county") url.set({ level: "constituency", parent: null });
    else if (u.kind === "constituency") {
      const keep = selWard.constituency === u.name ? selWard.id : WARDS.find((w) => w.constituency === u.name)!.id;
      url.set({ level: "ward", parent: u.name, unit: keep });
    } else url.set({ unit: u.id });
  };

  const describe = (u: Placed, v: Evaluated) => {
    const what = u.kind === "county" || u.kind === "constituency" ? `${u.name}, ${layerLabel(layer)} ${v.display}. Press Enter to zoom in` : `${u.name}${u.kind === "ward" ? ` · ${u.constituency}` : ""}, ${layerLabel(layer)} ${v.display}`;
    return v.band === null ? `${u.name}, no data` : what;
  };

  const legend = legendFor(layer);
  const overlay = overlayFor(layer, mcaWard ? [mcaWard] : WARDS, openByWard);

  const rows = placed.map((u) => {
    const v = values.get(u.id)!;
    const numeric = layer === "issues" ? Number(v.display) || 0 : LAYERS[layer].value(u.metrics);
    return { u, v, numeric, status: v.band === null ? "No data" : legend.labels[v.band]! };
  });

  const doExport = () => {
    const csv = toCsv(rows.map((r) => ({ unit: r.u.name, constituency: r.u.constituency, value: r.v.display, status: r.status })), layerLabel(layer));
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `${ws.slug}-${view.level}-${layer}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch { /* download blocked: the toast still confirms the export job */ }
    setToast(`Exported ${view.level}-level ${layer} data to CSV`);
  };

  const hasCampaign = workspaces.some((w) => w.accountId === ws.accountId && w.kind === "CAMPAIGN" && w.status === "ACTIVE");
  const header = office
    ? { title: `${ws.officeTitle} ${ws.candidateName} — ${ws.area}`, subtitle: hasCampaign ? "IN OFFICE · CAMPAIGN ACTIVE" : "OFF-CYCLE · NO ACTIVE CAMPAIGN · IN OFFICE", dotColor: hasCampaign ? "#5BBF8A" : "#B5AC99", tabs: false }
    : {};

  const crumbs: { label: string; onClick?: () => void; current: boolean }[] = mcaWard
    ? [{ label: `${mcaWard.name} Ward`, onClick: () => url.set({ level: "ward" }), current: view.level === "ward" }, { label: "Polling stations", onClick: () => url.set({ level: "station" }), current: view.level === "station" }]
    : [
        { label: `${ws.area}`, onClick: () => url.set({ level: "county", parent: null }), current: view.level === "county" },
        ...(view.level === "county" ? [] : view.parent
          ? [{ label: "Constituencies", onClick: () => url.set({ level: "constituency", parent: null }), current: false }, { label: view.parent, current: true }]
          : [{ label: view.level === "constituency" ? "Constituencies" : "All Wards", current: true }]),
      ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", minHeight: 640 }}>
      <AppHeader {...header}
        actions={<>
          <div role="group" aria-label="Zoom level" style={{ display: "flex", gap: 4, background: "var(--cream)", padding: 4, borderRadius: 9 }}>
            {levels.map((l) => (
              <button key={l} aria-pressed={view.level === l} onClick={() => url.set({ level: l, parent: null })}
                style={{ border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: 6, fontSize: 12, fontFamily: "var(--font-sans)", background: view.level === l ? "var(--card)" : "transparent", color: view.level === l ? "var(--green-900)" : "var(--faint)", fontWeight: view.level === l ? 600 : 400, boxShadow: view.level === l ? "var(--shadow-seg)" : "none" }}>
                {LEVEL_LABEL[l]}
              </button>
            ))}
          </div>
          {s.can("geo.export") && <button className="btn btn-secondary" onClick={doExport}>↓ Export</button>}
        </>} />

      <div style={{ flex: 1, display: "grid", ...rg("minmax(0,1fr) 372px", { lg: "1fr" }), minHeight: 0 }}>
        {/* MAP */}
        <section aria-label="Map" className="geo-map" style={{ position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", background: "radial-gradient(circle at 40% 30%, #0C4730, #08321F)" }}>
          {/* toolbar + breadcrumb sit in normal flow so they stack instead of overlapping when the chips wrap (< 1280 px) */}
          <div style={{ position: "relative", padding: "20px 24px 0", display: "flex", alignItems: "center", gap: 8, zIndex: 5, flexWrap: "wrap" }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "#7FA890", marginRight: 4 }}>Layer</div>
            <div role="group" aria-label="Map layer" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {layers.map((l) => (
                <DarkChip key={l} on={layer === l} onClick={() => url.set({ layer: l === layers[0] ? null : l })}>{layerLabel(l)}</DarkChip>
              ))}
            </div>
            <div style={{ flex: 1 }} />
            <div role="group" aria-label="Date range" style={{ display: "flex", gap: 2, background: "rgba(255,255,255,.06)", borderRadius: 8, padding: 3 }}>
              {RANGES.map((r) => (
                <button key={r} aria-pressed={range === r} onClick={() => setRange(r)} className="mono"
                  style={{ border: "none", cursor: "pointer", padding: "5px 9px", borderRadius: 6, fontSize: 10.5, background: range === r ? "rgba(242,235,220,.16)" : "transparent", color: range === r ? "#F2EBDC" : "#9DB3A4", fontWeight: range === r ? 600 : 400 }}>{r}</button>
              ))}
            </div>
            <DarkChip on={table} onClick={() => setTable(!table)}>{table ? "Map view" : "Table view"}</DarkChip>
          </div>
          {range === "Custom" && (
            <div style={{ position: "absolute", top: 58, right: 24, zIndex: 6, display: "flex", gap: 6, alignItems: "center", background: "rgba(8,38,24,.85)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 9, padding: "7px 10px", color: "#C7D2C9", fontSize: 11 }}>
              <input type="date" aria-label="From" defaultValue="2026-06-01" max="2026-06-28" style={dateInput} /> → <input type="date" aria-label="To" defaultValue="2026-06-28" max="2026-06-28" style={dateInput} />
            </div>
          )}

          <nav aria-label="Breadcrumb" className="mono" style={{ position: "relative", padding: "12px 24px 0", display: "flex", alignItems: "center", gap: 7, zIndex: 5, fontSize: 11, color: "#C7D2C9", flexWrap: "wrap" }}>
            {crumbs.map((c, i) => (
              <span key={c.label} style={{ display: "flex", gap: 7 }}>
                {c.onClick && !c.current
                  ? <button onClick={c.onClick} className="mono" style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: "#7FA890", fontSize: 11 }}>{c.label}</button>
                  : <span aria-current={c.current ? "page" : undefined} style={{ color: "#F2EBDC", fontWeight: 600 }}>{c.label}</span>}
                {i < crumbs.length - 1 && <span aria-hidden style={{ color: "#4E6B5A" }}>›</span>}
              </span>
            ))}
          </nav>

          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px 32px 84px", minHeight: 0 }}>
            {table ? (
              <GeoTable rows={rows} layer={layer} selectedId={selectedId} onActivate={activate} />
            ) : (
              <HexMap placed={placed} labels={labels} viewBox={viewBox} size={size} values={values} selectedId={selectedId} focusId={selectedId} onActivate={activate} describe={describe} />
            )}
          </div>

          <div style={{ position: "absolute", bottom: 20, left: 24, display: "flex", alignItems: "center", gap: 16, background: "rgba(8,38,24,.7)", backdropFilter: "blur(6px)", border: "1px solid rgba(255,255,255,.08)", borderRadius: 10, padding: "11px 16px", zIndex: 5, flexWrap: "wrap", maxWidth: "calc(100% - 220px)" }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "#9DB3A4" }}>{legend.title}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 13, fontSize: 11, color: "#C7D2C9", flexWrap: "wrap" }}>
              {legend.labels.map((l, i) => (
                <span key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: BAND_COLORS[i] }} />{l}</span>
              ))}
            </div>
          </div>
          <div style={{ position: "absolute", bottom: 20, right: 24, background: "rgba(8,38,24,.7)", backdropFilter: "blur(6px)", border: "1px solid rgba(255,255,255,.08)", borderRadius: 10, padding: "11px 16px", zIndex: 5, textAlign: "right" }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "#9DB3A4" }}>{overlay.label}</div>
            <div style={{ fontWeight: 700, fontSize: 22, color: "#F2EBDC", marginTop: 3 }}>{overlay.value}</div>
          </div>
        </section>

        <DetailPanel ward={selWard} stationId={view.unit.startsWith("st_") ? view.unit : null} office={office}
          fieldLogs={fieldLogs} events={events} issues={issues} base={`/w/${ws.slug}`} canMessage={!office && s.can("messages.send")}
          onStation={(id) => url.set({ level: "station", parent: null, unit: id })} canStations={levels.includes("station")} />
      </div>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}

const dateInput = { background: "transparent", border: "1px solid rgba(255,255,255,.15)", borderRadius: 6, color: "#F2EBDC", padding: "3px 6px", fontFamily: "var(--font-mono)", fontSize: 11, colorScheme: "dark" } as const;

function DarkChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button aria-pressed={on} onClick={onClick}
      style={{ border: "none", cursor: "pointer", padding: "6px 12px", borderRadius: 7, fontSize: 12, fontFamily: "var(--font-sans)", transition: "all .12s ease", background: on ? "#F2EBDC" : "rgba(255,255,255,.08)", color: on ? "var(--green-900)" : "#9DB3A4", fontWeight: on ? 600 : 400 }}>
      {children}
    </button>
  );
}

type Row = { u: Placed; v: Evaluated; numeric: number; status: string };
function GeoTable({ rows, layer, selectedId, onActivate }: { rows: Row[]; layer: MapLayer; selectedId: string | null; onActivate: (u: Placed) => void }) {
  const [sort, setSort] = useState<{ key: "unit" | "value" | "status"; dir: 1 | -1 }>({ key: "value", dir: 1 });
  const sorted = [...rows].sort((a, b) => {
    const c = sort.key === "unit" ? a.u.name.localeCompare(b.u.name) : sort.key === "value" ? a.numeric - b.numeric : (a.v.band ?? 9) - (b.v.band ?? 9);
    return c * sort.dir;
  });
  const th = (key: typeof sort.key, label: string, align: "left" | "right" = "left") => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"} style={{ textAlign: align, padding: "10px 14px", borderBottom: "1px solid var(--divider-head)" }}>
      <button onClick={() => setSort({ key, dir: sort.key === key ? (sort.dir === 1 ? -1 : 1) : 1 })} className="thead" style={{ border: "none", background: "none", cursor: "pointer", padding: 0 }}>
        {label} {sort.key === key ? (sort.dir === 1 ? "↑" : "↓") : ""}
      </button>
    </th>
  );
  return (
    <div className="card" style={{ width: "100%", maxWidth: 720, maxHeight: "100%", overflowY: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <caption className="sr-only" style={{ position: "absolute", left: -9999 }}>{layerLabel(layer)} by unit</caption>
        <thead style={{ position: "sticky", top: 0, background: "var(--card)" }}><tr>{th("unit", "Unit")}{th("value", layerLabel(layer), "right")}{th("status", "Status")}</tr></thead>
        <tbody>
          {sorted.map(({ u, v, status }) => (
            <tr key={u.id} className={`row${u.id === selectedId ? " row-selected" : ""}`} onClick={() => onActivate(u)}>
              <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--divider)" }}>
                <button onClick={(e) => { e.stopPropagation(); onActivate(u); }} style={{ border: "none", background: "none", padding: 0, cursor: "pointer", fontWeight: 600, fontSize: 13, color: "var(--ink)", fontFamily: "var(--font-sans)", textAlign: "left" }}>{u.name}</button>
                {u.kind === "ward" && <div className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{u.constituency}</div>}
              </td>
              <td className="mono" style={{ padding: "10px 14px", textAlign: "right", borderBottom: "1px solid var(--divider)", fontWeight: 600 }}>{v.display}</td>
              <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--divider)" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, color: "var(--muted)" }}><span style={{ width: 10, height: 10, borderRadius: 3, background: v.fill }} />{status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DetailPanel({ ward: w, stationId, office, fieldLogs, events, issues, base, canMessage, onStation, canStations }: {
  ward: Ward; stationId: string | null; office: boolean; base: string; canMessage: boolean; canStations: boolean;
  fieldLogs: State["fieldLogs"]; events: State["events"]; issues: State["issues"];
  onStation: (id: string) => void;
}) {
  const [allStations, setAllStations] = useState(false);
  const status = wardStatus(w);
  const stations = byLowestReach(stationsFor(w));
  const shown = allStations || stationId ? stations : stations.slice(0, 4);
  const logs = fieldLogs.filter((f) => f.detail.startsWith(w.name + " ·")).slice(0, 4);
  const evs = events.filter((e) => e.ward === w.name);
  const open = issues.filter((i) => i.ward === w.name && i.status !== "RESOLVED");
  const section = { padding: "18px 22px", borderBottom: "1px solid var(--divider-head)" } as const;

  return (
    <aside aria-label={`${w.name} ward detail`} style={{ background: "var(--card)", borderLeft: "1px solid var(--border)", display: "flex", flexDirection: "column", overflowY: "auto", minHeight: 0 }}>
      <div style={{ padding: "22px 22px 18px", borderBottom: "1px solid var(--divider-head)" }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--brick)" }}>{w.constituency}</div>
        <h2 className="serif" style={{ fontWeight: 700, fontSize: 24, margin: "5px 0 0", letterSpacing: "-.01em" }}>{w.name} Ward</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
          <span className={`badge ${status.cls}`}>{status.label}</span>
          <span className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{w.stations} polling stations</span>
        </div>
      </div>

      <div style={{ ...section, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Metric label={office ? "Constituents" : "Contacts"} value={n(w.contacts)} />
        <Metric label="Volunteers" value={String(w.volunteers)} />
        <Metric label="SMS delivery" value={`${w.sms}%`} color="var(--green-700)" />
        <Metric label={office ? "Open issues" : "Coverage"} value={office ? String(open.length) : `${w.coverage}%`} color={office && open.length ? "var(--brick)" : undefined} />
      </div>

      {office && (
        <div style={section}>
          <div className="eyebrow-lg" style={{ marginBottom: 12 }}>Open issues</div>
          {open.length === 0 && <div style={{ fontSize: 12.5, color: "var(--faint)" }}>No open issues in this ward.</div>}
          {open.map((i) => (
            <Link key={i.id} href={`${base}/crm?issue=${i.id}`} className="row" style={{ display: "flex", gap: 10, padding: "9px 0", borderBottom: "1px solid var(--divider)", textDecoration: "none", color: "var(--ink)" }}>
              <span className="mono" style={{ fontSize: 10.5, color: "var(--faint)", width: 38 }}>#{i.id}</span>
              <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600 }}>{i.title}</span>
              <span className={`badge ${i.priority === "HIGH" ? "b-red" : "b-amber"}`}>{i.priority}</span>
            </Link>
          ))}
        </div>
      )}

      <div style={section}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div className="eyebrow-lg">Polling stations</div>
          <span className="mono" style={{ fontSize: 10, color: "var(--green-700)", background: "var(--green-tint)", borderRadius: 20, padding: "2px 9px" }}>{w.stations} total</span>
        </div>
        {shown.map((ps) => {
          const t = reachTone(ps.reach);
          const sel = ps.id === stationId;
          const body = (
            <>
              <div className="mono" style={{ width: 30, height: 30, borderRadius: 8, background: t.bg, color: t.fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 600, flexShrink: 0 }}>{ps.code}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ps.name}</div>
                <div className="mono" style={{ fontSize: 10, color: "var(--faint)" }}>{n(ps.voters)} reg. voters</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: t.color }}>{ps.reach}%</div>
                <div className="mono" style={{ fontSize: 9, color: "var(--faint)", letterSpacing: ".04em" }}>REACH</div>
              </div>
            </>
          );
          const style = { display: "flex", alignItems: "center", gap: 11, padding: "10px 12px", border: `1px solid ${sel ? "var(--green-700)" : "var(--divider-head)"}`, borderRadius: 10, marginBottom: 8, background: sel ? "var(--green-wash)" : "var(--input)", width: "100%", textAlign: "left" as const, fontFamily: "var(--font-sans)", color: "var(--ink)" };
          return canStations
            ? <button key={ps.id} onClick={() => onStation(ps.id)} aria-pressed={sel} style={{ ...style, cursor: "pointer" }}>{body}</button>
            : <div key={ps.id} style={style}>{body}</div>;
        })}
        {stations.length > 4 && !stationId && (
          <button onClick={() => setAllStations(!allStations)} className="mono" style={{ display: "block", width: "100%", border: "none", background: "none", cursor: "pointer", fontSize: 10.5, color: "var(--green-700)", textAlign: "center", marginTop: 4 }}>
            {allStations ? "Show fewer" : `+ ${stations.length - 4} more stations`}
          </button>
        )}
        {stations.length <= 4 && <div className="mono" style={{ fontSize: 10.5, color: "var(--faint)", textAlign: "center", marginTop: 4 }}>All stations shown</div>}
      </div>

      <div style={section}>
        <div className="eyebrow-lg" style={{ marginBottom: 12 }}>Recent field logs</div>
        {logs.length === 0 && <div style={{ fontSize: 12.5, color: "var(--faint)" }}>No field logs from this ward yet.</div>}
        {logs.map((f) => (
          <div key={f.id} style={{ display: "flex", gap: 11, padding: "9px 0", borderBottom: "1px solid var(--divider)" }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: f.type === "Incident" ? "var(--brick)" : /Neutral/.test(f.detail) ? "var(--amber)" : "var(--green-700)", marginTop: 5, flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12.5 }}><strong>{f.name}</strong> · {f.type.toLowerCase()} · {f.detail.slice(w.name.length + 3)}</div>
              <div className="mono" style={{ fontSize: 10, color: "var(--faint)", marginTop: 1 }}>{rel(f.at)} ago · {f.channel === "WHATSAPP" ? "WhatsApp" : "USSD"}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ padding: "18px 22px" }}>
        <div className="eyebrow-lg" style={{ marginBottom: 12 }}>Events</div>
        {evs.length === 0 && <div style={{ fontSize: 12.5, color: "var(--faint)" }}>No events planned in this ward.</div>}
        {evs.map((e) => {
          const [, mm, dd] = e.date.split("-");
          const attended = e.attendance !== undefined;
          const rate = Math.round(((attended ? e.attendance! : e.rsvp) / Math.max(1, e.expected)) * 100);
          const cls = rate >= 90 ? "b-green" : rate >= 60 ? "b-amber" : "b-red";
          return (
            <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--divider)" }}>
              <div style={{ width: 36, textAlign: "center", flexShrink: 0 }}>
                <div className="mono" style={{ fontSize: 9, color: "var(--brick)" }}>{MONTHS[Number(mm) - 1]}</div>
                <div className="serif" style={{ fontWeight: 700, fontSize: 18, lineHeight: 1 }}>{dd}</div>
              </div>
              <div style={{ flex: 1 }}>
                <Link href={`${base}/events?event=${e.id}`} style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", textDecoration: "none" }}>{e.title}</Link>
                <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 1 }}>{e.type} · {e.time} · {n(e.expected)} expected</div>
              </div>
              <span className={`badge ${cls}`} title={attended ? "Attendance rate" : "RSVP fill (event not yet held)"}>{attended ? `${rate}% attended` : `RSVP ${rate}%`}</span>
            </div>
          );
        })}
        {canMessage && (
          <Link href={`${base}/messages?ward=${encodeURIComponent(w.name)}`} className="btn" style={{ width: "100%", marginTop: 14, justifyContent: "center", background: "var(--green-900)", color: "var(--cream-2)", fontSize: 12.5, padding: 11, borderRadius: 9 }}>Message this ward →</Link>
        )}
      </div>
    </aside>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ background: "var(--input)", border: "1px solid var(--divider-head)", borderRadius: 11, padding: "13px 14px" }}>
      <div className="mono" style={{ fontSize: 9, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--faint)" }}>{label}</div>
      <div style={{ fontWeight: 700, fontSize: 22, marginTop: 5, color: color ?? "var(--ink)" }}>{value}</div>
    </div>
  );
}

