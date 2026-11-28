"use client";
/**
 * Messages mutations against the in-process mock store. Function boundaries mirror 04 §5:
 * POST /broadcasts, POST /broadcasts/{id}/cancel, POST /segments, POST /wa-templates.
 */
import { useSyncExternalStore } from "react";
import { getState, setState, uid } from "@/mocks/store";
import { now } from "@/lib/format";
import type { MsgBroadcast } from "./report";
import { WA_TEMPLATES, type WaTemplate } from "./templates";

export interface CreateBroadcastInput {
  title: string; body: string; channel: "SMS" | "WhatsApp" | "SMS + WA"; sender: string; recipients: number; waRecipients: number;
  parts: number; segments: number; costCents: number; audienceLabel: string; wards: string[]; scheduledFor?: string;
}

/** POST /broadcasts. Immediate sends debit the wallet; scheduled sends reserve nothing in the mock. */
export function createBroadcast(i: CreateBroadcastInput): string {
  const id = uid("brd");
  const b: MsgBroadcast = {
    id, title: i.title, at: now().toISOString(), sent: i.recipients + i.waRecipients, rate: "—", channel: i.channel, costCents: i.costCents,
    status: i.scheduledFor ? "SCHEDULED" : "SENDING", body: i.body, sender: i.sender, parts: i.parts, scheduledFor: i.scheduledFor,
    audienceLabel: i.audienceLabel, wards: i.wards, recipients: i.recipients + i.waRecipients, waRecipients: i.waRecipients,
    delivered: 0, failed: 0, segments: i.segments,
  };
  setState((s) => ({
    broadcasts: [b, ...s.broadcasts],
    walletCents: i.scheduledFor ? s.walletCents : s.walletCents - i.costCents,
  }));
  return id;
}

function patch(id: string, fn: (b: MsgBroadcast) => Partial<MsgBroadcast>) {
  setState((s) => ({ broadcasts: s.broadcasts.map((b) => (b.id === id ? { ...b, ...fn(b as MsgBroadcast) } : b)) }));
}

/** One progress tick of the simulated gateway hand-off (SSE `broadcast:{id}` stand-in). ~3.1% fail. */
export function tickBroadcast(id: string): boolean {
  const b = getState().broadcasts.find((x) => x.id === id) as MsgBroadcast | undefined;
  if (!b || b.status !== "SENDING") return false;
  const total = b.recipients ?? b.sent;
  const failTarget = Math.round(total * 0.031);
  const step = Math.max(1, Math.round(total / 28));
  const processed = Math.min(total, (b.delivered ?? 0) + (b.failed ?? 0) + step);
  const failed = Math.min(failTarget, Math.round((processed / Math.max(1, total)) * failTarget));
  const done = processed >= total;
  patch(id, () => ({
    delivered: processed - failed, failed,
    ...(done ? { status: "SENT" as const, rate: (((total - failed) / Math.max(1, total)) * 100).toFixed(1) + "%" } : {}),
  }));
  return !done;
}

/** "Stop remaining": cancel still-queued deliveries; refund their share of the reservation. */
export function stopRemaining(id: string) {
  const b = getState().broadcasts.find((x) => x.id === id) as MsgBroadcast | undefined;
  if (!b || b.status !== "SENDING") return;
  const total = b.recipients ?? b.sent;
  const processed = (b.delivered ?? 0) + (b.failed ?? 0);
  const refund = Math.floor(((total - processed) / Math.max(1, total)) * b.costCents / 100) * 100;
  patch(id, () => ({ status: "CANCELLED", costCents: b.costCents - refund, rate: processed ? (((b.delivered ?? 0) / processed) * 100).toFixed(1) + "%" : "—" }));
  setState((s) => ({ walletCents: s.walletCents + refund }));
}

/** POST /broadcasts/{id}/cancel for a scheduled send (allowed until 5 min before dispatch). */
export function cancelScheduled(id: string) {
  patch(id, () => ({ status: "CANCELLED" }));
}

export function saveSegment(name: string, wards: string[], tags: string[]): string {
  const id = uid("seg");
  setState((s) => ({ segments: [...s.segments, { id, name: name.trim(), wards, tags }] }));
  return id;
}

/* ---- WhatsApp templates (local list; the store has no template key) ---- */
let templates: WaTemplate[] = structuredClone(WA_TEMPLATES);
const listeners = new Set<() => void>();
export function useTemplates(): WaTemplate[] {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => templates, () => templates);
}
export function submitTemplate(t: Pick<WaTemplate, "name" | "category" | "language" | "body">) {
  templates = [{ ...t, id: uid("wat"), status: "PENDING", submittedAt: "Jun 28", defaults: [] }, ...templates];
  listeners.forEach((l) => l());
}
