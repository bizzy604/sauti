/**
 * Platform console fixtures (F-20). Same frozen clock as the candidate app (03 §6.2). The two seeded
 * accounts match services/web's (Ekusi Lore, Nasike); the rest exercise the console's states.
 */
import { encodeInvite, inviteExpiry, type AccountKind, type AccountStatus, type PlanKey, type PlanLimits } from "@sauti/provisioning";
import type { AccessRequest } from "@/lib/access";
import type { Invoice } from "@/lib/billing";

export type { AccessRequest, Invoice };

export const MOCK_NOW = new Date("2026-06-28T09:30:00+03:00");
const ago = (mins: number) => new Date(MOCK_NOW.getTime() - mins * 60_000).toISOString();
const days = (d: number) => ago(d * 24 * 60);

export const STAFF = { id: "stf_amina", name: "Amina Wekesa", initials: "AW", email: "amina@sauti.co.ke", role: "PLATFORM_ADMIN" as const };
/** Staff on the console. Break-glass access needs a SECOND person (four-eyes); the dev "Acting as" switcher swaps between them. */
export const STAFF_MEMBERS = [STAFF, { id: "stf_peter", name: "Peter Oduor", initials: "PO", email: "peter@sauti.co.ke", role: "PLATFORM_ADMIN" as const }];
export type StaffMember = (typeof STAFF_MEMBERS)[number];
/** Where the candidate app runs (invite links point there). */
export const CANDIDATE_APP_URL = process.env.NEXT_PUBLIC_CANDIDATE_APP_URL ?? "http://localhost:3000";

