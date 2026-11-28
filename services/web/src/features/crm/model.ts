/** Constituent CRM pure logic (03 §9.9): stats, analytics, filters, resolution SMS. Shared by UI and tests. */
import { analyzeMessage, renderMerge, type Analysis } from "@sauti/sms-codec";
import { CAT_META, type Issue, type IssueCat, type IssueStatus } from "@/mocks/fixtures";

/** An issue as the store keeps it; `notified` records whether resolving sent the SMS. */
export type CrmIssue = Issue & { notified?: boolean };

export const STATUSES: { key: IssueStatus; title: string; dot: string; badge: string }[] = [
  { key: "NEW", title: "New", dot: "#857C6B", badge: "b-grey" },
  { key: "TRIAGED", title: "Triaged", dot: "#C98A2E", badge: "b-amber" },
  { key: "IN_PROGRESS", title: "In Progress", dot: "#2A6F9E", badge: "b-blue" },
  { key: "RESOLVED", title: "Resolved", dot: "#0E5A3B", badge: "b-green" },
];
export const statusLabel = (s: IssueStatus) => s.replace("_", " ");
export const CATS = Object.keys(CAT_META) as IssueCat[];

/** Server aggregates for history the board does not list (GET /issues/stats). */
export const STATS_BASE = { resolved90dBefore: 125, avgDaysToClose: 16, avgDelta: "▼ 4d vs last qtr", slaPct: 82, resolved90dTotalNote: "16-day average, down from 20" };

/** Avg days to close per category, last 12 months (GET /issues/analytics). */
export const CAT_DAYS: Record<IssueCat, number> = { ROAD: 19, WATER: 12, SCHOOL: 22, HEALTH: 9, SECURITY: 27, BURSARY: 14, OTHER: 11 };

export function crmStats(issues: CrmIssue[]) {
  const open = issues.filter((i) => i.status !== "RESOLVED");
  return {
    open: open.length,
    openWards: new Set(open.map((i) => i.ward)).size,
    resolved90d: STATS_BASE.resolved90dBefore + issues.filter((i) => i.status === "RESOLVED").length,
    highOpen: open.filter((i) => i.priority === "HIGH").length,
  };
}

export function filterIssues(issues: CrmIssue[], cat: IssueCat | "all", q: string): CrmIssue[] {
  const needle = q.trim().toLowerCase();
  return issues.filter((i) => (cat === "all" || i.cat === cat) && (!needle || [i.id, i.title, i.ward, i.reporter, i.assignee].some((f) => f.toLowerCase().includes(needle))));
}

export function categoryCounts(issues: CrmIssue[]): Record<IssueCat, number> {
  const c = Object.fromEntries(CATS.map((k) => [k, 0])) as Record<IssueCat, number>;
  for (const i of issues) c[i.cat]++;
  return c;
}

/**
 * Integer percentages that always sum to 100 (largest-remainder), so the donut legend never shows 99 or 101.
 * All-zero input returns all zeros.
 */
export function shares(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((c) => (c / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) { if (left <= 0) break; floors[i]!++; left--; }
  return floors;
}

/** Open-status donut: counts, integer shares and the conic-gradient CSS. */
export function openStatusDonut(issues: CrmIssue[]) {
  const open = STATUSES.filter((s) => s.key !== "RESOLVED");
  const counts = open.map((s) => issues.filter((i) => i.status === s.key).length);
  const pct = shares(counts);
  let acc = 0;
  const stops = open.map((s, i) => { const from = acc; acc += pct[i]!; return `${s.dot} ${from}% ${acc}%`; });
  const gradient = counts.some(Boolean) ? `conic-gradient(${stops.join(", ")})` : "conic-gradient(#E8E3D6 0 100%)";
  return { legend: open.map((s, i) => ({ label: s.title, color: s.dot, count: counts[i]!, pct: pct[i]! })), gradient };
}

export function nextIssueId(issues: CrmIssue[]): string {
  return String(Math.max(0, ...issues.map((i) => Number(i.id) || 0)) + 1);
}

export interface ResolutionContext { template: string; optOutLine: string; officeTitle: string; candidateName: string }

/** Resolution SMS from the workspace template (prototype delta: the prototype hardcoded the signature). */
export function resolutionSms(issue: Pick<CrmIssue, "reporter" | "cat" | "ward">, ctx: ResolutionContext): { text: string; analysis: Analysis } {
  const text = renderMerge(ctx.template, {
    first_name: issue.reporter.split(/\s+/)[0] ?? "",
    category: CAT_META[issue.cat].word,
    ward: issue.ward,
    office_title: ctx.officeTitle,
    candidate_name: ctx.candidateName,
  }, { first_name: "rafiki" });
  return { text, analysis: analyzeMessage(text, { optOutLine: ctx.optOutLine }) };
}

/** Who may do what to an issue, from the caller's capabilities and the constituent's consent. */
export function resolveMode(issue: CrmIssue, caps: { write: boolean; notify: boolean }): "resolved" | "notify" | "silent" | "none" {
  if (issue.status === "RESOLVED") return "resolved";
  if (!caps.write) return "none";
  return issue.consent === "OPTED_IN" && caps.notify ? "notify" : "silent";
}

export const ASSIGNEE_COLORS: Record<string, [string, string]> = {
  "County Roads Team": ["#FBEDE9", "#A23A2E"], "Water Dept": ["#E6EEF5", "#2A6F9E"], "Health Office": ["#E7F0EA", "#0E5A3B"],
  "Chief / Admin": ["#EDE8F3", "#6B4FA0"], "Bursary Cttee": ["#F6EAD9", "#955E22"], Unassigned: ["#F1ECE2", "#726A5B"],
};
export const assigneeInitials = (a: string) => (a === "Unassigned" ? "—" : a.replace(/[^A-Za-z ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase());
