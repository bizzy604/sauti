/**
 * Manual invoicing (01 §2: no self-serve subscriptions at MVP; Sauti staff invoice each account monthly).
 * An invoice carries the plan fee plus SMS sent on credit (the wallet is prepaid, D-16, so this is normally
 * zero: it only appears when staff let an account send below zero). Pure functions: tested in billing.test.ts.
 */
import { PLANS, type PlanKey } from "@sauti/provisioning";

export type InvoiceState = "DRAFT" | "SENT" | "PAID";
export type InvoiceStatus = InvoiceState | "OVERDUE";
export type PaymentMethod = "M-Pesa" | "EFT" | "Cheque";

export interface Invoice {
  id: string;
  number: string;
  accountId: string;
  /** billing month, "2026-06" */
  period: string;
  planFeeKes: number;
  smsOverageKes: number;
  issuedAt: string;
  dueAt: string;
  status: InvoiceState;
  sentAt?: string;
  paidAt?: string;
  paymentMethod?: PaymentMethod;
  paymentRef?: string;
}

/** Payment terms: due 14 days after issue. */
export const TERMS_DAYS = 14;

export const totalKes = (i: Pick<Invoice, "planFeeKes" | "smsOverageKes">) => i.planFeeKes + i.smsOverageKes;

/** SENT and past its due date → OVERDUE. Drafts are never overdue (they haven't gone out). */
export function invoiceStatus(i: Invoice, now: Date): InvoiceStatus {
  return i.status === "SENT" && Date.parse(i.dueAt) < now.getTime() ? "OVERDUE" : i.status;
}

/** "2026-06" for an instant, in EAT. */
export function periodOf(d: Date): string {
  const eat = new Date(d.getTime() + 3 * 3_600_000);
  return `${eat.getUTCFullYear()}-${String(eat.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const periodLabel = (p: string) => {
  const [y, m] = p.split("-");
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]} ${y}`;
};

/** INV-0452 → 452. */
const numOf = (n: string) => Number(n.replace(/^INV-0*/, "")) || 0;
export const formatNumber = (k: number) => `INV-${String(k).padStart(4, "0")}`;

export interface BillableAccount { id: string; name: string; plan: PlanKey; status: "INVITED" | "ACTIVE" | "SUSPENDED"; walletCents: number }

/**
 * Drafts for every ACTIVE account without an invoice for `period`. Idempotent: running it twice adds nothing.
 * Deterministic numbering: continues from the highest number, accounts in name order.
 */
export function generateInvoices(accounts: BillableAccount[], existing: Invoice[], period: string, now: Date, mkId: () => string): Invoice[] {
  let next = existing.reduce((mx, i) => Math.max(mx, numOf(i.number)), 0) + 1;
  const billed = new Set(existing.filter((i) => i.period === period).map((i) => i.accountId));
  return accounts
    .filter((a) => a.status === "ACTIVE" && !billed.has(a.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => ({
      id: mkId(), number: formatNumber(next++), accountId: a.id, period,
      planFeeKes: PLANS[a.plan].monthlyKes,
      smsOverageKes: Math.ceil(Math.max(0, -a.walletCents) / 100),
      issuedAt: now.toISOString(), dueAt: new Date(now.getTime() + TERMS_DAYS * 86_400_000).toISOString(), status: "DRAFT" as const,
    }));
}

export function markSent(i: Invoice, at: Date): { ok: true; invoice: Invoice } | { ok: false; error: string } {
  if (i.status !== "DRAFT") return { ok: false, error: "Only a draft can be sent." };
  // terms run from the day it is actually sent
  return { ok: true, invoice: { ...i, status: "SENT", sentAt: at.toISOString(), issuedAt: at.toISOString(), dueAt: new Date(at.getTime() + TERMS_DAYS * 86_400_000).toISOString() } };
}

const REF_RULES: Record<PaymentMethod, { re: RegExp; example: string }> = {
  "M-Pesa": { re: /^[A-Z0-9]{10}$/, example: "SI47KL2901" },
  EFT: { re: /^[A-Z0-9-]{6,24}$/, example: "FT26178XK2" },
  Cheque: { re: /^\d{6}$/, example: "004512" },
};
export const refExample = (m: PaymentMethod) => REF_RULES[m].example;

export function recordPayment(i: Invoice, method: PaymentMethod, ref: string, at: Date): { ok: true; invoice: Invoice } | { ok: false; error: string } {
  if (i.status === "PAID") return { ok: false, error: "Already paid." };
  if (i.status === "DRAFT") return { ok: false, error: "Send the invoice before recording a payment." };
  const r = ref.trim().toUpperCase();
  if (!REF_RULES[method].re.test(r)) return { ok: false, error: `That doesn't look like a ${method} reference (e.g. ${REF_RULES[method].example}).` };
  return { ok: true, invoice: { ...i, status: "PAID", paidAt: at.toISOString(), paymentMethod: method, paymentRef: r } };
}

export const STATUS_BADGE_INVOICE: Record<InvoiceStatus, string> = { DRAFT: "b-grey", SENT: "b-amber", PAID: "b-green", OVERDUE: "b-red" };
