/**
 * Hex cartogram layout (03 §9.7). Flat-top hexes on an axial (q, r) grid. The real geo service
 * precomputes (q, r) per unit; until it exists this module derives a deterministic layout from the
 * Turkana fixture: constituencies are columns, their wards stacked down the column (odd columns
 * shifted half a hex), which is exactly the prototype's 6 × 5 arrangement expressed as a hex grid.
 */
import { CONSTITUENCIES, WARDS, type Ward } from "@/mocks/fixtures";
import { stationsFor, type Station } from "./stations";

export type Level = "county" | "constituency" | "ward" | "station";
export const LEVEL_LABEL: Record<Level, string> = { county: "County", constituency: "Constituency", ward: "Ward", station: "Stations" };

export const SQRT3 = Math.sqrt(3);
/** Axial neighbour directions for a flat-top grid. */
export const DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export interface MapUnit {
  id: string;
  name: string;
  abbr: string;
  kind: Level;
  q: number;
  r: number;
  /** metrics used for layer bands; aggregates hold averages so per-unit thresholds still apply */
  metrics: Ward;
  totals: { contacts: number; stations: number; volunteers: number };
  constituency: string;
  /** ward name for ward/station units (lookup key for issues, logs, events) */
  ward?: string;
  station?: Station;
}

/** Odd-q offset (column, row) → axial, odd columns shifted down by half a hex. */
export function offsetToAxial(col: number, row: number): { q: number; r: number } {
  return { q: col, r: row - (col - (col & 1)) / 2 };
}

/** Axial → pixel centre for flat-top hexes of circumradius `size`. */
export function axialToPixel(q: number, r: number, size: number): { x: number; y: number } {
  return { x: size * 1.5 * q, y: size * SQRT3 * (r + q / 2) };
}

