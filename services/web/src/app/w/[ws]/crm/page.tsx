"use client";
import { cols as rg } from "@sauti/ui";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState, useSyncExternalStore } from "react";
import { AppHeader } from "@/components/shell";
import { Drawer, Forbidden, Seg, Toast } from "@/components/ui";
import { Gate, useSession } from "@/lib/session";
import { CAT_META, type IssueCat, type IssueStatus } from "@/mocks/fixtures";
import { useStore } from "@/mocks/store";
import { CATS, STATS_BASE, categoryCounts, crmStats, filterIssues, type CrmIssue } from "@/features/crm/model";
import { Analytics, Board, IssueList } from "./views";
import { IssueDetail } from "./detail";
import { LogIssueModal, ResolveModal } from "./modals";

type View = "board" | "list" | "analytics";

export default function CrmPage() {
  return <Suspense fallback={null}><CrmScreen /></Suspense>;
}

function useWide() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(min-width: 1440px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(min-width: 1440px)").matches,
    () => false,
  );
}

function CrmScreen() {
  const s = useSession();
  const w = s.workspace;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const workspaces = useStore((st) => st.workspaces);
  const issues = useStore((st) => st.issues) as CrmIssue[];
  const wide = useWide();
  const [q, setQ] = useState("");
  const [logStatus, setLogStatus] = useState<Exclude<IssueStatus, "RESOLVED"> | null>(null);
  const [resolveId, setResolveId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const setParam = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === null) next.delete(k); else next.set(k, v); }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  if (w.kind !== "OFFICE") {
    const office = workspaces.find((x) => x.accountId === w.accountId && x.kind === "OFFICE" && x.status === "ACTIVE");
    return (
      <>
        <AppHeader />
        <Forbidden what="Constituent CRM here" />
        <p style={{ textAlign: "center", fontSize: 13, color: "var(--muted)", marginTop: -24 }}>
          Casework lives in the office workspace.{" "}
          {office ? <Link href={`/w/${office.slug}/crm`} style={{ color: "var(--green-700)", fontWeight: 600 }}>Open {office.name} →</Link> : "This account has no office workspace yet."}
        </p>
      </>
    );
  }

  const campaignActive = workspaces.some((x) => x.accountId === w.accountId && x.kind === "CAMPAIGN" && x.status === "ACTIVE");
  const header = (
    <AppHeader
      tabs={false}
      title={`${w.officeTitle} ${w.candidateName} — ${w.area.replace(/ County$/, "")}`}
      subtitle={campaignActive ? "IN OFFICE · CAMPAIGN ACTIVE" : "OFF-CYCLE · NO ACTIVE CAMPAIGN · IN OFFICE"}
      dotColor={campaignActive ? "#5BBF8A" : "#857C6B"}
      search={{ placeholder: "Search issues or constituents…", value: q, onChange: setQ }}
      actions={<Gate cap="crm.write"><button className="btn btn-primary" onClick={() => setLogStatus("NEW")}>＋ Log Issue</button></Gate>}
    />
  );
  if (!s.can("crm.read")) return <>{header}<Forbidden what="Constituent CRM" /></>;

  const aggregate = s.access("crm.read") === "aggregate"; // VIEWER: stat band + analytics only
  const view: View = aggregate ? "analytics" : ((["board", "list", "analytics"] as const).find((v) => v === params.get("view")) ?? "board");
  const catParam = params.get("cat");
  const cat: IssueCat | "all" = CATS.find((c) => c === catParam) ?? "all";
  const filtered = filterIssues(issues, cat, q);
  const counts = categoryCounts(filterIssues(issues, "all", q));
  const stats = crmStats(issues);
  const issueParam = params.get("issue");
  const selected = aggregate ? undefined : issues.find((i) => i.id === issueParam);
  const pinned = !aggregate && wide && view !== "analytics" ? (selected ?? filtered[0] ?? issues[0]) : undefined;
  const select = (id: string) => setParam({ issue: id });

  const detailProps = (i: CrmIssue) => ({ issue: i, onResolve: () => setResolveId(i.id) });

  return (
    <>
      {header}
      <div style={{ display: "flex", alignItems: "flex-start", minWidth: 0 }}>
        <div style={{ flex: 1, minWidth: 0, maxWidth: 1720 }}>
          <div style={{ padding: "24px 32px 0", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div>
              <div className="mono" style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--brick)", marginBottom: 6 }}>Constituent CRM · {campaignActive ? "In-Office Module" : "Off-Cycle Module"}</div>
              <h1 className="h1">Casework Board</h1>
              <div style={{ fontSize: 13, color: "var(--faint)", marginTop: 8 }}>Year-round constituent service between elections — log, assign, resolve.</div>
            </div>
            {!aggregate && <Seg label="View" options={[["board", "Board"], ["list", "List"], ["analytics", "Analytics"]] as const} value={view} onChange={(v) => setParam({ view: v === "board" ? null : v })} />}
          </div>

          <div style={{ padding: "20px 32px 0", display: "grid", ...rg("repeat(5, 1fr)", { md: "repeat(3,1fr)", sm: "repeat(2,1fr)" }), gap: 14 }}>
            <Stat label="Open Issues" value={String(stats.open)} sub={`across ${stats.openWards} wards`} />
            <Stat label="Resolved · 90d" value={String(stats.resolved90d)} sub="+12 this month" color="var(--green-700)" />
            <Stat label="Avg Days to Close" value={String(STATS_BASE.avgDaysToClose)} sub={STATS_BASE.avgDelta} color="var(--green-700)" />
            <Stat label="High Priority" value={String(stats.highOpen)} sub="need attention" color="var(--brick)" />
            <Stat label="CRM Adoption" value="Active" sub="off-cycle value live" />
          </div>

          {view !== "analytics" && (
            <div role="group" aria-label="Category" style={{ padding: "18px 32px 0", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="eyebrow-lg" style={{ marginRight: 2 }}>Category</span>
              <CatPill label="All" color="#1C1B18" count={Object.values(counts).reduce((a, b) => a + b, 0)} on={cat === "all"} onClick={() => setParam({ cat: null })} />
              {CATS.map((k) => <CatPill key={k} label={CAT_META[k].label} color={CAT_META[k].color} text={CAT_META[k].text} count={counts[k]} on={cat === k} onClick={() => setParam({ cat: k })} />)}
            </div>
          )}

          <div style={{ padding: "20px 32px 40px" }}>
            {view === "board" && <Board issues={filtered} selectedId={pinned?.id ?? selected?.id} onSelect={select} onAdd={setLogStatus} onResolve={setResolveId} />}
            {view === "list" && <IssueList issues={filtered} selectedId={pinned?.id ?? selected?.id} onSelect={select} />}
            {view === "analytics" && <Analytics issues={issues} />}
          </div>
        </div>
        {pinned && (
          <aside aria-label="Issue detail" style={{ width: 380, flexShrink: 0, background: "var(--card)", borderLeft: "1px solid var(--border)", position: "sticky", top: 69, height: "calc(100vh - 69px)", overflowY: "auto", display: "flex", flexDirection: "column" }}>
            <IssueDetail {...detailProps(pinned)} />
          </aside>
        )}
      </div>

      {!pinned && selected && view !== "analytics" && (
        <Drawer label={`Issue ${selected.id}`} onClose={() => setParam({ issue: null })} width={400}>
          <IssueDetail {...detailProps(selected)} onClose={() => setParam({ issue: null })} />
        </Drawer>
      )}
      {logStatus && <LogIssueModal status={logStatus} onClose={() => setLogStatus(null)} onSaved={(i) => { setLogStatus(null); setParam({ issue: i.id, cat: null, view: null }); setToast(`Issue #${i.id} logged → ${i.status === "NEW" ? "New" : i.status.replace("_", " ").toLowerCase()}`); }} />}
      {resolveId && issues.find((i) => i.id === resolveId) && (
        <ResolveModal issue={issues.find((i) => i.id === resolveId)!} onClose={() => setResolveId(null)} onDone={(sent) => { setResolveId(null); setToast(sent ? "✓ Resolved · resolution SMS sent" : "✓ Resolved · no SMS sent"); }} />
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Stat({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <div className="card" style={{ borderRadius: 12, padding: "15px 17px" }}>
      <div className="eyebrow">{label}</div>
      <div style={{ fontWeight: 700, fontSize: 24, margin: "6px 0 3px", letterSpacing: "-.02em", color: color ?? "var(--ink)" }}>{value}</div>
      <div style={{ fontSize: 11, color: "var(--faint)" }}>{sub}</div>
    </div>
  );
}

function CatPill({ label, color, text = "#fff", count, on, onClick }: { label: string; color: string; text?: string; count: number; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      style={{ whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 7, borderRadius: 20, padding: "6px 12px", fontSize: 12, cursor: "pointer", fontFamily: "var(--font-sans)",
        ...(on ? { background: color, color: text, border: `1px solid ${color}`, fontWeight: 600 } : { background: "var(--card)", color: "var(--muted)", border: "1px solid var(--border-warm)", fontWeight: 500 }) }}>
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: on ? text : color, flexShrink: 0 }} />
      {label}<span className="mono" style={{ opacity: 0.6, fontSize: 10 }}>{count}</span>
    </button>
  );
}
