/**
 * Break-glass support access (F-20; 03 §9.12 "support access to tenant data is a separate break-glass flow").
 * Staff never see supporter rows by default (RLS). To help a candidate, a staff member requests time-boxed,
 * read-only access to ONE workspace; a DIFFERENT staff member must approve it (four-eyes); the account owner
 * is notified; every step is audited; the grant expires on its own and can be revoked early.
 * Pure functions (no store): tested in access.test.ts. The api enforces the same rules server-side.
 */

export type AccessScope = "CONTACTS_MESSAGES" | "FIELD_EVENTS" | "FULL_READ";
export type AccessStatus = "PENDING" | "APPROVED" | "DENIED" | "REVOKED" | "EXPIRED";

export const SCOPES: Record<AccessScope, { label: string; detail: string }> = {
  CONTACTS_MESSAGES: { label: "Read-only contacts & messages", detail: "Supporter list, consent history, broadcasts and delivery reports" },
  FIELD_EVENTS: { label: "Read-only field ops & events", detail: "Field logs, incidents, agents, events and attendance" },
  FULL_READ: { label: "Full read-only", detail: "Everything in the workspace except donor amounts; no writes, no sends" },
};

/** Allowed grant lengths, minutes. Longer access needs a new request (and a new approval). */
export const DURATIONS = [30, 60, 240] as const;
export type Duration = (typeof DURATIONS)[number];
export const durationLabel = (m: number) => (m < 60 ? `${m} min` : `${m / 60} h`);

export interface AccessRequest {
  id: string;
  accountId: string;
  workspace: string;
  scope: AccessScope;
  durationMin: Duration;
  ticket: string;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  status: Exclude<AccessStatus, "EXPIRED">;
  decidedBy?: string;
  decidedAt?: string;
  denyReason?: string;
  /** set on approval: decidedAt + duration */
  expiresAt?: string;
  revokedBy?: string;
  revokedAt?: string;
  /** when the account owner was told (email); set on approval */
  ownerNotifiedAt?: string;
}

export interface AccessInput { workspace: string; scope: AccessScope | null; durationMin: number | null; ticket: string; reason: string }

export const TICKET_RE = /^SUP-\d{3,6}$/;
export const MIN_REASON = 20;

/** First problem with a request form, or null when it can be submitted. Shown as the submit button label. */
export function requestBlocker(i: AccessInput): string | null {
  if (!i.workspace) return "Choose a workspace";
  if (!i.scope) return "Choose a scope";
  if (!i.durationMin || !(DURATIONS as readonly number[]).includes(i.durationMin)) return "Choose a duration";
  if (!TICKET_RE.test(i.ticket.trim().toUpperCase())) return "Add the ticket ref, e.g. SUP-1234";
  if (i.reason.trim().length < MIN_REASON) return `Explain why (at least ${MIN_REASON} characters)`;
  return null;
}

/** Status at `now`: an approved grant past its expiry reads EXPIRED (nothing has to run for it to lapse). */
export function statusAt(r: AccessRequest, now: Date): AccessStatus {
  if (r.status === "APPROVED" && r.expiresAt && Date.parse(r.expiresAt) <= now.getTime()) return "EXPIRED";
  return r.status;
}

/** True while the grant lets the staff member see tenant data. */
export const isLive = (r: AccessRequest, now: Date) => statusAt(r, now) === "APPROVED";

type Result = { ok: true; request: AccessRequest } | { ok: false; error: string };

/** Four-eyes: only a PENDING request, and never by the person who asked for it. */
export function canDecide(r: AccessRequest, actor: string): { ok: true } | { ok: false; error: string } {
  if (r.status !== "PENDING") return { ok: false, error: "This request was already decided." };
  if (r.requestedBy === actor) return { ok: false, error: "You can't approve your own request. Another staff member must decide it." };
  return { ok: true };
}

export function approve(r: AccessRequest, actor: string, at: Date): Result {
  const c = canDecide(r, actor);
  if (!c.ok) return c;
  const expiresAt = new Date(at.getTime() + r.durationMin * 60_000).toISOString();
  return { ok: true, request: { ...r, status: "APPROVED", decidedBy: actor, decidedAt: at.toISOString(), expiresAt, ownerNotifiedAt: at.toISOString() } };
}

export function deny(r: AccessRequest, actor: string, at: Date, reason: string): Result {
  const c = canDecide(r, actor);
  if (!c.ok) return c;
  if (reason.trim().length < 8) return { ok: false, error: "Say why it's denied (at least 8 characters)." };
  return { ok: true, request: { ...r, status: "DENIED", decidedBy: actor, decidedAt: at.toISOString(), denyReason: reason.trim() } };
}

/** Anyone on staff can end a live grant early (the requester included: closing access is always safe). */
export function revoke(r: AccessRequest, actor: string, at: Date): Result {
  if (!isLive(r, at)) return { ok: false, error: "Only a live grant can be revoked." };
  return { ok: true, request: { ...r, status: "REVOKED", revokedBy: actor, revokedAt: at.toISOString() } };
}

/** "42m 10s left" for a live grant; null otherwise. */
export function timeLeft(r: AccessRequest, now: Date): string | null {
  if (!isLive(r, now) || !r.expiresAt) return null;
  const ms = Date.parse(r.expiresAt) - now.getTime();
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), s = Math.floor((ms % 60_000) / 1000);
  return h ? `${h}h ${String(m).padStart(2, "0")}m left` : `${m}m ${String(s).padStart(2, "0")}s left`;
}

export const STATUS_BADGE_ACCESS: Record<AccessStatus, string> = { PENDING: "b-amber", APPROVED: "b-green", DENIED: "b-red", REVOKED: "b-grey", EXPIRED: "b-grey" };
