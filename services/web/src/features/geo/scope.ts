/** Scope → zoom levels and URL state resolution for the Geo screen (03 §9.7, R-8). */
import { WARDS, type Workspace } from "@/mocks/fixtures";
import type { Level } from "./layout";

export function levelsFor(scope: Workspace["scopeLevel"]): Level[] {
  return scope === "WARD" ? ["ward", "station"] : scope === "CONSTITUENCY" ? ["constituency", "ward"] : ["county", "constituency", "ward"];
}

/** The ward a WARD-scope (MCA) workspace covers, from its area ("Kalokol Ward" → Kalokol). */
export function scopeWard(ws: Pick<Workspace, "scopeLevel" | "area">) {
  if (ws.scopeLevel !== "WARD") return null;
  const name = ws.area.replace(/\s+Ward$/i, "");
  return WARDS.find((w) => w.name === name) ?? null;
}

export interface GeoView { level: Level; parent: string | null; unit: string }

/**
 * Resolve URL params into a valid view. Unknown or out-of-scope values fall back to the scope's
 * default: county scope opens at ward level with Kerio Delta selected (the design state); MCA scope
 * opens at its ward's polling stations.
 */
export function resolveView(ws: Pick<Workspace, "scopeLevel" | "area">, p: { level?: string | null; parent?: string | null; unit?: string | null }): GeoView {
  const levels = levelsFor(ws.scopeLevel);
  const mca = scopeWard(ws);
  const stationWard = p.unit?.startsWith("st_") ? WARDS.find((w) => p.unit!.startsWith("st_" + w.id.slice(3) + "_")) : undefined;
  const unitWard = WARDS.find((w) => w.id === p.unit) ?? stationWard;
  if (mca) {
    const level = (levels as string[]).includes(p.level ?? "") ? (p.level as Level) : "station";
    const unit = p.unit && (p.unit === mca.id || stationWard?.id === mca.id) ? p.unit : mca.id;
    return { level, parent: level === "station" ? mca.id : mca.name, unit };
  }
  const level = (levels as string[]).includes(p.level ?? "") ? (p.level as Level) : "ward";
  const unit = unitWard ? unitWard.id : WARDS.find((w) => w.name === "Kerio Delta")!.id;
  const parent = level === "ward" && p.parent && WARDS.some((w) => w.constituency === p.parent) ? p.parent : null;
  return { level, parent, unit };
}

/** CSV export of the visible units (synchronous path, ≤ 1,450 rows). */
export function toCsv(rows: { unit: string; constituency: string; value: string; status: string }[], layerLabel: string): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [["unit", "constituency", layerLabel, "status"].join(","), ...rows.map((r) => [r.unit, r.constituency, r.value, r.status].map(esc).join(","))].join("\n");
}
