"use client";
/**
 * Field Ops mock mutations (function boundaries mirror 04 §5: POST /field-sandbox/*, /incidents/{id}/escalate|ack|close).
 * The incident timeline lives in a feature-level store keyed by incident id (the shared store's incident
 * type has no timeline field); it is what the incident modal renders.
 */
import { useSyncExternalStore } from "react";
import type { Agent, FieldLog } from "@/mocks/fixtures";
import { MOCK_NOW } from "@/mocks/fixtures";
import { getState, setState, uid } from "@/mocks/store";
import { now } from "@/lib/format";
import type { UssdEmit } from "./ussd";

export type Incident = ReturnType<typeof getState>["incidents"][number];
export type IncidentStatus = Incident["status"];

export const INCIDENT_TITLES: Record<string, string> = {
  Violence: "Violence reported", "Access blocked": "Access blocked to campaign activity", Supplies: "Supplies needed", Other: "Incident reported",
};
const KIND_CODE: Record<string, string> = { Violence: "VIOLENCE", "Access blocked": "ACCESS_BLOCKED", Supplies: "SUPPLIES", Other: "OTHER" };
const SEVERITY: Record<string, string> = { Violence: "HIGH", "Access blocked": "HIGH", Supplies: "MEDIUM", Other: "MEDIUM" };

/* ---------- incident timeline (feature store) ---------- */
export interface TimelineEntry { at: string; dot: string; text: string }
let timelines: Record<string, TimelineEntry[]> = {
  inc1: [{ at: new Date(MOCK_NOW.getTime() - 9 * 60_000).toISOString(), dot: "#A23A2E", text: "Reported via WhatsApp by Nakwawi Lochoro" }],
};
const listeners = new Set<() => void>();
function pushTimeline(id: string, e: Omit<TimelineEntry, "at">) {
  timelines = { ...timelines, [id]: [...(timelines[id] ?? []), { at: now().toISOString(), ...e }] };
  listeners.forEach((l) => l());
}
export function useTimeline(id: string | null): TimelineEntry[] {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => (id ? timelines[id] ?? EMPTY : EMPTY),
    () => (id ? timelines[id] ?? EMPTY : EMPTY),
  );
}
const EMPTY: TimelineEntry[] = [];

/* ---------- logs from the simulators ---------- */
const initialsOf = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export function describeLog(e: UssdEmit, note?: string): { type: FieldLog["type"]; detail: string } {
  if (e.kind === "incident") return { type: "Incident", detail: `${e.ward} · ${e.incidentKind.toLowerCase()}${note ? ` · ${note}` : ""}` };
  const t = (["Canvassing", "Rally", "Incident", "Other"].includes(e.type) ? e.type : "Other") as FieldLog["type"];
  if (t === "Other") return { type: t, detail: `${e.ward} · ${note || "other report"}` };
  const count = (e.count ?? 0).toLocaleString("en-KE");
  return { type: t, detail: `${e.ward} · ${count} ${t === "Rally" ? "attended" : "reached"}${e.sentiment ? ` · ${e.sentiment}` : ""}${note ? ` · ${note}` : ""}` };
}

/** Append a sandbox log (and an incident for the incident path). Returns the new log id. */
export function recordFieldLog(agent: Agent, channel: FieldLog["channel"], e: UssdEmit, note?: string): string {
  const id = uid("fl");
  const at = now().toISOString();
  const { type, detail } = describeLog(e, note);
  let incidentId: string | undefined;
  if (e.kind === "incident") {
    incidentId = uid("inc");
    const inc: Incident = {
      id: incidentId, kind: KIND_CODE[e.incidentKind] ?? "OTHER", severity: SEVERITY[e.incidentKind] ?? "MEDIUM",
      title: INCIDENT_TITLES[e.incidentKind] ?? "Incident reported", agent: agent.name, ward: e.ward,
      detail: note ?? "", channel, at, status: "OPEN", routes: [],
    };
    setState((s) => ({ incidents: [inc, ...s.incidents] }));
    pushTimeline(incidentId, { dot: "#A23A2E", text: `Reported via ${channel === "USSD" ? "USSD" : "WhatsApp"} by ${agent.name}` });
  }
  const log: FieldLog = { id, initials: initialsOf(agent.name), avBg: agent.avBg, avFg: agent.avFg, name: agent.name, type, detail, at, channel, incidentId };
  setState((s) => ({
    fieldLogs: [log, ...s.fieldLogs],
    agents: s.agents.map((a) => (a.id === agent.id ? { ...a, logs: a.logs + 1, lastSeen: "just now", reached: a.reached + (e.kind === "log" && e.type === "Canvassing" ? e.count ?? 0 : 0) } : a)),
  }));
  return id;
}

/* ---------- incident lifecycle ---------- */
function patchIncident(id: string, patch: Partial<Incident>) {
  setState((s) => ({ incidents: s.incidents.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
}

export function escalateIncident(id: string, routeIds: string[], note: string, by: string): { ok: true } | { ok: false; reason: string } {
  const inc = getState().incidents.find((i) => i.id === id);
  if (!inc) return { ok: false, reason: "Incident not found" };
  if (inc.status !== "OPEN") return { ok: false, reason: `Already ${inc.status.toLowerCase()}` }; // 409 in the real API
  if (routeIds.length === 0) return { ok: false, reason: "Select a route" };
  const names = getState().escalationRoutes.filter((r) => routeIds.includes(r.id)).map((r) => r.name);
  patchIncident(id, { status: "ESCALATED", routes: routeIds });
  pushTimeline(id, { dot: "#C98A2E", text: `Escalated by ${by} to ${names.join(", ")}${note.trim() ? ` · "${note.trim()}"` : ""}` });
  return { ok: true };
}

export function acknowledgeIncident(id: string, by: string) {
  patchIncident(id, { status: "ACKNOWLEDGED" });
  pushTimeline(id, { dot: "#2A6F9E", text: `Acknowledged by ${by}` });
}

export function closeIncident(id: string, resolution: string, by: string): { ok: true } | { ok: false; reason: string } {
  if (!resolution.trim()) return { ok: false, reason: "Add a resolution note" };
  patchIncident(id, { status: "CLOSED" });
  pushTimeline(id, { dot: "#857C6B", text: `Closed by ${by} · "${resolution.trim()}"` });
  return { ok: true };
}

/* ---------- stats (workspace aggregates + live store deltas) ---------- */
/**
 * Logs today = the workspace's logs before the feed rows the store holds, plus those rows
 * (design dataset: 208 + 6 = 214, +32 + 6 = +38 last hour, as the prototype shows).
 */
export function fieldStats(logs: FieldLog[], incidents: Incident[], base: { logsTodayBase: number; logsLastHour: number } = getState().profile.field) {
  const t = now().getTime();
  const lastHour = logs.filter((l) => t - new Date(l.at).getTime() <= 60 * 60_000).length;
  const open = incidents.filter((i) => i.status !== "CLOSED");
  return {
    logsToday: base.logsTodayBase + logs.length,
    lastHour: base.logsLastHour + lastHour,
    openIncidents: open.length,
    needReview: open.filter((i) => i.status === "OPEN").length,
    viaUssd: logs.filter((l) => l.channel === "USSD").length,
    viaWa: logs.filter((l) => l.channel === "WHATSAPP").length,
  };
}
