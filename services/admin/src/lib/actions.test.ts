import { beforeEach, describe, expect, it } from "vitest";
import { decodeInvite } from "@sauti/provisioning";
import { MOCK_NOW } from "@/mocks/fixtures";
import { getState, resetStore } from "@/mocks/store";
import {
  adjustWallet, applyTopup, changePlan, completeDsr, decideSenderId, dsrDeadline, inviteUrl, limitsOf, markInviteAccepted,
  normaliseOwnerContact, provisionAccount, provisionBlocker, resendInvite, revokeInvite, setSuspended, type ProvisionInput,
} from "./actions";

const input: ProvisionInput = { name: "Wanjiru Lokiru", kind: "CANDIDATE", plan: "CONSTITUENCY", ownerName: "Wanjiru Lokiru", ownerContact: "0712 345 678", openingCreditCents: 500_000, notes: "" };
const account = (id: string) => getState().accounts.find((a) => a.id === id)!;
const lastAudit = () => getState().audit[0]!;

beforeEach(() => resetStore());

describe("provisioning (F-20, 04 §334)", () => {
  it("blocks until the form is complete, with the reason as the button label", () => {
    expect(provisionBlocker({ ...input, name: "" })).toBe("Add the account name");
    expect(provisionBlocker({ ...input, ownerContact: "07123" })).toBe("Add a valid email or +254 mobile");
    expect(provisionBlocker({ ...input, name: "ekusi lore" })).toMatch(/already exists/);
    expect(provisionBlocker(input)).toBeNull();
  });

  it("normalises the owner contact", () => {
    expect(normaliseOwnerContact("0712 345 678")).toBe("+254712345678");
    expect(normaliseOwnerContact("Owner@Example.co.ke")).toBe("owner@example.co.ke");
    expect(normaliseOwnerContact("nope")).toBeNull();
  });

  it("creates an INVITED account, a valid 7-day invite, the opening credit and an audit entry", () => {
    const { account: a, invite } = provisionAccount(input);
    expect(a.status).toBe("INVITED");
    expect(a.ownerContact).toBe("+254712345678");
    expect(invite.channel).toBe("SMS");
    const d = decodeInvite(invite.token, MOCK_NOW);
    expect(d.ok && d.invite).toMatchObject({ accountId: a.id, accountName: "Wanjiru Lokiru", plan: "CONSTITUENCY", openingCreditCents: 500_000 });
    expect(getState().ledger[0]).toMatchObject({ accountId: a.id, deltaCents: 500_000, kind: "OPENING" });
    expect(lastAudit()).toMatchObject({ action: "account.provision", accountId: a.id });
    expect(inviteUrl("http://localhost:3000/", invite.token)).toBe(`http://localhost:3000/invite/${invite.token}`);
  });

  it("zero opening credit writes no ledger entry", () => {
    const before = getState().ledger.length;
    provisionAccount({ ...input, openingCreditCents: 0 });
    expect(getState().ledger.length).toBe(before);
  });

  it("resend revokes the open invite and issues a new token; accepted accounts cannot be resent", () => {
    const { account: a, invite } = provisionAccount(input);
    const fresh = resendInvite(a.id);
    expect(fresh.token).not.toBe(invite.token);
    expect(getState().invites.find((v) => v.id === invite.id)!.status).toBe("REVOKED");
    markInviteAccepted(fresh.id);
    expect(account(a.id).status).toBe("ACTIVE");
    expect(() => resendInvite(a.id)).toThrow(/already accepted/);
  });

  it("revoke only touches pending invites", () => {
    revokeInvite("inv_lokorio");
    expect(getState().invites.find((v) => v.id === "inv_lokorio")!.status).toBe("REVOKED");
    revokeInvite("inv_ekusi");
    expect(getState().invites.find((v) => v.id === "inv_ekusi")!.status).toBe("ACCEPTED");
  });
});

