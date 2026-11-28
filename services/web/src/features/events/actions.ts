"use client";
/**
 * Events mock mutations. Boundaries mirror 04 §5: POST /events, PATCH /events/{id}/logistics/{item},
 * POST /events/{id}/logistics, POST /events/{id}/rsvp-invite, POST /events/{id}/attendance.
 * Invite + attendance-note state lives in a feature store (the shared CampaignEvent type has no field for it).
 */
import { useSyncExternalStore } from "react";
import type { CampaignEvent, EventType } from "@/mocks/fixtures";
import { WALLET } from "@/mocks/fixtures";
import { getState, setState, uid } from "@/mocks/store";
import { now } from "@/lib/format";
import { daysBetween, shortDate } from "./calendar";

export const EVENT_TYPES: EventType[] = ["Rally", "Baraza", "Door-to-door", "Fundraiser", "Press conference"];

/* ---------- pure rules (tested) ---------- */
export interface InviteQuote { recipients: number; parts: number; costCents: number; balanceAfterCents: number; blocked: string | null }
/** One-part RSVP SMS to the ward's opted-in supporters; cost ceil to the whole shilling (R-5). */
export function inviteQuote(recipients: number, rateCents: number, walletCents: number): InviteQuote {
  const parts = 1;
  const costCents = Math.ceil((recipients * parts * rateCents) / 100) * 100;
  const blocked = recipients === 0 ? "No opted-in supporters in this ward" : costCents > walletCents ? "Top up required" : null;
  return { recipients, parts, costCents, balanceAfterCents: walletCents - costCents, blocked };
}

/** Attendance can be logged from the event day until 48 h after it. */
export function attendanceWindow(eventDate: string, today: string): "not_yet" | "open" | "locked" {
  const d = daysBetween(eventDate, today);
  return d < 0 ? "not_yet" : d <= 2 ? "open" : "locked";
}

export const rsvpLabel = (rsvp: number, expected: number) => {
  const k = (v: number) => (v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(v));
  return `${k(rsvp)}/${k(expected)}`;
};
export const fillColor = (pct: number) => (pct >= 60 ? "var(--green-700)" : pct >= 30 ? "var(--amber)" : "var(--brick)");

/* ---------- feature store ---------- */
interface EvExtra { invites: Record<string, string>; attendanceNotes: Record<string, string>; rsvpNotes: Record<string, string> }
let extra: EvExtra = { invites: {}, attendanceNotes: {}, rsvpNotes: {} };
const listeners = new Set<() => void>();
function setExtra(fn: (e: EvExtra) => Partial<EvExtra>) { extra = { ...extra, ...fn(extra) }; listeners.forEach((l) => l()); }
export function useEventExtra(): EvExtra {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => extra, () => extra);
}

/* ---------- mutations ---------- */
function patchEvent(id: string, fn: (e: CampaignEvent) => CampaignEvent) {
  setState((s) => ({ events: s.events.map((e) => (e.id === id ? fn(e) : e)) }));
}

export function toggleLogistic(eventId: string, idx: number) {
  patchEvent(eventId, (e) => ({ ...e, logistics: e.logistics.map((l, i) => (i === idx ? { ...l, done: !l.done } : l)) }));
}

export function addLogistic(eventId: string, label: string, owner: string) {
  if (!label.trim()) return;
  patchEvent(eventId, (e) => ({ ...e, logistics: [...e.logistics, { label: label.trim(), owner: owner.trim() || "Ops", done: false }] }));
}

export function logAttendance(eventId: string, count: number, notes: string) {
  patchEvent(eventId, (e) => ({ ...e, attendance: count }));
  setExtra((x) => ({ attendanceNotes: { ...x.attendanceNotes, [eventId]: notes } }));
}

export interface NewEvent { type: EventType; title: string; date: string; time: string; expected: string; ward: string; organiserId: string; rsvpNote: string }
export function createEvent(f: NewEvent): CampaignEvent {
  const org = getState().agents.find((a) => a.id === f.organiserId);
  const ev: CampaignEvent = {
    id: uid("ev"), date: f.date, type: f.type, title: f.title.trim(), ward: f.ward, time: f.time.trim() || "TBC",
    expected: Number(f.expected) || 0, rsvp: 0, organiser: org?.name ?? "Unassigned", orgPhone: org?.phone ?? "",
    logistics: [
      { label: "Venue booked & permit secured", owner: "Ops", done: false },
      { label: "PA system + stage", owner: "Logistics", done: false },
      { label: "Transport", owner: org ? org.name.split(" ")[0] + " " + org.name.split(" ")[1]?.[0] + "." : "Ops", done: false },
      { label: "Security & first aid", owner: "County", done: false },
    ],
  };
  setState((s) => ({ events: [...s.events, ev].sort((a, b) => a.date.localeCompare(b.date)) }));
  if (f.rsvpNote.trim()) setExtra((x) => ({ rsvpNotes: { ...x.rsvpNotes, [ev.id]: f.rsvpNote.trim() } }));
  return ev;
}

export function quoteFor(ev: CampaignEvent): InviteQuote {
  return inviteQuote(getState().profile.wardOptedIn[ev.ward] ?? 0, WALLET.smsRateCents, getState().walletCents);
}

/** Sends the RSVP invite as a one-part broadcast to the ward's opted-in supporters. Returns the broadcast id. */
export function sendRsvpInvite(ev: CampaignEvent): { ok: true; broadcastId: string } | { ok: false; reason: string } {
  const q = quoteFor(ev);
  if (q.blocked) return { ok: false, reason: q.blocked };
  const id = uid("brd");
  const body = `Habari {first_name}! Join ${ev.title}, ${shortDate(ev.date)} ${ev.time} in ${ev.ward}. Reply YES to RSVP.`;
  setState((s) => ({
    walletCents: s.walletCents - q.costCents,
    broadcasts: [{ id, title: `RSVP invite · ${ev.title}`, at: now().toISOString(), sent: q.recipients, rate: "—", channel: "SMS", costCents: q.costCents, status: "SENDING", body, sender: "EKUSI2027", parts: q.parts, audienceLabel: `${ev.ward} · opted-in`, wards: [ev.ward] }, ...s.broadcasts],
  }));
  setExtra((x) => ({ invites: { ...x.invites, [ev.id]: id } }));
  return { ok: true, broadcastId: id };
}
