import { describe, expect, it } from "vitest";
import { PLANS, applyAdjustment, decodeInvite, encodeInvite, inviteExpiry, isValidOwnerContact, planForSeat, type AccountInvite } from "./index";

const NOW = new Date("2026-06-28T09:30:00+03:00");
const invite: AccountInvite = {
  v: 1, inviteId: "inv_1", accountId: "acc_wanjiru", accountName: "Wanjiru Lokiru", kind: "CANDIDATE", plan: "CONSTITUENCY",
  ownerName: "Wanjiru Lokiru", ownerContact: "wanjiru@example.co.ke", openingCreditCents: 500_000, invitedBy: "Amina (Sauti)",
  issuedAt: NOW.toISOString(), expiresAt: inviteExpiry(NOW),
};

describe("invite token", () => {
  it("round-trips, including non-ASCII names", () => {
    const i = { ...invite, accountName: "Ekal Lokorikeju — Lodwar Ïmani" };
    const r = decodeInvite(encodeInvite(i), NOW);
    expect(r).toEqual({ ok: true, invite: i });
  });
  it("is URL-safe", () => expect(encodeInvite(invite)).toMatch(/^sv1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/));
  it("rejects edits", () => {
    const t = encodeInvite(invite);
    const [, body, sum] = t.split(".");
    const flipped = `sv1.${body!.slice(0, -2)}${body!.slice(-2) === "AA" ? "AB" : "AA"}.${sum}`;
    expect(decodeInvite(flipped, NOW)).toEqual({ ok: false, reason: "tampered" });
  });
  it("rejects truncation and garbage", () => {
    expect(decodeInvite("sv1.abc", NOW)).toEqual({ ok: false, reason: "malformed" });
    expect(decodeInvite("hello", NOW)).toEqual({ ok: false, reason: "malformed" });
  });
  it("expires after 7 days", () => {
    const t = encodeInvite(invite);
    expect(decodeInvite(t, new Date(NOW.getTime() + 6.9 * 86_400_000)).ok).toBe(true);
    expect(decodeInvite(t, new Date(NOW.getTime() + 7 * 86_400_000))).toEqual({ ok: false, reason: "expired" });
  });
  it("honours revocation", () => expect(decodeInvite(encodeInvite(invite), NOW, ["inv_1"])).toEqual({ ok: false, reason: "revoked" }));
});

describe("plans and rules", () => {
  it("seat → plan", () => {
    expect(planForSeat("MCA")).toBe("WARD");
    expect(planForSeat("MP")).toBe("CONSTITUENCY");
    expect(planForSeat("SENATOR")).toBe("COUNTY");
  });
  it("plans grow with scope", () => {
    expect(PLANS.WARD.contacts).toBeLessThan(PLANS.CONSTITUENCY.contacts);
    expect(PLANS.CONSTITUENCY.contacts).toBeLessThan(PLANS.COUNTY.contacts);
    expect(PLANS.OFFICE.campaigns).toBe(0);
  });
  it("owner contact is an email or +254 mobile", () => {
    expect(isValidOwnerContact("a@b.co.ke")).toBe(true);
    expect(isValidOwnerContact("+254712004118")).toBe(true);
    expect(isValidOwnerContact("0712004118")).toBe(false);
    expect(isValidOwnerContact("not an email")).toBe(false);
  });
  it("wallet adjustments need a reason and never go negative", () => {
    expect(applyAdjustment(10_000, 5_000, "M-Pesa top-up SI99")).toEqual({ ok: true, balanceCents: 15_000 });
    expect(applyAdjustment(10_000, 5_000, "x").ok).toBe(false);
    expect(applyAdjustment(10_000, -20_000, "refund of duplicate").ok).toBe(false);
    expect(applyAdjustment(10_000, 0, "zero change test").ok).toBe(false);
  });
});