describe("plans, wallet, suspension", () => {
  it("refuses a downgrade the account already exceeds", () => {
    const r = changePlan("acc_ekusi", "WARD", {});
    expect(r.ok).toBe(false);
    expect(changePlan("acc_ekusi", "WARD", { contacts: 30_000, campaigns: 1 })).toEqual({ ok: true });
    expect(limitsOf(account("acc_ekusi")).contacts).toBe(30_000);
  });

  it("wallet adjustments are reasoned, never negative, and ledgered", () => {
    expect(adjustWallet("acc_nasike", -300_000, "refund duplicate top-up").ok).toBe(false);
    expect(adjustWallet("acc_nasike", 50_000, "goodwill credit for outage").ok).toBe(true);
    expect(account("acc_nasike").walletCents).toBe(300_000);
    expect(getState().ledger[0]).toMatchObject({ deltaCents: 50_000, kind: "ADJUSTMENT" });
  });

  it("applying a top-up credits once", () => {
    applyTopup("tu2");
    applyTopup("tu2");
    expect(account("acc_nasike").walletCents).toBe(350_000);
  });

  it("suspension needs a reason and is reversible", () => {
    expect(setSuspended("acc_nasike", true, "x").ok).toBe(false);
    expect(setSuspended("acc_nasike", true, "invoice INV-0500 unpaid").ok).toBe(true);
    expect(account("acc_nasike").status).toBe("SUSPENDED");
    setSuspended("acc_nasike", false, "invoice INV-0500 paid");
    expect(account("acc_nasike").status).toBe("ACTIVE");
  });
});

describe("registry and requests", () => {
  it("sender ID decisions need a CA reference", () => {
    expect(decideSenderId("sid2", "APPROVED", "ok").ok).toBe(false);
    expect(decideSenderId("sid2", "APPROVED", "CA/SID/26/1402")).toEqual({ ok: true });
    expect(decideSenderId("sid2", "REJECTED", "CA/SID/26/1402").ok).toBe(false);
  });

  it("DSR deadline counts down from 24 h and flags overdue", () => {
    expect(dsrDeadline(new Date(MOCK_NOW.getTime() - 5 * 3_600_000).toISOString())).toMatchObject({ label: "19h 00m left", overdue: false });
    expect(dsrDeadline(new Date(MOCK_NOW.getTime() - 26 * 3_600_000).toISOString())).toMatchObject({ label: "overdue 2h 00m", overdue: true });
    completeDsr("dsr1");
    expect(getState().dsrs.find((d) => d.id === "dsr1")!.status).toBe("DONE");
    expect(lastAudit().action).toBe("dsr.complete");
  });
});

describe("break-glass + billing store actions (support.ts)", () => {
  it("four-eyes holds through the store and every step is audited", async () => {
    const { actAs, approveAccess, requestAccess, revokeAccess } = await import("./support");
    const r = requestAccess("acc_ekusi", { workspace: "Ekusi Lore — Senate 2027", scope: "FULL_READ", durationMin: 30, ticket: "sup-2001", reason: "Owner asked us to check a failed import." });
    if (!r.ok) throw new Error(r.error);
    expect(r.request.ticket).toBe("SUP-2001");
    expect(approveAccess(r.request.id, MOCK_NOW).ok).toBe(false); // requester = acting staff (Amina)
    actAs("stf_peter");
    expect(approveAccess(r.request.id, MOCK_NOW)).toEqual({ ok: true });
    expect(getState().audit.slice(0, 2).map((a) => a.action)).toEqual(["access.owner_notified", "access.approve"]);
    expect(revokeAccess(r.request.id, new Date(MOCK_NOW.getTime() + 60_000))).toEqual({ ok: true });
  });

  it("generating June twice drafts once; send → pay", async () => {
    const { generateMonth, payInvoice, sendInvoice } = await import("./support");
    expect(generateMonth()).toBe(2); // Ekusi + Nasike are ACTIVE
    expect(generateMonth()).toBe(0);
    const draft = getState().invoices.find((i) => i.period === "2026-06" && i.accountId === "acc_nasike")!;
    expect(draft.number).toBe("INV-0453");
    expect(payInvoice(draft.id, "M-Pesa", "SI47KL2901").ok).toBe(false);
    expect(sendInvoice(draft.id)).toEqual({ ok: true });
    expect(payInvoice(draft.id, "M-Pesa", "SI47KL2901")).toEqual({ ok: true });
  });
});
