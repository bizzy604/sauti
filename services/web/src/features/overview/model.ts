/**
 * Overview (03 §9.1) view model: hero cells, KPI tiles, weakest units and the onboarding checklist, all
 * from the ACTIVE workspace's data. Pure and deterministic (tested in model.test.ts).
 */
import { BAND_COLORS, LAYERS, band, type Layer } from "@/lib/geo";
import { compact, n } from "@/lib/format";
import type { Ward, Workspace } from "@/mocks/fixtures";
import type { Profile } from "@/mocks/workspace-seed";
import { byLowestReach, stationsFor } from "@/features/geo/stations";

/** Units with no campaign data are grey "No data", never "cold" (03 §9.7). */
export const NO_DATA = "#5E6B62";

export interface HeroCell { id: string; name: string; label: string; color: string; unitParam: string }
export interface Hero { title: string; unitWord: "wards" | "stations"; cells: HeroCell[]; strongPct: number; layers: Layer[] }

const bandOf = (layer: Layer, v: number): 0 | 1 | 2 | 3 => {
  const [a, b, c] = LAYERS[layer].thresholds;
  return v >= a ? 0 : v >= b ? 1 : v >= c ? 2 : 3;
};

/** The MCA's own ward (scope WARD), or undefined for county/constituency scopes. */
export function scopeWard(ws: Pick<Workspace, "scopeLevel" | "area">, wards: Ward[]): Ward | undefined {
  return ws.scopeLevel === "WARD" ? wards.find((w) => w.name === ws.area.replace(/\s+Ward$/i, "")) : undefined;
}

/**
 * Hero cartogram. County scope: one cell per ward, coloured by the layer. MCA scope: one cell per polling
 * station of the ward, coloured by canvassing reach (stations carry coverage only, so only that layer is offered).
 */
export function hero(ws: Pick<Workspace, "scopeLevel" | "area">, p: Profile, layer: Layer): Hero {
  const ward = scopeWard(ws, p.wards);
  if (ward) {
    const stations = stationsFor(ward);
    const cells = stations.map((st) => ({ id: st.id, name: st.name, label: `${st.reach}%`, color: ward.contacts ? BAND_COLORS[bandOf("coverage", st.reach)] : NO_DATA, unitParam: st.id }));
    const strong = ward.contacts ? stations.filter((st) => bandOf("coverage", st.reach) === 0).length : 0;
    return { title: `${ward.name} Coverage`, unitWord: "stations", cells, strongPct: stations.length ? Math.round((strong / stations.length) * 100) : 0, layers: ["coverage"] };
  }
  const cells = p.wards.map((w) => ({ id: w.id, name: w.name, label: w.contacts ? LAYERS[layer].display(w) : "No data", color: w.contacts ? BAND_COLORS[band(layer, w)] : NO_DATA, unitParam: w.id }));
  const withData = p.wards.filter((w) => w.contacts > 0);
  const strong = withData.filter((w) => band("coverage", w) === 0).length;
  return {
    title: `${ws.area.replace(/\s+County$/i, "")} Coverage Map`, unitWord: "wards", cells,
    strongPct: p.wards.length ? Math.round((strong / p.wards.length) * 100) : 0, layers: ["coverage", "sms", "volunteers"],
  };
}

export interface WeakRow { id: string; name: string; reach: number; c2: string; c3: string; unitParam: string }
/** Weakest four units by canvassing reach (wards, or the MCA ward's stations). Units without data are skipped. */
export function weakest(ws: Pick<Workspace, "scopeLevel" | "area">, p: Profile): { heading: string; cols: [string, string, string, string]; rows: WeakRow[] } {
  const ward = scopeWard(ws, p.wards);
  if (ward) {
    const rows = ward.contacts ? byLowestReach(stationsFor(ward)).slice(0, 4).map((st) => ({ id: st.id, name: st.name, reach: st.reach, c2: n(st.voters), c3: st.code, unitParam: st.id })) : [];
    return { heading: "Weakest Stations", cols: ["Station", "Reach", "Voters", "Code"], rows };
  }
  const rows = p.wards.filter((w) => w.contacts > 0).sort((a, b) => a.coverage - b.coverage).slice(0, 4)
    .map((w) => ({ id: w.id, name: w.name, reach: w.coverage, c2: String(w.volunteers), c3: `${w.sms}%`, unitParam: w.id }));
  return { heading: "Weakest Wards", cols: ["Ward", "Reach", "Agents", "SMS"], rows };
}

export interface Tile { label: string; value: string; delta: string; good: boolean }
/**
 * KPI strip (03 §9.1 gating): each tile needs its own capability; fallbacks (Events, Wards covered,
 * Days to poll) keep the strip at four.
 */
export function kpiTiles(input: {
  can: (cap: "supporters.read" | "messages.read" | "fieldops.read" | "donors.ledger.read" | "events.read") => boolean;
  p: Profile; raisedKes: number; agentsAdded: number; events: number; wardTotal: number; daysToPoll: number; electionLabel: string;
}): Tile[] {
  const { can, p } = input;
  const plural = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
  return ([
    can("supporters.read") && { label: "Supporters", value: n(p.supporters.total), delta: `▲ ${p.supporters.weekDelta} / wk`, good: p.supporters.weekDelta > 0 },
    can("messages.read") && { label: "SMS Delivery", value: p.sms.deliveryPct, delta: p.sms.deltaPts, good: p.sms.deltaPts.startsWith("▲") },
    can("fieldops.read") && { label: "Agents", value: String(p.agents.total + input.agentsAdded), delta: plural(p.agents.wardsCovered, "ward"), good: false },
    can("donors.ledger.read") && { label: "Raised", value: compact(input.raisedKes), delta: "KES · M-Pesa", good: false },
    can("events.read") && { label: "Events · 30d", value: String(input.events), delta: "rallies & barazas", good: false },
    { label: "Wards covered", value: `${p.agents.wardsCovered} / ${input.wardTotal}`, delta: input.wardTotal > p.agents.wardsCovered ? plural(input.wardTotal - p.agents.wardsCovered, "gap") : "all covered", good: false },
    { label: "Days to poll", value: String(input.daysToPoll), delta: input.electionLabel, good: false },
  ].filter(Boolean) as Tile[]).slice(0, 4);
}

export interface Step { key: string; label: string; detail: string; done: boolean; href: string; cta: string }
/** New-workspace checklist that replaces the hero (03 §9.1 edge case, Flow 8.1). */
export function onboarding(base: string, s: { contacts: number; teamInvited: boolean; agents: number; broadcasts: number }): { steps: Step[]; done: number } {
  const steps: Step[] = [
    { key: "import", label: "Import supporters", detail: "Upload a CSV; contacts start PENDING and get one opt-in SMS.", done: s.contacts > 0, href: `${base}/supporters`, cta: "Import CSV" },
    { key: "team", label: "Invite your team", detail: "Managers, finance and coordinators each get their own role.", done: s.teamInvited, href: `${base}/settings/team`, cta: "Invite" },
    { key: "agents", label: "Register field agents", detail: "Agents log canvassing by USSD or WhatsApp from day one.", done: s.agents > 0, href: `${base}/agents`, cta: "Register" },
    { key: "broadcast", label: "Send your first broadcast", detail: "Only opted-in supporters receive it; STOP is added for you.", done: s.broadcasts > 0, href: `${base}/messages`, cta: "Compose" },
  ];
  return { steps, done: steps.filter((x) => x.done).length };
}

/** "10 Aug 2027" from an ISO date. */
export function electionLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00+03:00");
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Nairobi" }).replace(/^0/, "");
}
