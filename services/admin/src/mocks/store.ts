"use client";
/**
 * Console mock store (same pattern as services/web). Function boundaries in src/lib/actions.ts mirror the
 * platform-admin endpoints the api will expose (`/v1/admin/...`, 04 F-20), so the swap is mechanical.
 */
import { useSyncExternalStore } from "react";
import * as F from "./fixtures";

export interface State {
  accounts: F.AdminAccount[];
  invites: F.Invite[];
  ledger: F.LedgerEntry[];
  topups: F.TopupRequest[];
  senderIds: F.SenderIdRequest[];
  dsrs: F.Dsr[];
  audit: F.AuditEntry[];
}

const initial = (): State => ({
  accounts: structuredClone(F.ACCOUNTS), invites: structuredClone(F.INVITES), ledger: structuredClone(F.LEDGER),
  topups: structuredClone(F.TOPUPS), senderIds: structuredClone(F.SENDER_IDS), dsrs: structuredClone(F.DSRS), audit: structuredClone(F.AUDIT),
});

let state: State = initial();
const listeners = new Set<() => void>();

export function setState(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  listeners.forEach((l) => l());
}
export const getState = () => state;
export function resetStore() { state = initial(); listeners.forEach((l) => l()); }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => sel(state), () => sel(state));
}

let seq = 100;
export const uid = (p: string) => `${p}_${++seq}`;
