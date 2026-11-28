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
  broadcasts: (typeof F.RECENT_BROADCASTS[number] & { status?: string })[];
  walletCents: number;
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
