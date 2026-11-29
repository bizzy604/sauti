"use client";
import { cols as rg, minw } from "@sauti/ui";
import { useState } from "react";
import { Menu, MenuItem } from "@/components/ui";
import { useSession } from "@/lib/session";
import { CAT_META, type IssueStatus } from "@/mocks/fixtures";
import { ASSIGNEE_COLORS, CATS, CAT_DAYS, STATS_BASE, STATUSES, assigneeInitials, crmStats, openStatusDonut, statusLabel, type CrmIssue } from "@/features/crm/model";
import { moveIssue } from "@/features/crm/actions";

type OpenStatus = Exclude<IssueStatus, "RESOLVED">;
const PRIORITY: Record<CrmIssue["priority"], string> = { HIGH: "b-red", MEDIUM: "b-amber", LOW: "b-grey" };

/** Kanban (03 §9.9). Drag between columns, or use the keyboard "Move to…" menu. Dropping on Resolved opens the resolve modal. */
export function Board({ issues, selectedId, onSelect, onAdd, onResolve }: { issues: CrmIssue[]; selectedId?: string; onSelect: (id: string) => void; onAdd: (s: OpenStatus) => void; onResolve: (id: string) => void }) {
  const s = useSession();
  const write = s.can("crm.write");
  const [over, setOver] = useState<IssueStatus | null>(null);

  const moveTo = (id: string, to: IssueStatus) => {
    const cur = issues.find((i) => i.id === id);
    if (!cur || cur.status === to || cur.status === "RESOLVED") return;
    if (to === "RESOLVED") onResolve(id); else moveIssue(id, to);
  };

  return (
    <div style={{ display: "grid", ...rg("repeat(4, minmax(0, 1fr))", { lg: "repeat(2, minmax(0, 1fr))", sm: "1fr" }), gap: 18, alignItems: "start" }}>
      {STATUSES.map((col) => {
        const cards = issues.filter((i) => i.status === col.key);
        return (
          <section key={col.key} aria-label={`${col.title} column`}
            onDragOver={(e) => { if (write) { e.preventDefault(); setOver(col.key); } }}
            onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/issue"); if (id) moveTo(id, col.key); }}
            style={{ display: "flex", flexDirection: "column", gap: 12, minHeight: 120, borderRadius: 12, padding: 4, margin: -4, background: over === col.key ? "var(--green-wash)" : "transparent", outline: over === col.key ? "2px dashed var(--green-tint-border)" : "none" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 4px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: col.dot }} />
                <span className="mono" style={{ fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--muted)", fontWeight: 600 }}>{col.title}</span>
              </div>
              <span className="mono" style={{ fontSize: 11, color: "var(--muted-deco)", background: "var(--neutral-chip)", borderRadius: 20, padding: "2px 9px" }}>{cards.length}</span>
            </div>
            {cards.map((i) => <IssueCard key={i.id} issue={i} selected={i.id === selectedId} draggable={write && i.status !== "RESOLVED"} onSelect={() => onSelect(i.id)} onMove={(to) => moveTo(i.id, to)} />)}
            {write && col.key !== "RESOLVED" && (
              <button onClick={() => onAdd(col.key as OpenStatus)} style={{ border: "1px dashed var(--border-btn)", borderRadius: 11, padding: 11, textAlign: "center", fontSize: 12, color: "var(--muted-deco)", cursor: "pointer", background: "transparent", fontFamily: "var(--font-sans)" }}>＋ Add issue</button>
            )}
          </section>
        );
      })}
    </div>
  );
}

function IssueCard({ issue: i, selected, draggable, onSelect, onMove }: { issue: CrmIssue; selected: boolean; draggable: boolean; onSelect: () => void; onMove: (to: IssueStatus) => void }) {
  const [menu, setMenu] = useState(false);
  const meta = CAT_META[i.cat];
  const [avBg, avFg] = ASSIGNEE_COLORS[i.assignee] ?? ["#E6EEF5", "#2A6F9E"];
  return (
    <div role="button" tabIndex={0} aria-label={`#${i.id} ${i.title}`} aria-current={selected || undefined} draggable={draggable}
      onDragStart={(e) => { e.dataTransfer.setData("text/issue", i.id); e.dataTransfer.effectAllowed = "move"; }}
      onClick={onSelect} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onSelect(); }}
      style={{ position: "relative", background: "var(--card)", borderTop: `1px solid ${selected ? "var(--green-900)" : "var(--border)"}`, borderRight: `1px solid ${selected ? "var(--green-900)" : "var(--border)"}`, borderBottom: `1px solid ${selected ? "var(--green-900)" : "var(--border)"}`, borderLeft: `3px solid ${meta.color}`, borderRadius: 11, padding: "14px 15px", cursor: draggable ? "grab" : "pointer", boxShadow: selected ? "0 0 0 2px rgba(10,63,42,.1)" : "none" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9, gap: 6 }}>
        <span className="mono" style={{ fontSize: 9, letterSpacing: ".08em", fontWeight: 600, color: meta.color === "#C98A2E" ? "var(--amber-text)" : meta.color === "#B8742A" ? "var(--bronze-text)" : meta.color }}>{meta.label.toUpperCase()}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span className={`badge ${PRIORITY[i.priority]}`} style={{ fontSize: 8.5, padding: "2px 7px" }}>{i.priority}</span>
          {draggable && (
            <span style={{ position: "relative" }} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <button aria-label={`Move issue ${i.id} to…`} aria-haspopup="menu" aria-expanded={menu} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}
                style={{ border: "none", background: "transparent", color: "var(--faint)", cursor: "pointer", fontSize: 14, lineHeight: 1, padding: "0 2px" }}>⋯</button>
              {menu && (
                <Menu onClose={() => setMenu(false)}>
                  <div className="eyebrow" style={{ padding: "6px 10px" }}>Move to…</div>
                  {STATUSES.filter((st) => st.key !== i.status).map((st) => (
                    <MenuItem key={st.key} onClick={() => { setMenu(false); onMove(st.key); }}>{st.title}{st.key === "RESOLVED" ? " (opens resolve)" : ""}</MenuItem>
                  ))}
                </Menu>
              )}
            </span>
          )}
        </span>
      </div>
      <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35 }}>{i.title}</div>
      <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 6 }}><span aria-hidden className="mono" style={{ fontSize: 10 }}>📍 </span>{i.ward}</div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingTop: 11, borderTop: "1px solid var(--divider)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
          <span style={{ width: 22, height: 22, borderRadius: 6, background: avBg, color: avFg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 9, flexShrink: 0 }}>{assigneeInitials(i.assignee)}</span>
          <span style={{ fontSize: 11, color: "var(--muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{i.assignee}</span>
        </div>
        <span className="mono" style={{ fontSize: 10, color: "var(--muted-deco)" }}>{i.age}</span>
      </div>
    </div>
  );
}

