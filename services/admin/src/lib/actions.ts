/**
 * Platform-admin actions (F-20). Every mutation writes an audit entry (01 F-20 "all actions audited").
 * Pure over the store; tested in actions.test.ts. Endpoint each one stands in for is noted.
 */
import { PLANS, applyAdjustment, encodeInvite, inviteExpiry, isValidOwnerContact, type AccountKind, type PlanKey, type PlanLimits } from "@sauti/provisioning";
import { normalizeKenyanMobile } from "@sauti/phone-ke";
import { MOCK_NOW, type AdminAccount, type Invite, type SenderIdRequest } from "@/mocks/fixtures";
import { actingStaff, getState, setState, uid } from "@/mocks/store";

const now = () => MOCK_NOW;
const audit = (action: string, detail: string, accountId?: string) =>
  setState((s) => ({ audit: [{ id: uid("au"), at: now().toISOString(), actor: actingStaff().name, action, accountId, detail }, ...s.audit] }));
const kes = (cents: number) => "KES " + Math.round(cents / 100).toLocaleString("en-KE");

/** Email as typed, or a Kenyan mobile normalised to E.164; null when neither. */
export function normaliseOwnerContact(raw: string): string | null {
  const v = raw.trim();
  if (v.includes("@")) return isValidOwnerContact(v) ? v.toLowerCase() : null;
  const p = normalizeKenyanMobile(v);
  return p.ok ? p.e164 : null;
}

export interface ProvisionInput { name: string; kind: AccountKind; plan: PlanKey; ownerName: string; ownerContact: string; openingCreditCents: number; notes: string }

/** What is still missing before "Provision & send invite" can run (null = ready). Shown as the button label. */
export function provisionBlocker(i: ProvisionInput): string | null {
  if (!i.name.trim()) return "Add the account name";
  if (!i.ownerName.trim()) return "Add the owner's name";
  if (!normaliseOwnerContact(i.ownerContact)) return "Add a valid email or +254 mobile";
  if (!Number.isInteger(i.openingCreditCents) || i.openingCreditCents < 0) return "Opening credit must be zero or more";
  const dup = getState().accounts.find((a) => a.name.trim().toLowerCase() === i.name.trim().toLowerCase());
  if (dup) return `An account called “${dup.name}” already exists`;
  return null;
}

/** `POST /v1/admin/accounts` + account invite (04 §334 provisioning). */
export function provisionAccount(i: ProvisionInput): { account: AdminAccount; invite: Invite } {
  const block = provisionBlocker(i);
  if (block) throw new Error(block);
  const contact = normaliseOwnerContact(i.ownerContact)!;
  const account: AdminAccount = {
    id: uid("acc"), name: i.name.trim(), kind: i.kind, plan: i.plan, status: "INVITED", ownerName: i.ownerName.trim(), ownerContact: contact,
    createdAt: now().toISOString(), overrides: {}, walletCents: i.openingCreditCents, smsSent30d: 0, workspaces: [], notes: i.notes.trim(),
  };
  const invite = issueInvite(account);
  setState((s) => ({
    accounts: [account, ...s.accounts],
    invites: [invite, ...s.invites],
    ledger: i.openingCreditCents ? [{ id: uid("led"), accountId: account.id, at: now().toISOString(), deltaCents: i.openingCreditCents, reason: "Opening credit", by: actingStaff().name, kind: "OPENING" as const }, ...s.ledger] : s.ledger,
  }));
  audit("account.provision", `${PLANS[i.plan].label} plan · invite by ${invite.channel === "SMS" ? "SMS" : "email"} to ${contact} · ${kes(i.openingCreditCents)} opening credit`, account.id);
  return { account, invite };
}

function issueInvite(a: AdminAccount): Invite {
  const id = uid("inv");
  const issued = now();
  const expiresAt = inviteExpiry(issued);
  const token = encodeInvite({
    v: 1, inviteId: id, accountId: a.id, accountName: a.name, kind: a.kind, plan: a.plan, ownerName: a.ownerName, ownerContact: a.ownerContact,
    openingCreditCents: a.walletCents, invitedBy: `${actingStaff().name} (Sauti)`, issuedAt: issued.toISOString(), expiresAt,
  });
  return { id, accountId: a.id, token, ownerContact: a.ownerContact, issuedAt: issued.toISOString(), expiresAt, status: "PENDING", channel: a.ownerContact.startsWith("+") ? "SMS" : "EMAIL" };
}

