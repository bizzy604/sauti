"use client";
/**
 * Settings mutations against the in-process mock store. Function names mirror the API catalogue (03 §9.10):
 * POST /invites, PATCH/DELETE /members/{id}, POST /accounts/{acc}/workspaces, …/archive, POST /sender-ids,
 * PATCH /compliance, PATCH /settings, CRUD /escalation-routes, PUT /templates/crm-resolution.
 */
import type { Role } from "@sauti/rbac";
import { MOCK_NOW, type Workspace } from "@/mocks/fixtures";
import { getState, setState, uid, type State } from "@/mocks/store";
import { AREA_SUFFIX, POSITIONS, SCOPE_LEVEL, markFor, seatConflict, slugify, type PositionKey } from "./logic";

export type Route = State["escalationRoutes"][number];

export function invite(to: string, role: Role) {
  setState((s) => ({ invites: [...s.invites, { id: uid("inv"), to, role, sentAt: MOCK_NOW.toISOString() }] }));
}
export function revokeInvite(id: string) {
  setState((s) => ({ invites: s.invites.filter((i) => i.id !== id) }));
}
export function changeRole(memberId: string, role: Role) {
  setState((s) => ({ members: s.members.map((m) => (m.id === memberId ? { ...m, role } : m)) }));
}
export function removeMember(memberId: string) {
  setState((s) => ({ members: s.members.filter((m) => m.id !== memberId) }));
}

export type CreateResult = { ok: true; workspace: Workspace } | { ok: false; error: "seat-already-active"; existing: Workspace };

export function createCampaign(input: { accountId: string; position: PositionKey; area: string; name: string; electionDate: string; resumeFrom: string | null }): CreateResult {
  const pos = POSITIONS.find((p) => p.key === input.position)!;
  const area = `${input.area} ${AREA_SUFFIX[pos.unit]}`;
  const all = getState().workspaces;
  const existing = seatConflict(all, input.accountId, input.position, area);
  if (existing) return { ok: false, error: "seat-already-active", existing };
  const resumed = input.resumeFrom ? all.find((w) => w.id === input.resumeFrom) : undefined;
  const name = input.name.trim();
  const workspace: Workspace = {
    id: uid("ws"), slug: slugify(name, all.map((w) => w.slug)), name, accountId: input.accountId, kind: "CAMPAIGN", status: "ACTIVE",
    position: input.position, scopeLevel: SCOPE_LEVEL[pos.unit], area, electionDate: input.electionDate,
    officeTitle: pos.office, candidateName: name.split(/\s+[—–-]\s+|\s+for\s+/i)[0]!.trim(), role: "OWNER",
    mark: markFor(name), markBg: "#0A3F2A", markFg: "#F2EBDC", contacts: resumed?.contacts ?? 0, team: 1, ussdCode: "*384*27#",
    ...(resumed ? { resumedFrom: resumed.slug } : {}),
  };
  setState((s) => ({ workspaces: [...s.workspaces, workspace] }));
  return { ok: true, workspace };
}

export function createOffice(input: { accountId: string; officeTitle: string; area: string; name: string; candidateName: string }): Workspace {
  const all = getState().workspaces;
  const ws: Workspace = {
    id: uid("ws"), slug: slugify(input.name, all.map((w) => w.slug)), name: input.name.trim(), accountId: input.accountId, kind: "OFFICE", status: "ACTIVE",
    scopeLevel: "COUNTY", area: input.area, electionDate: "2027-08-10", officeTitle: input.officeTitle, candidateName: input.candidateName,
    role: "OWNER", mark: "OF", markBg: "#2A6F9E", markFg: "#FFFFFF", contacts: 0, team: 1, ussdCode: "*384*27#",
  };
  setState((s) => ({ workspaces: [...s.workspaces, ws] }));
  return ws;
}

export function archiveWorkspace(id: string) {
  setState((s) => ({ workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, status: "ARCHIVED" as const } : w)) }));
}

export function requestSenderId(value: string, purpose: string) {
  setState((s) => ({ senderIds: [...s.senderIds, { value, status: "PENDING", purpose }] }));
}

export function updateSettings(patch: Partial<State["settings"]>) {
  setState((s) => ({ settings: { ...s.settings, ...patch } }));
}

/** Completes a DPA erasure: the request is marked DONE and the matching contact is hard-deleted from the list. */
export function markErasureDone(id: string) {
  setState((s) => {
    const req = s.erasureRequests.find((r) => r.id === id);
    return {
      erasureRequests: s.erasureRequests.map((r) => (r.id === id ? { ...r, status: "DONE" as const } : r)),
      contacts: req ? s.contacts.filter((c) => c.phone !== req.phone) : s.contacts,
    };
  });
}

export function saveRoute(route: Route) {
  setState((s) => ({
    escalationRoutes: s.escalationRoutes.some((r) => r.id === route.id)
      ? s.escalationRoutes.map((r) => (r.id === route.id ? route : r))
      : [...s.escalationRoutes, route],
  }));
}
export function deleteRoute(id: string) {
  setState((s) => ({ escalationRoutes: s.escalationRoutes.filter((r) => r.id !== id) }));
}