/** SVG polygon points for a flat-top hex. */
export function hexPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i);
    pts.push(`${(cx + size * Math.cos(a)).toFixed(2)},${(cy + size * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

export function neighbours(units: Pick<MapUnit, "id" | "q" | "r">[], id: string): string[] {
  const u = units.find((x) => x.id === id);
  if (!u) return [];
  const out: string[] = [];
  for (const [dq, dr] of DIRS) {
    const n = units.find((x) => x.q === u.q + dq && x.r === u.r + dr);
    if (n) out.push(n.id);
  }
  return out;
}

export type ArrowDir = "left" | "right" | "up" | "down";
const VEC: Record<ArrowDir, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/**
 * Keyboard navigation: the neighbour whose direction best matches the arrow. Falls back to the
 * nearest unit in that half-plane so columns that don't touch (e.g. single hexes) stay reachable.
 */
export function step(units: Pick<MapUnit, "id" | "q" | "r">[], id: string, dir: ArrowDir): string | null {
  const u = units.find((x) => x.id === id);
  if (!u) return null;
  const p = axialToPixel(u.q, u.r, 1);
  const [vx, vy] = VEC[dir];
  let best: { id: string; score: number } | null = null;
  for (const o of units) {
    if (o.id === id) continue;
    const op = axialToPixel(o.q, o.r, 1);
    const dx = op.x - p.x, dy = op.y - p.y;
    const dist = Math.hypot(dx, dy);
    const cos = (dx * vx + dy * vy) / dist;
    if (cos <= 0.35) continue; // must lie roughly in the arrow's direction
    const score = dist / cos; // prefer near and aligned
    if (!best || score < best.score) best = { id: o.id, score };
  }
  return best?.id ?? null;
}

export const wardAbbr = (name: string) => (name.length > 6 ? name.slice(0, 5) : name);
export const constituencyAbbr = (name: string) => name.replace("Turkana ", "T.").slice(0, 6).toUpperCase();

/** Aggregate ward rows into one unit's metrics (averages, so the per-unit layer thresholds hold). */
export function aggregate(ws: Ward[], id: string, name: string, ci: number): { metrics: Ward; totals: MapUnit["totals"] } {
  const sum = (f: (w: Ward) => number) => ws.reduce((a, w) => a + f(w), 0);
  const avg = (f: (w: Ward) => number) => (ws.length ? Math.round(sum(f) / ws.length) : 0);
  return {
    metrics: {
      id, name, ci, constituency: name,
      coverage: avg((w) => w.coverage), sms: avg((w) => w.sms), volunteers: avg((w) => w.volunteers),
      contacts: avg((w) => w.contacts), stations: avg((w) => w.stations), registered: avg((w) => w.registered),
    },
    totals: { contacts: sum((w) => w.contacts), stations: sum((w) => w.stations), volunteers: sum((w) => w.volunteers) },
  };
}

const wardUnit = (w: Ward, col: number, row: number): MapUnit => ({
  id: w.id, name: w.name, abbr: wardAbbr(w.name), kind: "ward", ...offsetToAxial(col, row),
  metrics: w, totals: { contacts: w.contacts, stations: w.stations, volunteers: w.volunteers }, constituency: w.constituency, ward: w.name,
});

/** Units shown at a level. `parent` is a constituency name (ward level) or a ward id (station level). */
export function unitsFor(level: Level, parent: string | null, wards: Ward[] = WARDS, areaName = "Turkana"): MapUnit[] {
  if (level === "county") {
    const a = aggregate(wards, "county", areaName, -1);
    return [{ id: "county", name: areaName, abbr: areaName.split(" ")[0]!.toUpperCase(), kind: "county", q: 0, r: 0, ...a, constituency: areaName }];
  }
  if (level === "constituency") {
    return CONSTITUENCIES.map((name, ci) => {
      const a = aggregate(wards.filter((w) => w.ci === ci), "cn_" + slug(name), name, ci);
      return { id: "cn_" + slug(name), name, abbr: constituencyAbbr(name), kind: "constituency" as const, ...offsetToAxial(ci % 3, Math.floor(ci / 3)), ...a, constituency: name };
    });
  }
  if (level === "ward") {
    if (parent) {
      // a single constituency (or a single ward for MCA scope) stacked in one column
      const shown = wards.filter((w) => w.constituency === parent || w.id === parent || w.name === parent);
      return shown.map((w, row) => wardUnit(w, 0, row));
    }
    const rowInCol = new Map<number, number>();
    return wards.map((w) => {
      const row = rowInCol.get(w.ci) ?? 0;
      rowInCol.set(w.ci, row + 1);
      return wardUnit(w, w.ci, row);
    });
  }
  // stations of one ward, packed in a near-square block
  const ward = wards.find((w) => w.id === parent || w.name === parent) ?? wards[0]!;
  const st = stationsFor(ward);
  const cols = Math.max(1, Math.ceil(Math.sqrt(st.length)));
  return st.map((s, i) => ({
    id: s.id, name: s.name, abbr: s.code, kind: "station" as const, ...offsetToAxial(i % cols, Math.floor(i / cols)),
    metrics: { ...ward, id: s.id, name: s.name, coverage: s.reach, registered: s.voters, contacts: Math.round((s.voters * s.reach) / 100), stations: 1 },
    totals: { contacts: Math.round((s.voters * s.reach) / 100), stations: 1, volunteers: ward.volunteers },
    constituency: ward.constituency, ward: ward.name, station: s,
  }));
}

/** Hex circumradius per level (prototype tile sizes: county 130, constituency 75, ward 48, focused column 58). */
export function sizeFor(level: Level, parent: string | null): number {
  return level === "county" ? 130 : level === "constituency" ? 75 : level === "station" ? 44 : parent ? 58 : 48;
}

export interface Placed extends MapUnit { x: number; y: number }
export interface Label { text: string; x: number; y: number }

/** Pixel placement + column labels + a padded viewBox. */
export function place(units: MapUnit[], size: number, level: Level): { placed: Placed[]; labels: Label[]; viewBox: string } {
  const placed = units.map((u) => ({ ...u, ...axialToPixel(u.q, u.r, size) }));
  const half = (size * SQRT3) / 2;
  const labels: Label[] = [];
  if (level === "constituency") {
    for (const p of placed) labels.push({ text: p.name, x: p.x, y: p.y - half - 9 });
  } else if (level === "ward") {
    const byCon = new Map<string, Placed>();
    for (const p of placed) { const top = byCon.get(p.constituency); if (!top || p.y < top.y) byCon.set(p.constituency, p); }
    for (const [name, top] of byCon) labels.push({ text: name, x: top.x, y: top.y - half - 9 });
  }
  if (!placed.length) return { placed, labels, viewBox: "0 0 100 100" };
  const xs = placed.map((p) => p.x), ys = placed.map((p) => p.y);
  const pad = 14;
  const minX = Math.min(...xs) - size - pad, maxX = Math.max(...xs) + size + pad;
  const minY = Math.min(...ys) - half - pad - (labels.length ? 22 : 0), maxY = Math.max(...ys) + half + pad;
  return { placed, labels, viewBox: `${minX.toFixed(1)} ${minY.toFixed(1)} ${(maxX - minX).toFixed(1)} ${(maxY - minY).toFixed(1)}` };
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
