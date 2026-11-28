/**
 * Map layer evaluation for the hex map. Campaign layers come from lib/geo.ts (the layer contract);
 * the office-only `issues` layer is defined here (03 §9.7 table): open issues per 10,000 registered
 * voters, reversed scale (cold colour = most issues).
 */
import { BAND_COLORS, BAND_TEXT, LAYERS, band, type Layer } from "@/lib/geo";
import type { Issue, Ward } from "@/mocks/fixtures";
import type { MapUnit } from "./layout";

export type MapLayer = Layer | "issues";
export const NO_DATA_COLOR = "#5E6B62";
export const NO_DATA_TEXT = "#E7E4D8";

export const ISSUES_LAYER = {
  label: "Issues",
  title: "Open constituent issues",
  thresholds: [2, 5, 10] as const,
  legend: ["Few <2", "Some 2–4.9", "Many 5–9.9", "Hotspot ≥10"] as [string, string, string, string],
  overlayLabel: "Open issues",
};

/** Open issues per 10,000 registered voters. */
export function issuesScore(open: number, registered: number): number {
  return registered > 0 ? (open * 10_000) / registered : 0;
}

/** Reversed bands: fewer issues = stronger colour. */
export function issuesBand(score: number): 0 | 1 | 2 | 3 {
  const [a, b, c] = ISSUES_LAYER.thresholds;
  return score < a ? 0 : score < b ? 1 : score < c ? 2 : 3;
}

/** Open (not resolved) issues per ward name. */
export function openIssuesByWard(issues: Issue[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of issues) if (i.status !== "RESOLVED") m.set(i.ward, (m.get(i.ward) ?? 0) + 1);
  return m;
}

export interface Evaluated { band: 0 | 1 | 2 | 3 | null; display: string; fill: string; text: string }

/** Wards of a unit (for issues aggregation). */
export function unitWards(u: MapUnit, wards: Ward[]): Ward[] {
  if (u.kind === "county") return wards;
  if (u.kind === "constituency") return wards.filter((w) => w.constituency === u.name);
  return wards.filter((w) => w.name === u.ward);
}

export function evaluate(layer: MapLayer, u: MapUnit, ctx: { wards: Ward[]; openByWard: Map<string, number> }): Evaluated {
  if (u.totals.contacts === 0) return { band: null, display: "—", fill: NO_DATA_COLOR, text: NO_DATA_TEXT };
  let b: 0 | 1 | 2 | 3;
  let display: string;
  if (layer === "issues") {
    const ws = unitWards(u, ctx.wards);
    const open = ws.reduce((a, w) => a + (ctx.openByWard.get(w.name) ?? 0), 0);
    const reg = ws.reduce((a, w) => a + w.registered, 0);
    b = u.kind === "station" ? issuesBand(0) : issuesBand(issuesScore(open, reg));
    display = u.kind === "station" ? "—" : String(open);
  } else {
    b = band(layer, u.metrics);
    display = LAYERS[layer].display(u.metrics);
  }
  return { band: b, display, fill: BAND_COLORS[b], text: BAND_TEXT[b] };
}

export function legendFor(layer: MapLayer): { title: string; labels: [string, string, string, string] } {
  return layer === "issues" ? { title: ISSUES_LAYER.title, labels: ISSUES_LAYER.legend } : { title: LAYERS[layer].title, labels: LAYERS[layer].legend };
}

export function overlayFor(layer: MapLayer, wards: Ward[], openByWard: Map<string, number>): { label: string; value: string } {
  if (layer === "issues") return { label: ISSUES_LAYER.overlayLabel, value: String(wards.reduce((a, w) => a + (openByWard.get(w.name) ?? 0), 0)) };
  return { label: LAYERS[layer].overlayLabel, value: LAYERS[layer].overlay(wards) };
}

export function layerLabel(layer: MapLayer): string {
  return layer === "issues" ? ISSUES_LAYER.label : LAYERS[layer].label;
}
