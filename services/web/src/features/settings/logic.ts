/** Pure Settings logic (deterministic; tested in logic.test.ts). */
import type { Workspace } from "@/mocks/fixtures";

export type PositionKey = NonNullable<Workspace["position"]>;
export type UnitKind = "county" | "constituency" | "ward";

export const POSITIONS: { key: PositionKey; abbr: string; title: string; desc: string; scope: "County" | "Constituency" | "Ward"; unit: UnitKind; office: string }[] = [
  { key: "GOVERNOR", abbr: "GOV", title: "Governor", desc: "County chief executive", scope: "County", unit: "county", office: "Governor" },
  { key: "SENATOR", abbr: "SEN", title: "Senator", desc: "Represents the county in the Senate", scope: "County", unit: "county", office: "Senator" },
  { key: "WOMAN_REP", abbr: "WR", title: "Woman Representative", desc: "County woman rep, National Assembly", scope: "County", unit: "county", office: "Woman Rep" },
  { key: "MP", abbr: "MP", title: "Member of Parliament", desc: "Represents a constituency", scope: "Constituency", unit: "constituency", office: "MP" },
  { key: "MCA", abbr: "MCA", title: "Member of County Assembly", desc: "Represents a single ward", scope: "Ward", unit: "ward", office: "MCA" },
];

export const SCOPE_LEVEL: Record<UnitKind, Workspace["scopeLevel"]> = { county: "COUNTY", constituency: "CONSTITUENCY", ward: "WARD" };
export const AREA_SUFFIX: Record<UnitKind, string> = { county: "County", constituency: "Constituency", ward: "Ward" };

/**
 * Kenya's general election: second Tuesday of August every fifth year (Constitution art. 101; 2017, 2022, 2027…).
 * Returns the next one on or after `from` as YYYY-MM-DD.
 */
export function nextGeneralElection(from: Date): string {
  const fromDay = from.toISOString().slice(0, 10);
  let y = from.getUTCFullYear();
  while ((y - 2017) % 5 !== 0) y++;
  for (;;) {
    const d = secondTuesdayOfAugust(y);
    if (d >= fromDay) return d;
    y += 5;
  }
}

export function secondTuesdayOfAugust(year: number): string {
  const firstDow = new Date(Date.UTC(year, 7, 1)).getUTCDay(); // 0 Sun
  const firstTue = 1 + ((2 - firstDow + 7) % 7);
  const day = firstTue + 7;
  return `${year}-08-${String(day).padStart(2, "0")}`;
}

/** "Nasike — Kalokol MCA 2027!" → "nasike-kalokol-mca-2027"; made unique against existing slugs. */
export function slugify(name: string, taken: string[] = []): string {
  const base = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "campaign";
  let slug = base;
  for (let i = 2; taken.includes(slug); i++) slug = `${base}-${i}`;
  return slug;
}

/** Default per-ward agent target (03 §9.10 Field settings): max(2, ceil(registered / 2000)). */
export function defaultWardTarget(registered: number): number {
  return Math.max(2, Math.ceil(registered / 2000));
}

/** Erasure SLA (R-6 / D-02): 24 h from receipt. Returns ms remaining (negative = overdue) and a label. */
export function erasureDeadline(receivedAtIso: string, now: Date): { msLeft: number; label: string; overdue: boolean } {
  const msLeft = new Date(receivedAtIso).getTime() + 24 * 3_600_000 - now.getTime();
  const overdue = msLeft < 0;
  const mins = Math.floor(Math.abs(msLeft) / 60_000);
  const h = Math.floor(mins / 60), m = mins % 60;
  const span = h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  return { msLeft, overdue, label: overdue ? `OVERDUE ${span}` : `${span} left` };
}

/** 409 seat-already-active: one ACTIVE campaign per position + area per account. */
export function seatConflict(workspaces: Workspace[], accountId: string, position: PositionKey, area: string): Workspace | undefined {
  return workspaces.find((w) => w.accountId === accountId && w.kind === "CAMPAIGN" && w.status === "ACTIVE" && w.position === position && w.area === area);
}

/** Workspace mark: initials of the first two words. */
export function markFor(name: string): string {
  const words = name.replace(/[—–-]/g, " ").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "S") + (words[1]?.[0] ?? "")).toUpperCase();
}