export function IssueList({ issues, selectedId, onSelect }: { issues: CrmIssue[]; selectedId?: string; onSelect: (id: string) => void }) {
  const cols = "60px 2.4fr 1fr 1.1fr 1fr .9fr";
  return (
    <div className="card" style={{ overflow: "hidden" }}>
      <div className="thead" style={{ display: "grid", ...rg(cols, { sm: cols }), ...minw(620), padding: "13px 20px", borderBottom: "1px solid var(--divider-head)", background: "var(--input)" }}><div>ID</div><div>Issue</div><div>Category</div><div>Ward</div><div>Assignee</div><div>Status</div></div>
      {issues.length === 0 && <div style={{ padding: 28, textAlign: "center", fontSize: 13, color: "var(--faint)" }}>No issues match these filters.</div>}
      {issues.map((i) => {
        const st = STATUSES.find((x) => x.key === i.status)!;
        return (
          <div key={i.id} role="button" tabIndex={0} className={`row ${i.id === selectedId ? "row-selected" : ""}`} onClick={() => onSelect(i.id)} onKeyDown={(e) => { if (e.key === "Enter") onSelect(i.id); }}
            style={{ display: "grid", ...rg(cols, { sm: cols }), ...minw(620), alignItems: "center", padding: "13px 20px", borderBottom: "1px solid var(--divider)" }}>
            <div className="mono" style={{ fontSize: 11, color: "var(--muted-deco)" }}>#{i.id}</div>
            <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", paddingRight: 12 }}>{i.title}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "var(--muted)" }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: CAT_META[i.cat].color }} />{CAT_META[i.cat].label}</div>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{i.ward}</div>
            <div style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", paddingRight: 10 }}>{i.assignee}</div>
            <div><span className={`badge ${st.badge}`}>{statusLabel(i.status)}</span></div>
          </div>
        );
      })}
    </div>
  );
}