/** `POST /v1/admin/accounts/{id}/invites/resend`: revokes the open invite and issues a fresh 7-day one. */
export function resendInvite(accountId: string): Invite {
  const a = getState().accounts.find((x) => x.id === accountId);
  if (!a) throw new Error("No such account");
  if (a.status !== "INVITED") throw new Error("The owner already accepted; there is nothing to resend.");
  const fresh = issueInvite(a);
  setState((s) => ({ invites: [fresh, ...s.invites.map((v) => (v.accountId === accountId && v.status === "PENDING" ? { ...v, status: "REVOKED" as const } : v))] }));
  audit("invite.resend", `New invite to ${a.ownerContact}; the previous link no longer works`, accountId);
  return fresh;
}

/** `DELETE /v1/admin/invites/{id}` */
export function revokeInvite(inviteId: string) {
  const inv = getState().invites.find((v) => v.id === inviteId);
  if (!inv || inv.status !== "PENDING") return;
  setState((s) => ({ invites: s.invites.map((v) => (v.id === inviteId ? { ...v, status: "REVOKED" as const } : v)) }));
  audit("invite.revoke", `Invite to ${inv.ownerContact} withdrawn`, inv.accountId);
}

/** Mock of the api's webhook when the owner accepts in the candidate app (no shared backend in mock mode). */
export function markInviteAccepted(inviteId: string) {
  const inv = getState().invites.find((v) => v.id === inviteId);
  if (!inv || inv.status !== "PENDING") return;
  setState((s) => ({
    invites: s.invites.map((v) => (v.id === inviteId ? { ...v, status: "ACCEPTED" as const } : v)),
    accounts: s.accounts.map((a) => (a.id === inv.accountId && a.status === "INVITED" ? { ...a, status: "ACTIVE" as const } : a)),
  }));
  audit("invite.accepted", `Owner accepted (${inv.ownerContact})`, inv.accountId);
}

/** Effective limits: plan defaults with per-account overrides. */
export function limitsOf(a: AdminAccount): PlanLimits {
  return { ...PLANS[a.plan], ...a.overrides };
}

/** `PATCH /v1/admin/accounts/{id}` plan + overrides. Refuses a downgrade the account already exceeds. */
export function changePlan(accountId: string, plan: PlanKey, overrides: AdminAccount["overrides"]): { ok: true } | { ok: false; error: string } {
  const a = getState().accounts.find((x) => x.id === accountId);
  if (!a) return { ok: false, error: "No such account" };
  const next = { ...PLANS[plan], ...overrides };
  const contacts = a.workspaces.reduce((t, w) => t + w.contacts, 0);
  const activeCampaigns = a.workspaces.filter((w) => w.kind === "CAMPAIGN" && w.status === "ACTIVE").length;
  if (contacts > next.contacts) return { ok: false, error: `This account holds ${contacts.toLocaleString("en-KE")} contacts; the new limit is ${next.contacts.toLocaleString("en-KE")}. Raise the contacts override or pick a bigger plan.` };
  if (activeCampaigns > next.campaigns) return { ok: false, error: `This account has ${activeCampaigns} active campaign(s); the new limit is ${next.campaigns}. Archive one first.` };
  setState((s) => ({ accounts: s.accounts.map((x) => (x.id === accountId ? { ...x, plan, overrides } : x)) }));
  const ov = Object.entries(overrides).map(([k, v]) => `${k}=${v}`).join(", ");
  audit("account.plan", `${PLANS[a.plan].label} → ${PLANS[plan].label}${ov ? ` · overrides ${ov}` : ""}`, accountId);
  return { ok: true };
}

/** `POST /v1/admin/accounts/{id}/wallet/adjust` (credit or debit with a reason). */
export function adjustWallet(accountId: string, deltaCents: number, reason: string): { ok: true } | { ok: false; error: string } {
  const a = getState().accounts.find((x) => x.id === accountId);
  if (!a) return { ok: false, error: "No such account" };
  const r = applyAdjustment(a.walletCents, deltaCents, reason);
  if (!r.ok) return r;
  setState((s) => ({
    accounts: s.accounts.map((x) => (x.id === accountId ? { ...x, walletCents: r.balanceCents } : x)),
    ledger: [{ id: uid("led"), accountId, at: now().toISOString(), deltaCents, reason: reason.trim(), by: actingStaff().name, kind: "ADJUSTMENT" as const }, ...s.ledger],
  }));
  audit("wallet.adjust", `${deltaCents > 0 ? "+" : "−"}${kes(Math.abs(deltaCents))} · ${reason.trim()}`, accountId);
  return { ok: true };
}

