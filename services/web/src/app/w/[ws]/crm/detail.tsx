"use client";
import { useState } from "react";
import { Menu, MenuItem, Seg } from "@/components/ui";
import { initials } from "@/lib/format";
import { useSession } from "@/lib/session";
import { CAT_META } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { STATUSES, resolveMode, statusLabel, type CrmIssue } from "@/features/crm/model";
import { addAgency, assignIssue, moveIssue, setPriority, useAgencies } from "@/features/crm/actions";


/** Issue detail (pinned panel at ≥ 1440 px, drawer below). Footer states per 03 §9.9. */
export function IssueDetail({ issue: d, onResolve, onClose }: { issue: CrmIssue; onResolve: () => void; onClose?: () => void }) {
  const officeTeam = useStore((st) => st.members).map((m) => m.name);
  const s = useSession();
  const write = s.can("crm.write");
  const notify = s.can("crm.resolve_notify");
  const agencies = useAgencies();
  const [statusMenu, setStatusMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [agency, setAgency] = useState("");
  const st = STATUSES.find((x) => x.key === d.status)!;
  const optedIn = d.consent === "OPTED_IN";
  const mode = resolveMode(d, { write, notify });
  const resolved = d.status === "RESOLVED";
  const wasNotified = d.notified ?? optedIn; // fixture cases closed before this session notified opted-in constituents

  const footer = {
    resolved: { label: "✓ Resolved", cls: "", note: wasNotified ? "This case is closed. The constituent was notified." : "This case is closed. No SMS was sent." },
    notify: { label: "✓ Mark Resolved & Notify", cls: "btn-confirm", note: "Sends a resolution SMS — this constituent is opted-in." },
    silent: { label: "Mark Resolved (no SMS)", cls: "", note: optedIn ? "Your role resolves without SMS. A manager can resolve & notify." : "Constituent is not opted-in — they will not receive an SMS." },
    none: { label: "", cls: "", note: "" },
  }[mode];

  return (
    <>
      <div style={{ background: "var(--green-900)", padding: 22, color: "var(--cream-2)", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, paddingRight: onClose ? 36 : 0 }}>
          <span className="mono" style={{ fontSize: 9, letterSpacing: ".08em", fontWeight: 600, background: "rgba(242,235,220,.14)", borderRadius: 5, padding: "4px 9px" }}>{CAT_META[d.cat].label.toUpperCase()}</span>
          <span className="mono" style={{ fontSize: 10, color: "var(--hero-muted)" }}>#{d.id}</span>
        </div>
        {onClose && <button aria-label="Close" onClick={onClose} style={{ position: "absolute", right: 16, top: 16, border: "none", background: "rgba(255,255,255,.1)", color: "var(--cream-2)", width: 30, height: 30, borderRadius: 8, cursor: "pointer" }}>×</button>}
        <div className="serif" style={{ fontWeight: 700, fontSize: 21, lineHeight: 1.25 }}>{d.title}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
          <span style={{ position: "relative" }}>
            {write && !resolved
              ? <button className={`badge ${st.badge}`} aria-haspopup="menu" aria-expanded={statusMenu} onClick={() => setStatusMenu(!statusMenu)} style={{ cursor: "pointer" }}>{statusLabel(d.status)} ⌄</button>
              : <span className={`badge ${st.badge}`}>{statusLabel(d.status)}</span>}
            {statusMenu && (
              <Menu align="left" onClose={() => setStatusMenu(false)}>
                <div className="eyebrow" style={{ padding: "6px 10px" }}>Set status</div>
                {STATUSES.filter((x) => x.key !== d.status).map((x) => (
                  <MenuItem key={x.key} onClick={() => { setStatusMenu(false); if (x.key === "RESOLVED") onResolve(); else moveIssue(d.id, x.key); }}>{x.title}{x.key === "RESOLVED" ? " (opens resolve)" : ""}</MenuItem>
                ))}
              </Menu>
            )}
          </span>
          <span className="mono" style={{ fontSize: 11, color: "var(--hero-muted)" }}>{d.ward}</span>
        </div>
      </div>

      <div style={{ padding: "20px 22px", borderBottom: "1px solid var(--divider-head)" }}>
        <div className="eyebrow-lg" style={{ marginBottom: 11 }}>Constituent</div>
        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: "var(--green-tint)", color: "var(--green-700)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13 }}>{initials(d.reporter)}</div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{d.reporter}</div>
            <div className="mono" style={{ fontSize: 11, color: "var(--faint)" }}>{d.reporterPhone ? s.phone(d.reporterPhone, "Constituent") : "No phone recorded"}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 11, borderRadius: 8, padding: "8px 11px", fontSize: 11.5, fontWeight: 600,
          ...(optedIn ? { background: "var(--green-wash)", border: "1px solid var(--green-tint-border)", color: "var(--green-700)" } : { background: "var(--amber-wash)", border: "1px solid var(--amber-border)", color: "var(--amber-badge-text)" }) }}>
          {optedIn ? "🔒 Opted-in — resolution SMS allowed" : "⚠ Pending consent — no SMS until opted-in"}
        </div>
      </div>

      <div style={{ padding: "18px 22px", borderBottom: "1px solid var(--divider-head)", display: "flex", flexDirection: "column", gap: 12, fontSize: 13 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <span style={{ color: "var(--faint)" }}>Assigned to</span>
          {write && !resolved ? (
            <select aria-label="Assignee" value={d.assignee} onChange={(e) => { if (e.target.value === "__add") setAdding(true); else assignIssue(d.id, e.target.value); }}
              style={{ fontWeight: 600, fontSize: 13, border: "1px solid var(--border-warm)", borderRadius: 7, padding: "5px 8px", background: "var(--input)", fontFamily: "var(--font-sans)", maxWidth: 200 }}>
              <option value="Unassigned">Unassigned</option>
              <optgroup label="Agencies">{agencies.map((a) => <option key={a}>{a}</option>)}</optgroup>
              <optgroup label="Office team">{officeTeam.map((m) => <option key={m}>{m}</option>)}</optgroup>
              <option value="__add">＋ Add agency…</option>
            </select>
          ) : <span style={{ fontWeight: 600 }}>{d.assignee}</span>}
        </div>
        {adding && (
          <form onSubmit={(e) => { e.preventDefault(); if (agency.trim()) { addAgency(agency); assignIssue(d.id, agency.trim()); } setAgency(""); setAdding(false); }} style={{ display: "flex", gap: 7 }}>
            <input className="input" autoFocus aria-label="New agency name" placeholder="e.g. KeRRA Lodwar" value={agency} onChange={(e) => setAgency(e.target.value)} style={{ padding: "7px 10px", fontSize: 13 }} />
            <button className="btn btn-confirm" disabled={!agency.trim()} style={{ padding: "7px 12px" }}>Add</button>
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)} style={{ padding: "7px 10px" }}>×</button>
          </form>
        )}
        <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "var(--faint)" }}>Logged</span><span className="mono" style={{ fontWeight: 600, fontSize: 12 }}>{d.logged}</span></div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: "var(--faint)" }}>Priority</span>
          {write && !resolved ? <Seg label="Priority" options={[["HIGH", "High"], ["MEDIUM", "Medium"], ["LOW", "Low"]] as const} value={d.priority} onChange={(p) => { if (p !== d.priority) setPriority(d.id, p); }} /> : <span style={{ fontWeight: 600 }}>{d.priority}</span>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: "var(--faint)" }}>Open for</span><span style={{ fontWeight: 600 }}>{d.openFor}</span></div>
      </div>

      <div style={{ padding: "20px 22px", flex: 1 }}>
        <div className="eyebrow-lg" style={{ marginBottom: 14 }}>Activity</div>
        {d.timeline.map((t, i) => (
          <div key={i} style={{ display: "flex", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: t.dot, marginTop: 3 }} />
              {i < d.timeline.length - 1 && <span style={{ width: 1, flex: 1, background: "var(--divider-head)", margin: "4px 0" }} />}
            </div>
            <div style={{ paddingBottom: 16 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t.title}</div>
              {t.detail && <div style={{ fontSize: 11.5, color: "var(--faint)", marginTop: 2, lineHeight: 1.4 }}>{t.detail}</div>}
              <div className="mono" style={{ fontSize: 10, color: "var(--muted-deco)", marginTop: 3 }}>{t.when}</div>
            </div>
          </div>
        ))}
      </div>

      {mode !== "none" && (
        <div style={{ padding: "16px 22px", borderTop: "1px solid var(--divider-head)", background: "var(--input)", position: "sticky", bottom: 0 }}>
          {mode === "resolved"
            ? <button className="btn btn-lg" disabled style={{ width: "100%", background: "var(--green-tint)", color: "var(--green-700)", border: "1px solid var(--green-tint-border)" }}>{footer.label}</button>
            : mode === "notify"
              ? <button className="btn btn-confirm btn-lg" style={{ width: "100%", fontSize: 13.5 }} onClick={onResolve}>{footer.label}</button>
              : <button className="btn btn-lg" style={{ width: "100%", fontSize: 13.5, background: "var(--amber-wash)", color: "var(--amber-badge-text)", border: "1px solid var(--amber-border)" }} onClick={onResolve}>{footer.label}</button>}
          <div style={{ textAlign: "center", marginTop: 9, fontSize: 11, color: "var(--faint)", lineHeight: 1.4 }}>{footer.note}</div>
        </div>
      )}
    </>
  );
}
