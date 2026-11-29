/**
 * Store-level actions for break-glass access and billing. Rules live in access.ts / billing.ts (pure);
 * this file applies them to the store and writes the audit entry for every step (F-20).
 * Stands in for `/v1/admin/access-requests/...` and `/v1/admin/invoices/...`.
 */
import { MOCK_NOW, STAFF_MEMBERS } from "@/mocks/fixtures";
import { actingStaff, getState, setState, uid } from "@/mocks/store";
import { SCOPES, approve, deny, durationLabel, requestBlocker, revoke, type AccessInput, type AccessRequest, type AccessScope, type Duration } from "./access";
import { generateInvoices, markSent, periodLabel, periodOf, recordPayment, totalKes, type Invoice, type PaymentMethod } from "./billing";

type R = { ok: true } | { ok: false; error: string };
const audit = (action: string, detail: string, accountId?: string) =>
  setState((s) => ({ audit: [{ id: uid("au"), at: MOCK_NOW.toISOString(), actor: actingStaff().name, action, accountId, detail }, ...s.audit] }));

/** Dev-only "Acting as" switcher (lets one reviewer play both staff roles of the four-eyes rule). */
export function actAs(staffId: string) {
  if (STAFF_MEMBERS.some((m) => m.id === staffId)) setState(() => ({ actingStaffId: staffId }));
}

/* ---------------- break-glass access ---------------- */

export function requestAccess(accountId: string, i: AccessInput): { ok: true; request: AccessRequest } | { ok: false; error: string } {
  const block = requestBlocker(i);
  if (block) return { ok: false, error: block };
  const r: AccessRequest = {
    id: uid("ar"), accountId, workspace: i.workspace, scope: i.scope as AccessScope, durationMin: i.durationMin as Duration,
    ticket: i.ticket.trim().toUpperCase(), reason: i.reason.trim(), requestedBy: actingStaff().name, requestedAt: MOCK_NOW.toISOString(), status: "PENDING",
  };
  setState((s) => ({ accessRequests: [r, ...s.accessRequests] }));
  audit("access.request", `${SCOPES[r.scope].label} · ${r.workspace} · ${durationLabel(r.durationMin)} · ${r.ticket}`, accountId);
  return { ok: true, request: r };
}

function replace(next: AccessRequest) {
  setState((s) => ({ accessRequests: s.accessRequests.map((x) => (x.id === next.id ? next : x)) }));
}
const find = (id: string) => getState().accessRequests.find((x) => x.id === id);

/** `at` is the UI's ticking clock (MOCK_NOW-based), so expiry is computed against the same "now" the user sees. */
export function approveAccess(id: string, at: Date): R {
  const r = find(id);
  if (!r) return { ok: false, error: "No such request" };
  const res = approve(r, actingStaff().name, at);
  if (!res.ok) return res;
  replace(res.request);
  audit("access.approve", `${r.ticket} · ${SCOPES[r.scope].label} on ${r.workspace} for ${durationLabel(r.durationMin)} · requested by ${r.requestedBy}`, r.accountId);
  audit("access.owner_notified", `Owner emailed: Sauti support (${r.requestedBy}) has read-only access to ${r.workspace} until expiry · ${r.ticket}`, r.accountId);
  return { ok: true };
}

export function denyAccess(id: string, at: Date, reason: string): R {
  const r = find(id);
  if (!r) return { ok: false, error: "No such request" };
  const res = deny(r, actingStaff().name, at, reason);
  if (!res.ok) return res;
  replace(res.request);
  audit("access.deny", `${r.ticket} · ${reason.trim()}`, r.accountId);
  return { ok: true };
}

export function revokeAccess(id: string, at: Date): R {
  const r = find(id);
  if (!r) return { ok: false, error: "No such request" };
  const res = revoke(r, actingStaff().name, at);
  if (!res.ok) return res;
  replace(res.request);
  audit("access.revoke", `${r.ticket} · ended early`, r.accountId);
  return { ok: true };
}

/* ---------------- billing ---------------- */

/** Drafts this month's invoices for every ACTIVE account not yet billed. Returns how many were created. */
export function generateMonth(at: Date = MOCK_NOW): number {
  const { accounts, invoices } = getState();
  const period = periodOf(at);
  const drafts = generateInvoices(accounts, invoices, period, at, () => uid("iv"));
  if (!drafts.length) return 0;
  setState((s) => ({ invoices: [...drafts, ...s.invoices] }));
  audit("billing.generate", `${drafts.length} draft invoice(s) for ${periodLabel(period)}: ${drafts.map((d) => d.number).join(", ")}`);
  return drafts.length;
}

function replaceInvoice(next: Invoice) {
  setState((s) => ({ invoices: s.invoices.map((x) => (x.id === next.id ? next : x)) }));
}

export function sendInvoice(id: string): R {
  const i = getState().invoices.find((x) => x.id === id);
  if (!i) return { ok: false, error: "No such invoice" };
  const res = markSent(i, MOCK_NOW);
  if (!res.ok) return res;
  replaceInvoice(res.invoice);
  audit("billing.send", `${i.number} · KES ${totalKes(i).toLocaleString("en-KE")} · ${periodLabel(i.period)}`, i.accountId);
  return { ok: true };
}

export function payInvoice(id: string, method: PaymentMethod, ref: string): R {
  const i = getState().invoices.find((x) => x.id === id);
  if (!i) return { ok: false, error: "No such invoice" };
  const res = recordPayment(i, method, ref, MOCK_NOW);
  if (!res.ok) return res;
  replaceInvoice(res.invoice);
  audit("billing.payment", `${i.number} paid · ${method} ${res.invoice.paymentRef}`, i.accountId);
  return { ok: true };
}
