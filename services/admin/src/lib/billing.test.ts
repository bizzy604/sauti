import { describe, expect, it } from "vitest";
import { formatNumber, generateInvoices, invoiceStatus, markSent, periodOf, recordPayment, totalKes, type BillableAccount, type Invoice } from "./billing";

const NOW = new Date("2026-06-28T09:30:00+03:00");
let n = 0;
const id = () => `inv_t${++n}`;
const accounts: BillableAccount[] = [
  { id: "a_nas", name: "Nasike", plan: "WARD", status: "ACTIVE", walletCents: 250_000 },
  { id: "a_eku", name: "Ekusi Lore", plan: "COUNTY", status: "ACTIVE", walletCents: -12_340 },
  { id: "a_inv", name: "Lokorio Ewoi", plan: "CONSTITUENCY", status: "INVITED", walletCents: 500_000 },
  { id: "a_sus", name: "Kakuma Youth Caucus", plan: "WARD", status: "SUSPENDED", walletCents: 0 },
];
const sent = (over: Partial<Invoice>): Invoice => ({ id: "x", number: "INV-0451", accountId: "a_sus", period: "2026-05", planFeeKes: 15_000, smsOverageKes: 0, issuedAt: "2026-05-01T06:00:00Z", dueAt: "2026-05-15T06:00:00Z", status: "SENT", ...over });

describe("invoice generation", () => {
  it("drafts only for ACTIVE accounts, in name order, continuing the numbering", () => {
    const drafts = generateInvoices(accounts, [sent({})], "2026-06", NOW, id);
    expect(drafts.map((d) => [d.number, d.accountId, d.status])).toEqual([["INV-0452", "a_eku", "DRAFT"], ["INV-0453", "a_nas", "DRAFT"]]);
  });
  it("is idempotent per period", () => {
    const first = generateInvoices(accounts, [], "2026-06", NOW, id);
    expect(generateInvoices(accounts, first, "2026-06", NOW, id)).toEqual([]);
    expect(generateInvoices(accounts, first, "2026-07", NOW, id)).toHaveLength(2);
  });
  it("plan fee from the plan, SMS sent on credit rounded up to the shilling", () => {
    const [eku, nas] = generateInvoices(accounts, [], "2026-06", NOW, id);
    expect([eku!.planFeeKes, eku!.smsOverageKes, totalKes(eku!)]).toEqual([120_000, 124, 120_124]);
    expect([nas!.planFeeKes, nas!.smsOverageKes]).toEqual([15_000, 0]);
  });
  it("period and numbering helpers", () => {
    expect(periodOf(NOW)).toBe("2026-06");
    expect(periodOf(new Date("2026-06-30T22:00:00Z"))).toBe("2026-07"); // 01:00 EAT on 1 July
    expect(formatNumber(7)).toBe("INV-0007");
  });
});

describe("lifecycle", () => {
  it("SENT past its due date is OVERDUE; drafts and paid never are", () => {
    expect(invoiceStatus(sent({}), NOW)).toBe("OVERDUE");
    expect(invoiceStatus(sent({ status: "DRAFT" }), NOW)).toBe("DRAFT");
    expect(invoiceStatus(sent({ status: "PAID" }), NOW)).toBe("PAID");
    expect(invoiceStatus(sent({ dueAt: "2026-07-10T06:00:00Z" }), NOW)).toBe("SENT");
  });
  it("sending starts the 14-day terms", () => {
    const r = markSent(sent({ status: "DRAFT" }), NOW);
    expect(r.ok && r.invoice.dueAt).toBe(new Date(NOW.getTime() + 14 * 86_400_000).toISOString());
    expect(markSent(sent({}), NOW).ok).toBe(false);
  });
  it("payments need a sent invoice and a plausible reference", () => {
    expect(recordPayment(sent({ status: "DRAFT" }), "M-Pesa", "SI47KL2901", NOW).ok).toBe(false);
    expect(recordPayment(sent({}), "M-Pesa", "12", NOW).ok).toBe(false);
    expect(recordPayment(sent({}), "Cheque", "004512", NOW)).toMatchObject({ ok: true, invoice: { status: "PAID", paymentRef: "004512" } });
    const paid = recordPayment(sent({}), "M-Pesa", "si47kl2901", NOW);
    expect(paid.ok && paid.invoice.paymentRef).toBe("SI47KL2901");
    if (paid.ok) expect(recordPayment(paid.invoice, "EFT", "FT26178XK2", NOW).ok).toBe(false);
  });
});
