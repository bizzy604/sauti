"use client";
/**
 * In-process mock store (compressed-delivery mode, 06). Function boundaries mirror the API catalogue
 * in 04 §5 so swapping to the real client is mechanical. State is per-tab, reset on reload.
 */
import { useSyncExternalStore } from "react";
import * as F from "./fixtures";

export interface State {
  contacts: F.Contact[];
  agents: F.Agent[];
  events: F.CampaignEvent[];
  donations: F.Donation[];
  unmatched: typeof F.UNMATCHED;
  issues: F.Issue[];
  incidents: typeof F.INCIDENTS;
  fieldLogs: F.FieldLog[];
  members: typeof F.MEMBERS;
  broadcasts: Broadcast[];
  walletCents: number;
  /** every workspace the user can see; Settings → Campaigns wizard appends here (session reads it) */
  workspaces: F.Workspace[];
  segments: { id: string; name: string; wards: string[]; tags: string[] }[];
  invites: { id: string; to: string; role: F.Workspace["role"]; sentAt: string }[];
  senderIds: { value: string; status: string; purpose?: string }[];
  escalationRoutes: typeof F.ESCALATION_ROUTES;
  erasureRequests: { id: string; requester: string; phone: string; receivedAt: string; status: "PENDING" | "DONE" }[];
  /** Field settings + compliance toggles (Settings), read by Messages/CRM/Donors/Mobile */
  settings: {
    optInKeyword: string; optOutLine: string; fundraisingGoalKes: number; anonymiseLogs: boolean;
    crmTemplate: string; wardTargets: Record<string, number>;
  };
  /** CRM issues logged in the office workspace stay in `issues`; dev role-preview stays in session */
}

/** Broadcast as the store keeps it (fixture rows + ones created by the composer). */
export interface Broadcast {
  id: string; title: string; at: string; sent: number; rate: string; channel: string; costCents: number;
  status?: "SCHEDULED" | "SENDING" | "SENT" | "CANCELLED";
  body?: string; sender?: string; parts?: number; scheduledFor?: string; audienceLabel?: string; wards?: string[];
}

let state: State = {
  contacts: structuredClone(F.CONTACTS),
  agents: structuredClone(F.AGENTS),
  events: structuredClone(F.EVENTS),
  donations: structuredClone(F.DONATIONS),
  unmatched: structuredClone(F.UNMATCHED),
  issues: structuredClone(F.ISSUES),
  incidents: structuredClone(F.INCIDENTS),
  fieldLogs: structuredClone(F.FIELD_LOGS),
  members: structuredClone(F.MEMBERS),
  broadcasts: structuredClone(F.RECENT_BROADCASTS),
  walletCents: F.WALLET.balanceCents,
  workspaces: structuredClone(F.WORKSPACES),
  segments: [{ id: "seg_youth_central", name: "Youth · Turkana Central", wards: ["Lodwar Township", "Kanamkemer", "Kalokol"], tags: ["youth"] }],
  invites: [],
  senderIds: structuredClone(F.SENDER_IDS),
  escalationRoutes: structuredClone(F.ESCALATION_ROUTES),
  erasureRequests: [
    { id: "er1", requester: "Mary Ekomwa", phone: "+254711482097", receivedAt: new Date(F.MOCK_NOW.getTime() - 5 * 3_600_000).toISOString(), status: "PENDING" },
  ],
  settings: {
    optInKeyword: "EKUSI", optOutLine: " STOP? SMS STOP to " + F.WALLET.shortcode, fundraisingGoalKes: 6_000_000, anonymiseLogs: true,
    crmTemplate: "Habari {first_name}, your {category} request in {ward} has been resolved. Asante, {office_title} {candidate_name}.",
    wardTargets: {},
  },
};

const listeners = new Set<() => void>();
export function setState(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  listeners.forEach((l) => l());
}
export function getState() { return state; }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => sel(state),
    () => sel(state),
  );
}

let seq = 100;
export const uid = (p: string) => `${p}_${++seq}`;