/** Apply a pending M-Pesa top-up that Daraja confirmed but could not auto-match (F-20 exception path). */
export function applyTopup(topupId: string) {
  const t = getState().topups.find((x) => x.id === topupId);
  if (!t || t.status !== "PENDING") return;
  setState((s) => ({
    topups: s.topups.map((x) => (x.id === topupId ? { ...x, status: "APPLIED" as const } : x)),
    accounts: s.accounts.map((a) => (a.id === t.accountId ? { ...a, walletCents: a.walletCents + t.amountCents } : a)),
    ledger: [{ id: uid("led"), accountId: t.accountId, at: now().toISOString(), deltaCents: t.amountCents, reason: `M-Pesa top-up ${t.mpesaRef}`, by: actingStaff().name, kind: "TOPUP" as const }, ...s.ledger],
  }));
  audit("wallet.topup", `${kes(t.amountCents)} from ${t.mpesaRef} applied`, t.accountId);
}

/** Suspend blocks sends and sign-ins for the account's members; data is kept. Reason required. */
export function setSuspended(accountId: string, suspended: boolean, reason: string): { ok: true } | { ok: false; error: string } {
  const a = getState().accounts.find((x) => x.id === accountId);
  if (!a) return { ok: false, error: "No such account" };
  if (reason.trim().length < 8) return { ok: false, error: "Give a reason (at least 8 characters); the owner sees it." };
  if (suspended === (a.status === "SUSPENDED")) return { ok: true };
  const status = suspended ? "SUSPENDED" : a.workspaces.length || a.status === "ACTIVE" ? "ACTIVE" : "INVITED";
  setState((s) => ({ accounts: s.accounts.map((x) => (x.id === accountId ? { ...x, status } : x)) }));
  audit(suspended ? "account.suspend" : "account.reactivate", reason.trim(), accountId);
  return { ok: true };
}

/** Record the Communications Authority decision on a sender ID (registry is cross-tenant). */
export function decideSenderId(id: string, decision: "APPROVED" | "REJECTED", caRef: string): { ok: true } | { ok: false; error: string } {
  if (!/^CA\/SID\/\d{2}\/\d{3,5}$/.test(caRef.trim())) return { ok: false, error: "Enter the CA reference, e.g. CA/SID/26/1402" };
  const r = getState().senderIds.find((x) => x.id === id);
  if (!r || r.status !== "PENDING_CA") return { ok: false, error: "Already decided" };
  setState((s) => ({ senderIds: s.senderIds.map((x): SenderIdRequest => (x.id === id ? { ...x, status: decision, caRef: caRef.trim() } : x)) }));
  audit(decision === "APPROVED" ? "senderid.approve" : "senderid.reject", `${r.value} · ${caRef.trim()}`, r.accountId);
  return { ok: true };
}

/** Cross-tenant erasure completion (R-6, 24 h). */
export function completeDsr(id: string) {
  const d = getState().dsrs.find((x) => x.id === id);
  if (!d || d.status !== "PENDING") return;
  setState((s) => ({ dsrs: s.dsrs.map((x) => (x.id === id ? { ...x, status: "DONE" as const } : x)) }));
  audit("dsr.complete", `${d.requester} erased from ${d.workspace} · phone on suppression list`, d.accountId);
}

/** Time left on a 24 h erasure deadline: "19h 00m left", or "overdue 2h 10m". */
export function dsrDeadline(receivedAt: string, at: Date = now()): { label: string; overdue: boolean; msLeft: number } {
  const msLeft = Date.parse(receivedAt) + 24 * 3_600_000 - at.getTime();
  const abs = Math.abs(msLeft);
  const h = Math.floor(abs / 3_600_000), m = Math.floor((abs % 3_600_000) / 60_000);
  const t = `${h}h ${String(m).padStart(2, "0")}m`;
  return msLeft >= 0 ? { label: `${t} left`, overdue: false, msLeft } : { label: `overdue ${t}`, overdue: true, msLeft };
}

/** Invite link the owner opens (candidate app). */
export const inviteUrl = (base: string, token: string) => `${base.replace(/\/$/, "")}/invite/${token}`;
