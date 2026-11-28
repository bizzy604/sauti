"use client";
/**
 * In-process mock store (compressed-delivery mode, 06). Function boundaries mirror the API catalogue
 * in 04 §5 so swapping to the real client is mechanical. State is per-tab, reset on reload.
 *
 * Workspace isolation (D-03, 03 §6.3 "no tenant data survives a switch"): every key except `workspaces`
 * belongs to ONE workspace. The top-level keys are the active workspace's data; `activateWorkspace(slug)`
 * parks the current workspace's data and loads (or seeds) the next one, so screens keep reading
 * `st.contacts` etc. and can never see another workspace's rows.
 */
import { useSyncExternalStore } from "react";
import * as F from "./fixtures";
import { seedWorkspace, type WsData } from "./workspace-seed";

export type { Profile, WsData } from "./workspace-seed";

export interface State extends WsData {
  /** accounts the user belongs to (provisioned by Sauti staff; an accepted account invite appends here) */
  accounts: F.Account[];
  /** every workspace the user can see; Settings → Campaigns wizard appends here (session reads it) */
  workspaces: F.Workspace[];
  /** slug of the workspace whose data the top-level keys hold */
  activeSlug: string;
}

/** Broadcast as the store keeps it (fixture rows + ones created by the composer). */
export interface Broadcast {
  id: string; title: string; at: string; sent: number; rate: string; channel: string; costCents: number;
  status?: "SCHEDULED" | "SENDING" | "SENT" | "CANCELLED";
  body?: string; sender?: string; parts?: number; scheduledFor?: string; audienceLabel?: string; wards?: string[];
}

const DEFAULT_SLUG = "ekusi-senate-2027";
const WS_KEYS = [
  "contacts", "agents", "events", "donations", "unmatched", "issues", "incidents", "fieldLogs", "members", "broadcasts",
  "walletCents", "segments", "invites", "senderIds", "escalationRoutes", "erasureRequests", "settings", "profile",
] as const satisfies readonly (keyof WsData)[];

const pick = (s: State): WsData => Object.fromEntries(WS_KEYS.map((k) => [k, s[k]])) as unknown as WsData;

function initialState(): State {
  const workspaces = structuredClone(F.WORKSPACES);
  const first = workspaces.find((w) => w.slug === DEFAULT_SLUG)!;
  return { ...seedWorkspace(first), walletCents: F.ACCOUNT_WALLETS[first.accountId]!, accounts: structuredClone(F.ACCOUNTS), workspaces, activeSlug: DEFAULT_SLUG };
}

let state: State = initialState();
/** data of workspaces that are not active right now, keyed by slug */
let parked: Record<string, WsData> = {};
/**
 * SMS wallets of accounts whose workspaces are not active (06: the wallet is account-level). The active
 * workspace's `walletCents` IS its account's wallet; switching writes it back here and reads the next one.
 */
let wallets: Record<string, number> = { ...F.ACCOUNT_WALLETS };
const accountOf = (slug: string) => state.workspaces.find((w) => w.slug === slug)?.accountId;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function setState(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) };
  notify();
}
export function getState() { return state; }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => sel(state),
    () => sel(state),
  );
}

/**
 * Make `slug` the active workspace. Idempotent. With `silent` (used while rendering the workspace
 * layout, before any child reads the store) listeners are not called; the caller notifies after commit.
 */
export function activateWorkspace(slug: string, { silent = false } = {}): boolean {
  if (slug === state.activeSlug) return false;
  const ws = state.workspaces.find((w) => w.slug === slug);
  if (!ws) return false;
  const leaving = accountOf(state.activeSlug);
  if (leaving) wallets = { ...wallets, [leaving]: state.walletCents };
  parked = { ...parked, [state.activeSlug]: pick(state) };
  const resumed = ws.resumedFrom ? parked[ws.resumedFrom] ?? seedFor(ws.resumedFrom) : undefined;
  const next = parked[slug] ?? seedWorkspace(ws, resumed);
  const { [slug]: _taken, ...rest } = parked;
  void _taken;
  parked = rest;
  const walletCents = wallets[ws.accountId] ?? next.walletCents;
  wallets = { ...wallets, [ws.accountId]: walletCents };
  state = { ...state, ...next, walletCents, activeSlug: slug };
  if (!silent) notify();
  return true;
}

export const notifyStore = notify;

function seedFor(slug: string): WsData | undefined {
  const ws = state.workspaces.find((w) => w.slug === slug);
  return ws ? seedWorkspace(ws) : undefined;
}

/** Test helper: back to the initial seeded state. */
export function resetStore() {
  state = initialState();
  parked = {};
  wallets = { ...F.ACCOUNT_WALLETS };
  notify();
}

/** Opening/adjusted wallet of an account (used when a provisioned account is accepted). */
export function setAccountWallet(accountId: string, cents: number) {
  wallets = { ...wallets, [accountId]: cents };
  if (accountOf(state.activeSlug) === accountId) setState(() => ({ walletCents: cents }));
}
export const accountWallet = (accountId: string) => (accountOf(state.activeSlug) === accountId ? state.walletCents : wallets[accountId] ?? 0);

let seq = 100;
export const uid = (p: string) => `${p}_${++seq}`;
