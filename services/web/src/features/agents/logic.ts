/** Agents screen logic (03 §9.6): filters, coverage gaps, stats, role styling, scope checks. */
import { AGENTS, WARDS, type Agent, type AgentRole, type Workspace } from "@/mocks/fixtures";

export const ROLES: AgentRole[] = ["Canvasser", "Organiser", "Field coordinator", "Driver"];
export const ROLE_PLURAL: Record<AgentRole, string> = { Canvasser: "Canvassers", Organiser: "Organisers", "Field coordinator": "Field coordinators", Driver: "Drivers" };
export const ROLE_TONE: Record<AgentRole, { bg: string; fg: string }> = {
  Organiser: { bg: "#EDE8F3", fg: "#6B4FA0" },
  "Field coordinator": { bg: "#E6EEF5", fg: "#2A6F9E" },
  Canvasser: { bg: "#E7F0EA", fg: "#0E5A3B" },
  Driver: { bg: "#F6EAD9", fg: "#955E22" },
};
/** Quick-pick wards shown first in chip pickers (prototype set); the full list is searchable. */
export const QUICK_WARDS = ["Kalokol", "Turkwel", "Kerio Delta", "Kang'atotha", "Lokichar", "Lodwar Township"];

export function filterAgents(list: Agent[], role: AgentRole | "all", q: string): Agent[] {
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, "");
  return list.filter((a) => (role === "all" || a.role === role) && (!needle
    || a.name.toLowerCase().includes(needle) || a.ward.toLowerCase().includes(needle)
    || (digits.length >= 3 && a.phone.replace(/\D/g, "").includes(digits.replace(/^0/, "")))));
}

export function roleCounts(list: Agent[]): Record<AgentRole | "all", number> {
  const c = { all: list.length } as Record<AgentRole | "all", number>;
  for (const r of ROLES) c[r] = list.filter((a) => a.role === r).length;
  return c;
}

/**
 * Coverage gaps. The fixture's `have` counts every agent in the ward (45 across the county, only 8
 * of whom are on the roster), so live changes are applied as a delta: agents registered into or
 * reassigned out of a ward move its count.
 */
export function gapRows(gaps: [string, number, number][], fixtureRoster: Agent[], roster: Agent[]) {
  return gaps.map(([ward, have0, need]) => {
    const delta = roster.filter((a) => a.ward === ward).length - fixtureRoster.filter((a) => a.ward === ward).length;
    const have = Math.max(0, have0 + delta);
    const pct = Math.min(100, Math.round((have / need) * 100));
    return { ward, have, need, pct, color: pct >= 100 ? "#0E5A3B" : pct < 40 ? "#A23A2E" : "#C98A2E" };
  });
}

/** Header stats for the design dataset ("API" aggregates; per-workspace values live in the store profile). */
export const AGENT_STATS = { total: 45, newThisWeek: 6, activeWeek: 38, wardsCovered: 22, avgLogs: 9.4 };
/**
 * Header stats: the workspace's aggregates, moved by registrations made in this session
 * (`seedRoster` = the roster the aggregates already include; `wardTotal` = wards in scope).
 */
export function agentStats(roster: Agent[], stats: typeof AGENT_STATS = AGENT_STATS, seedRoster = AGENTS.length, wardTotal = WARDS.length) {
  const added = Math.max(0, roster.length - seedRoster);
  const total = stats.total + added;
  return [
    { label: "Total Agents", value: String(total), sub: `+${stats.newThisWeek + added} this week`, color: "var(--ink)" },
    { label: "Active this week", value: String(stats.activeWeek), sub: total ? `${Math.round((stats.activeWeek / total) * 100)}% engaged` : "no agents yet", color: "var(--green-700)" },
    { label: "Wards covered", value: `${stats.wardsCovered} / ${wardTotal}`, sub: wardTotal > stats.wardsCovered ? `${wardTotal - stats.wardsCovered} gaps` : "all covered", color: "var(--amber-text)" },
    { label: "Avg logs / agent", value: String(stats.avgLogs), sub: stats.avgLogs ? "▲ 1.2 vs last wk" : "no logs yet", color: "var(--green-700)" },
  ];
}

export function leaderboard(roster: Agent[], top = 4) {
  return [...roster].sort((a, b) => b.logs - a.logs || a.name.localeCompare(b.name)).slice(0, top);
}

/** R-8: a ward outside the workspace scope gets a non-blocking warning. */
export function inScope(ws: Pick<Workspace, "scopeLevel" | "area">, ward: string): boolean {
  if (ws.scopeLevel === "WARD") return ws.area.replace(/\s+Ward$/i, "") === ward;
  return WARDS.some((w) => w.name === ward);
}

export function initialsOf(name: string): string {
  return name.trim().split(/\s+/).map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase();
}

/** Why the register button is disabled, or null when the form is complete. */
export function registerBlocker(name: string, e164: string | null, phoneRaw: string): string | null {
  if (!name.trim() && !e164) return "Add name & phone";
  if (!name.trim()) return "Add a name";
  if (!phoneRaw.trim()) return "Add a phone";
  if (!e164) return "Fix the phone number";
  return null;
}
