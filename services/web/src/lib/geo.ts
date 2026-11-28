/** Layer contract (03 §9.7 / layers.v1.json). Four bands per layer; legends show real thresholds. */
import type { Ward } from "@/mocks/fixtures";

export type Layer = "coverage" | "sms" | "fieldops" | "volunteers" | "events";
export const BAND_COLORS = ["#0E5A3B", "#2E7D55", "#C98A2E", "#A23A2E"] as const; // strong, mid, patchy, cold
export const BAND_TEXT = ["#FFFFFF", "#FFFFFF", "#1C1B18", "#FFFFFF"] as const; // a11y: ink on amber (03 §3.4)

interface LayerDef { label: string; title: string; thresholds: [number, number, number]; legend: [string, string, string, string]; value: (w: Ward) => number; display: (w: Ward) => string; overlayLabel: string; overlay: (ws: Ward[]) => string }

const logs = (w: Ward) => w.volunteers * 3 + 4; // fixture field-log volume (prototype formula)
const evRate = (w: Ward) => Math.max(0, Math.round((w.coverage + w.sms) / 2 + 10));

export const LAYERS: Record<Layer, LayerDef> = {
  coverage: { label: "Coverage", title: "Canvassing coverage", thresholds: [70, 52, 38], legend: ["Strong ≥70%", "Good 52–69%", "Patchy 38–51%", "Cold <38%"], value: (w) => w.coverage, display: (w) => w.coverage + "%", overlayLabel: "Area coverage", overlay: (ws) => Math.round(avg(ws, (w) => w.coverage)) + "%" },
  sms: { label: "SMS rate", title: "SMS delivery rate", thresholds: [95, 90, 80], legend: [">95%", "90–95%", "80–90%", "<80%"], value: (w) => w.sms, display: (w) => w.sms + "%", overlayLabel: "Avg delivery", overlay: (ws) => avg(ws, (w) => w.sms).toFixed(1) + "%" },
  fieldops: { label: "Field ops", title: "Field log volume", thresholds: [20, 10, 4], legend: ["High", "Steady", "Some", "Quiet"], value: (w) => (logs(w) / Math.max(1, w.registered)) * 1000 * 10, display: (w) => String(logs(w)), overlayLabel: "Logs · 30d", overlay: (ws) => ws.reduce((a, w) => a + logs(w), 0).toLocaleString("en-KE") },
  volunteers: { label: "Volunteers", title: "Volunteer density", thresholds: [5, 3, 2], legend: ["5+", "3–4", "2", "0–1"], value: (w) => w.volunteers, display: (w) => String(w.volunteers), overlayLabel: "Active agents", overlay: (ws) => String(ws.reduce((a, w) => a + w.volunteers, 0)) },
  events: { label: "Events", title: "Rally attendance", thresholds: [90, 75, 60], legend: ["≥90%", "75–89%", "60–74%", "<60%"], value: evRate, display: (w) => evRate(w) + "%", overlayLabel: "Events · 30d", overlay: () => "8" },
};

export function band(layer: Layer, w: Ward): 0 | 1 | 2 | 3 {
  const v = LAYERS[layer].value(w);
  const [a, b, c] = LAYERS[layer].thresholds;
  return v >= a ? 0 : v >= b ? 1 : v >= c ? 2 : 3;
}

/** Ward status badge (three-valued, derived from coverage bands). */
export function wardStatus(w: Ward): { label: string; cls: string } {
  const b = band("coverage", w);
  return b === 0 ? { label: "STRONG", cls: "b-green" } : b === 3 ? { label: "NEEDS ATTENTION", cls: "b-red" } : { label: "PATCHY", cls: "b-amber" };
}

function avg(ws: Ward[], f: (w: Ward) => number) { return ws.length ? ws.reduce((a, w) => a + f(w), 0) / ws.length : 0; }