export interface WorkspaceSummary { name: string; kind: "CAMPAIGN" | "OFFICE"; status: "ACTIVE" | "ARCHIVED"; contacts: number; members: number }
export interface AdminAccount {
  id: string; name: string; kind: AccountKind; plan: PlanKey; status: AccountStatus;
  ownerName: string; ownerContact: string; createdAt: string;
  /** per-account overrides of the plan limits (staff can raise a cap without changing plan) */
  overrides: Partial<Pick<PlanLimits, "contacts" | "seats" | "campaigns">>;
  walletCents: number; smsSent30d: number;
  workspaces: WorkspaceSummary[];
  notes: string;
}
export interface Invite { id: string; accountId: string; token: string; ownerContact: string; issuedAt: string; expiresAt: string; status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED"; channel: "EMAIL" | "SMS" }
export interface LedgerEntry { id: string; accountId: string; at: string; deltaCents: number; reason: string; by: string; kind: "OPENING" | "TOPUP" | "ADJUSTMENT" }
export interface TopupRequest { id: string; accountId: string; at: string; amountCents: number; mpesaRef: string; payer: string; status: "PENDING" | "APPLIED" }
export interface SenderIdRequest { id: string; accountId: string; value: string; purpose: string; submittedAt: string; status: "PENDING_CA" | "APPROVED" | "REJECTED"; caRef?: string }
export interface Dsr { id: string; accountId: string; workspace: string; requester: string; phoneMasked: string; receivedAt: string; status: "PENDING" | "DONE" }
export interface AuditEntry { id: string; at: string; actor: string; action: string; accountId?: string; detail: string }

const mkInvite = (id: string, accountId: string, accountName: string, plan: PlanKey, ownerName: string, ownerContact: string, issuedDaysAgo: number, openingCreditCents: number, status: Invite["status"]): Invite => {
  const issued = new Date(MOCK_NOW.getTime() - issuedDaysAgo * 86_400_000);
  return {
    id, accountId, ownerContact, status, channel: ownerContact.startsWith("+") ? "SMS" : "EMAIL",
    issuedAt: issued.toISOString(), expiresAt: inviteExpiry(issued),
    token: encodeInvite({ v: 1, inviteId: id, accountId, accountName, kind: "CANDIDATE", plan, ownerName, ownerContact, openingCreditCents, invitedBy: `${STAFF.name} (Sauti)`, issuedAt: issued.toISOString(), expiresAt: inviteExpiry(issued) }),
  };
};

export const ACCOUNTS: AdminAccount[] = [
  {
    id: "acc_ekusi", name: "Ekusi Lore", kind: "CANDIDATE", plan: "COUNTY", status: "ACTIVE", ownerName: "Akiru Lokol", ownerContact: "akiru@ekusi2027.co.ke", createdAt: days(140),
    overrides: {}, walletCents: 1_928_400, smsSent30d: 41_200,
    workspaces: [
      { name: "Ekusi Lore — Senate 2027", kind: "CAMPAIGN", status: "ACTIVE", contacts: 12_400, members: 5 },
      { name: "Office of Senator Ekusi Lore", kind: "OFFICE", status: "ACTIVE", contacts: 640, members: 3 },
      { name: "Turkana Caucus", kind: "CAMPAIGN", status: "ARCHIVED", contacts: 8_910, members: 3 },
    ],
    notes: "Senator, re-election 2027. Invoiced monthly; paybill reconciliation live.",
  },
  {
    id: "acc_nasike", name: "Nasike", kind: "CANDIDATE", plan: "WARD", status: "ACTIVE", ownerName: "Nasike Ekiru", ownerContact: "nasike@nasike.co.ke", createdAt: days(61),
    overrides: {}, walletCents: 250_000, smsSent30d: 3_900,
    workspaces: [{ name: "Nasike — Kalokol MCA", kind: "CAMPAIGN", status: "ACTIVE", contacts: 2_180, members: 2 }],
    notes: "MCA aspirant, Kalokol ward.",
  },
  {
    id: "acc_lokorio", name: "Lokorio Ewoi", kind: "CANDIDATE", plan: "CONSTITUENCY", status: "INVITED", ownerName: "Lokorio Ewoi", ownerContact: "+254722118604", createdAt: days(2),
    overrides: {}, walletCents: 500_000, smsSent30d: 0, workspaces: [],
    notes: "MP aspirant, Turkana Central. Owner prefers SMS.",
  },
  {
    id: "acc_youth", name: "Kakuma Youth Caucus", kind: "ORGANISATION", plan: "WARD", status: "SUSPENDED", ownerName: "Ekeno Lomuria", ownerContact: "ekeno@kyc.or.ke", createdAt: days(95),
    overrides: { seats: 8 }, walletCents: 12_000, smsSent30d: 0,
    workspaces: [{ name: "Kakuma Youth Voices", kind: "CAMPAIGN", status: "ACTIVE", contacts: 1_340, members: 6 }],
    notes: "Suspended 2026-06-14: two invoices unpaid. Data retained; sends blocked.",
  },
];

export const INVITES: Invite[] = [
  mkInvite("inv_ekusi", "acc_ekusi", "Ekusi Lore", "COUNTY", "Akiru Lokol", "akiru@ekusi2027.co.ke", 140, 1_000_000, "ACCEPTED"),
  mkInvite("inv_nasike", "acc_nasike", "Nasike", "WARD", "Nasike Ekiru", "nasike@nasike.co.ke", 61, 250_000, "ACCEPTED"),
  mkInvite("inv_lokorio", "acc_lokorio", "Lokorio Ewoi", "CONSTITUENCY", "Lokorio Ewoi", "+254722118604", 2, 500_000, "PENDING"),
];

export const LEDGER: LedgerEntry[] = [
  { id: "led1", accountId: "acc_ekusi", at: days(140), deltaCents: 1_000_000, reason: "Opening credit", by: STAFF.name, kind: "OPENING" },
  { id: "led2", accountId: "acc_ekusi", at: days(40), deltaCents: 2_500_000, reason: "M-Pesa top-up SH51EK2210", by: "Daraja C2B", kind: "TOPUP" },
  { id: "led3", accountId: "acc_ekusi", at: days(12), deltaCents: -1_571_600, reason: "SMS usage (30-day settlement)", by: "System", kind: "ADJUSTMENT" },
  { id: "led4", accountId: "acc_nasike", at: days(61), deltaCents: 250_000, reason: "Opening credit", by: STAFF.name, kind: "OPENING" },
  { id: "led5", accountId: "acc_lokorio", at: days(2), deltaCents: 500_000, reason: "Opening credit", by: STAFF.name, kind: "OPENING" },
  { id: "led6", accountId: "acc_youth", at: days(95), deltaCents: 150_000, reason: "Opening credit", by: STAFF.name, kind: "OPENING" },
];

export const TOPUPS: TopupRequest[] = [
  { id: "tu1", accountId: "acc_ekusi", at: ago(95), amountCents: 2_000_000, mpesaRef: "SI61EK0042", payer: "2547•••••118", status: "PENDING" },
  { id: "tu2", accountId: "acc_nasike", at: days(1), amountCents: 100_000, mpesaRef: "SJ26NK7731", payer: "2547•••••871", status: "PENDING" },
];

export const SENDER_IDS: SenderIdRequest[] = [
  { id: "sid1", accountId: "acc_ekusi", value: "EKUSI2027", purpose: "Campaign broadcasts", submittedAt: days(130), status: "APPROVED", caRef: "CA/SID/24/1182" },
  { id: "sid2", accountId: "acc_ekusi", value: "LORE4TK", purpose: "Rally reminders", submittedAt: days(18), status: "PENDING_CA" },
  { id: "sid3", accountId: "acc_nasike", value: "NASIKE", purpose: "Ward updates", submittedAt: days(58), status: "APPROVED", caRef: "CA/SID/24/1290" },
  { id: "sid4", accountId: "acc_youth", value: "KYC-VOICE", purpose: "Youth mobilisation", submittedAt: days(40), status: "REJECTED", caRef: "CA/SID/24/1301" },
];

export const DSRS: Dsr[] = [
  { id: "dsr1", accountId: "acc_ekusi", workspace: "Ekusi Lore — Senate 2027", requester: "Mary Ekomwa", phoneMasked: "+254 7•• ••• 097", receivedAt: ago(5 * 60), status: "PENDING" },
  { id: "dsr2", accountId: "acc_youth", workspace: "Kakuma Youth Voices", requester: "Lokwang Ebei", phoneMasked: "+254 7•• ••• 552", receivedAt: ago(21 * 60), status: "PENDING" },
  { id: "dsr3", accountId: "acc_nasike", workspace: "Nasike — Kalokol MCA", requester: "Atabo Lomeri", phoneMasked: "+254 7•• ••• 334", receivedAt: days(9), status: "DONE" },
];

export const AUDIT: AuditEntry[] = [
  { id: "au1", at: days(2), actor: STAFF.name, action: "account.provision", accountId: "acc_lokorio", detail: "Constituency plan · invite by SMS to +254 722 118 604 · KES 5,000 opening credit" },
  { id: "au2", at: days(14), actor: "Peter Oduor", action: "account.suspend", accountId: "acc_youth", detail: "Two invoices unpaid (INV-0418, INV-0451)" },
  { id: "au3", at: days(9), actor: STAFF.name, action: "dsr.complete", accountId: "acc_nasike", detail: "Atabo Lomeri erased · phone on suppression list" },
  { id: "au4", at: days(61), actor: STAFF.name, action: "account.provision", accountId: "acc_nasike", detail: "Ward plan · invite by email · KES 2,500 opening credit" },
];

/** Gateway and pipeline health (F-20 health dashboard; live from the api in production). */
export const HEALTH = {
  gateways: [
    { name: "Africa's Talking", role: "Primary SMS + USSD", status: "HEALTHY" as const, p95ms: 142, deliveryPct: 96.8, rateKes: 0.4 },
    { name: "Twilio", role: "SMS failover", status: "STANDBY" as const, p95ms: 380, deliveryPct: 94.1, rateKes: 0.95 },
    { name: "Meta WhatsApp Cloud", role: "WhatsApp templates + bot", status: "HEALTHY" as const, p95ms: 610, deliveryPct: 98.2, rateKes: 0.6 },
    { name: "Safaricom Daraja", role: "M-Pesa C2B confirmations", status: "DEGRADED" as const, p95ms: 2_400, deliveryPct: 0, rateKes: 0 },
  ],
  queues: [
    { name: "broadcast.dispatch", depth: 1_240, oldestSec: 8, workers: 6 },
    { name: "imports", depth: 2, oldestSec: 31, workers: 2 },
    { name: "field-logs.ingest", depth: 0, oldestSec: 0, workers: 3 },
    { name: "payments.c2b", depth: 14, oldestSec: 412, workers: 1 },
  ],
};

/** Break-glass support access (see src/lib/access.ts). One live grant, one waiting for a second approver, one past. */
export const ACCESS_REQUESTS: AccessRequest[] = [
  {
    id: "ar1", accountId: "acc_ekusi", workspace: "Ekusi Lore — Senate 2027", scope: "CONTACTS_MESSAGES", durationMin: 60, ticket: "SUP-1042",
    reason: "Owner reports the rally invite skipped part of Kalokol; need to inspect the audience and delivery report.",
    requestedBy: "Peter Oduor", requestedAt: ago(32), status: "APPROVED", decidedBy: "Amina Wekesa", decidedAt: ago(25),
    expiresAt: ago(25 - 60), ownerNotifiedAt: ago(25),
  },
  {
    id: "ar2", accountId: "acc_nasike", workspace: "Nasike — Kalokol MCA", scope: "FIELD_EVENTS", durationMin: 30, ticket: "SUP-1047",
    reason: "USSD logs from two agents are not showing in the feed; need to check the field log ingestion for this workspace.",
    requestedBy: "Amina Wekesa", requestedAt: ago(6), status: "PENDING",
  },
  {
    id: "ar3", accountId: "acc_youth", workspace: "Kakuma Youth Voices", scope: "FULL_READ", durationMin: 240, ticket: "SUP-0988",
    reason: "Export for the owner before suspension, requested in writing by the account owner on the ticket.",
    requestedBy: "Amina Wekesa", requestedAt: days(15), status: "APPROVED", decidedBy: "Peter Oduor", decidedAt: days(15),
    expiresAt: new Date(Date.parse(days(15)) + 240 * 60_000).toISOString(), ownerNotifiedAt: days(15),
  },
];

/** Invoices (manual billing, 01 §2). Kakuma's two unpaid invoices match its suspension note. */
const inv = (id: string, number: string, accountId: string, period: string, planFeeKes: number, issued: string, status: Invoice["status"], paid?: { at: string; method: Invoice["paymentMethod"]; ref: string }): Invoice => ({
  id, number, accountId, period, planFeeKes, smsOverageKes: 0, issuedAt: issued, dueAt: new Date(Date.parse(issued) + 14 * 86_400_000).toISOString(), status,
  ...(status !== "DRAFT" ? { sentAt: issued } : {}),
  ...(paid ? { paidAt: paid.at, paymentMethod: paid.method, paymentRef: paid.ref } : {}),
});
export const INVOICES: Invoice[] = [
  inv("iv1", "INV-0416", "acc_ekusi", "2026-04", 120_000, "2026-04-01T06:00:00.000Z", "PAID", { at: "2026-04-09T06:00:00.000Z", method: "EFT", ref: "FT26099EK41" }),
  inv("iv2", "INV-0417", "acc_nasike", "2026-04", 15_000, "2026-04-01T06:00:00.000Z", "PAID", { at: "2026-04-03T06:00:00.000Z", method: "M-Pesa", ref: "SD03NK1180" }),
  inv("iv3", "INV-0418", "acc_youth", "2026-04", 15_000, "2026-04-01T06:00:00.000Z", "SENT"),
  inv("iv4", "INV-0449", "acc_ekusi", "2026-05", 120_000, "2026-05-01T06:00:00.000Z", "PAID", { at: "2026-05-12T06:00:00.000Z", method: "EFT", ref: "FT26132EK07" }),
  inv("iv5", "INV-0450", "acc_nasike", "2026-05", 15_000, "2026-05-01T06:00:00.000Z", "PAID", { at: "2026-05-02T06:00:00.000Z", method: "M-Pesa", ref: "SE02NK4471" }),
  inv("iv6", "INV-0451", "acc_youth", "2026-05", 15_000, "2026-05-01T06:00:00.000Z", "SENT"),
];
