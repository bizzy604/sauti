import { describe, expect, it } from "vitest";
import { C2B, DONATIONS } from "@/mocks/fixtures";
import { isValidCode, verifyMessage, verifyMpesa } from "./verify";

const ctx = { confirmations: C2B, donations: DONATIONS, pendingRefs: ["SI62PN4410"] };
const kes = (c: number) => "KES " + c / 100;

describe("verifyMpesa (03 §9.8 states)", () => {
  it("format_invalid before any lookup", () => {
    expect(verifyMpesa("SI47", 500_000, ctx).state).toBe("format_invalid");
    expect(verifyMpesa("1234567890", 500_000, ctx).state).toBe("format_invalid");
    expect(isValidCode(" si60ab1234 ")).toBe(true);
  });
  it("already_linked when a ledger donation uses the code", () => {
    const r = verifyMpesa("SI47KL2901", 500_000, ctx);
    expect(r).toEqual({ state: "already_linked", linkedTo: "Akiru Lokol" });
  });
  it("matched when code and amount agree (case/space-insensitive)", () => {
    expect(verifyMpesa(" si60ab1234", 250_000, ctx)).toEqual({ state: "matched", c2bAmountCents: 250_000 });
  });
  it("amount_mismatch reports Daraja's amount", () => {
    expect(verifyMpesa("SI60AB1234", 200_000, ctx)).toEqual({ state: "amount_mismatch", c2bAmountCents: 250_000 });
  });
  it("pending when the code is known-in-flight but not yet ingested", () => {
    expect(verifyMpesa("SI62PN4410", 100_000, ctx).state).toBe("pending");
  });
  it("not_found otherwise", () => {
    expect(verifyMpesa("SI99ZZ0000", 100_000, ctx).state).toBe("not_found");
  });
  it("every state has copy", () => {
    for (const s of ["idle", "checking", "matched", "pending", "not_found", "amount_mismatch", "already_linked", "format_invalid"] as const)
      expect(verifyMessage({ state: s }, kes).text.length).toBeGreaterThan(5);
  });
});