export function Analytics({ issues }: { issues: CrmIssue[] }) {
  const donut = openStatusDonut(issues);
  const stats = crmStats(issues);
  return (
    <div style={{ display: "grid", ...rg("1.3fr 1fr", { lg: "1fr" }), gap: 18, alignItems: "start" }}>
      <section className="card" style={{ padding: "20px 22px" }}>
        <h3 className="serif" style={{ fontWeight: 600, fontSize: 17, margin: "0 0 4px" }}>Avg days to close by category</h3>
        <div style={{ fontSize: 12, color: "var(--faint)", marginBottom: 18 }}>Lower is better · last 12 months</div>
        {CATS.map((k) => {
          const m = CAT_META[k], d = CAT_DAYS[k];
          return (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 13 }}>
              <div style={{ width: 80, fontSize: 12.5, fontWeight: 600, flexShrink: 0, display: "flex", alignItems: "center", gap: 7 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: m.color }} />{m.label}</div>
              <div role="img" aria-label={`${m.label}: ${d} days`} style={{ flex: 1, height: 22, background: "var(--cream)", borderRadius: 6, overflow: "hidden" }}>
                <div style={{ width: `${Math.round((Math.min(d, 30) / 30) * 100)}%`, height: "100%", background: m.color, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 8 }}>
                  <span className="mono" style={{ fontSize: 10, color: m.text, fontWeight: 600 }}>{d}d</span>
                </div>
              </div>
            </div>
          );
        })}
      </section>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <section className="card" style={{ padding: "20px 22px" }}>
          <h3 className="serif" style={{ fontWeight: 600, fontSize: 17, margin: "0 0 16px" }}>Open issues by status</h3>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div role="img" aria-label={donut.legend.map((l) => `${l.label} ${l.pct}%`).join(", ")} style={{ width: 120, height: 120, borderRadius: "50%", flexShrink: 0, background: donut.gradient, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ width: 66, height: 66, borderRadius: "50%", background: "var(--card)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontWeight: 700, fontSize: 20 }}>{stats.open}</span><span className="mono" style={{ fontSize: 8.5, color: "var(--faint)" }}>OPEN</span>
              </div>
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 9 }}>
              {donut.legend.map((l) => (
                <div key={l.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12.5 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 7 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: l.color }} />{l.label}</span>
                  <span><strong>{l.count}</strong> <span className="mono" style={{ fontSize: 10.5, color: "var(--faint)" }}>{l.pct}%</span></span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section style={{ background: "var(--green-900)", borderRadius: 14, padding: "18px 22px", color: "var(--cream-2)" }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--hero-eyebrow)", marginBottom: 8 }}>Resolution SLA</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}><span style={{ fontWeight: 700, fontSize: 34 }}>{STATS_BASE.slaPct}%</span><span style={{ fontSize: 12.5, color: "var(--hero-muted)" }}>closed within 30 days</span></div>
          <div style={{ fontSize: 12, color: "var(--hero-muted)", marginTop: 8, lineHeight: 1.5 }}>{stats.resolved90d} issues resolved in the last 90 days · {STATS_BASE.resolved90dTotalNote}.</div>
        </section>
      </div>
    </div>
  );
}
