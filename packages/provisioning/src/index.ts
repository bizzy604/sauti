/**
 * @sauti/provisioning: the contract between the platform admin console (services/admin, F-20) and the
 * candidate app (services/web). Sauti staff provision an ACCOUNT (a candidate or organisation) on a plan,
 * and the first ACCOUNT_OWNER receives an invite (01 §3, 02 §262, 04 §334). There is no public sign-up.
 *
 * Invite tokens: in production the token is an opaque random string; the api stores the invite and the
 * BFF looks it up. In mock mode the two apps share no backend, so the mock token CARRIES the invite
 * payload (versioned, base64url JSON, checksummed against tampering by accident, NOT a security boundary).
 * The swap is mechanical: `decodeInvite(token)` becomes `GET /v1/invites/{token}`.
 */

export type PlanKey = "WARD" | "CONSTITUENCY" | "COUNTY" | "OFFICE";
export type AccountKind = "CANDIDATE" | "ORGANISATION";
export type AccountStatus = "INVITED" | "ACTIVE" | "SUSPENDED";

export interface PlanLimits {
  label: string;
  /** who the plan is for */
  fits: string;
  /** supporters + constituents across the account */
  contacts: number;
  /** workspace members (seats) per workspace */
  seats: number;
  /** ACTIVE campaign workspaces at once (archived ones are free) */
  campaigns: number;
  /** office workspaces */
  offices: number;
  /** monthly fee, KES (invoiced by Sauti staff at MVP, 01 §2 "no self-serve subscriptions") */
  monthlyKes: number;
}

/** Plan catalogue (MVP defaults; Sauti staff can override any limit per account). */
export const PLANS: Record<PlanKey, PlanLimits> = {
  WARD: { label: "Ward", fits: "MCA candidates", contacts: 10_000, seats: 5, campaigns: 1, offices: 1, monthlyKes: 15_000 },
  CONSTITUENCY: { label: "Constituency", fits: "MP candidates", contacts: 60_000, seats: 12, campaigns: 1, offices: 1, monthlyKes: 45_000 },
  COUNTY: { label: "County", fits: "Governor, Senator, Woman Rep", contacts: 400_000, seats: 30, campaigns: 2, offices: 1, monthlyKes: 120_000 },
  OFFICE: { label: "Office only", fits: "Sitting officials between elections", contacts: 50_000, seats: 8, campaigns: 0, offices: 1, monthlyKes: 20_000 },
};

/** The plan that fits a seat's scope (used to preselect the plan in the provisioning form). */
export function planForSeat(position: "GOVERNOR" | "SENATOR" | "WOMAN_REP" | "MP" | "MCA"): PlanKey {
  return position === "MCA" ? "WARD" : position === "MP" ? "CONSTITUENCY" : "COUNTY";
}

export interface AccountInvite {
  v: 1;
  inviteId: string;
  accountId: string;
  accountName: string;
  kind: AccountKind;
  plan: PlanKey;
  /** the person invited as ACCOUNT_OWNER */
  ownerName: string;
  /** email or E.164 phone (members invited by phone log in with it, 01 §3) */
  ownerContact: string;
  /** opening SMS wallet credit, KES cents (account-level wallet, 06 wallet default) */
  openingCreditCents: number;
  /** Sauti staff member who sent it */
  invitedBy: string;
  issuedAt: string;
  expiresAt: string;
}

export const INVITE_TTL_DAYS = 7;
const PREFIX = "sv1.";

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): string {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
/** FNV-1a, 8 hex chars: catches truncated or hand-edited links. */
function checksum(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function encodeInvite(invite: AccountInvite): string {
  const body = b64urlEncode(JSON.stringify(invite));
  return `${PREFIX}${body}.${checksum(body)}`;
}

export type InviteCheck =
  | { ok: true; invite: AccountInvite }
  | { ok: false; reason: "malformed" | "tampered" | "expired" | "revoked" };

/** Decode and validate an invite token at `now`. `revoked` lists invite ids the console revoked. */
export function decodeInvite(token: string, now: Date, revoked: readonly string[] = []): InviteCheck {
  if (!token.startsWith(PREFIX)) return { ok: false, reason: "malformed" };
  const [body, sum] = token.slice(PREFIX.length).split(".");
  if (!body || !sum) return { ok: false, reason: "malformed" };
  if (checksum(body) !== sum) return { ok: false, reason: "tampered" };
  let invite: AccountInvite;
  try {
    invite = JSON.parse(b64urlDecode(body)) as AccountInvite;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (invite.v !== 1 || !invite.accountId || !invite.accountName || !invite.expiresAt) return { ok: false, reason: "malformed" };
  if (revoked.includes(invite.inviteId)) return { ok: false, reason: "revoked" };
  if (Date.parse(invite.expiresAt) <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, invite };
}

export function inviteExpiry(issuedAt: Date): string {
  return new Date(issuedAt.getTime() + INVITE_TTL_DAYS * 86_400_000).toISOString();
}

/** User-facing copy per failure (one place so the console and the web agree). */
export const INVITE_ERRORS: Record<Exclude<InviteCheck, { ok: true }>["reason"], string> = {
  malformed: "This invite link is incomplete. Copy the whole link from the email or SMS.",
  tampered: "This invite link was changed after it was sent. Ask Sauti support for a new one.",
  expired: `This invite has expired (invites last ${INVITE_TTL_DAYS} days). Ask Sauti support to resend it.`,
  revoked: "This invite was withdrawn. Ask Sauti support if you think that's a mistake.",
};

/** Contact is an email or a Kenyan mobile in E.164. */
export function isValidOwnerContact(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || /^\+254[17]\d{8}$/.test(v.trim());
}

/** Wallet adjustment rules (F-20): credits need a reason; debits cannot take the balance below zero. */
export function applyAdjustment(balanceCents: number, deltaCents: number, reason: string): { ok: true; balanceCents: number } | { ok: false; error: string } {
  if (!Number.isInteger(deltaCents) || deltaCents === 0) return { ok: false, error: "Enter a non-zero amount." };
  if (reason.trim().length < 8) return { ok: false, error: "Give a reason (at least 8 characters); it goes in the audit log." };
  if (balanceCents + deltaCents < 0) return { ok: false, error: "A debit can't take the wallet below zero." };
  return { ok: true, balanceCents: balanceCents + deltaCents };
}
