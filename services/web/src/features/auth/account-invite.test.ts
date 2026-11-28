import { beforeEach, describe, expect, it } from "vitest";
import { encodeInvite, inviteExpiry } from "@sauti/provisioning";
import { MOCK_NOW } from "@/mocks/fixtures";
import { activateWorkspace, accountWallet, getState, resetStore, setState } from "@/mocks/store";
import { acceptAccountInvite, checkAccountInvite, isAccountInviteToken } from "./account-invite";

const invite = {
  v: 1 as const, inviteId: "inv_t", accountId: "acc_wanjiru", accountName: "Wanjiru Lokiru", kind: "CANDIDATE" as const, plan: "CONSTITUENCY" as const,
  ownerName: "Wanjiru Lokiru", ownerContact: "+254711456789", openingCreditCents: 500_000, invitedBy: "Amina (Sauti)",
  issuedAt: MOCK_NOW.toISOString(), expiresAt: inviteExpiry(MOCK_NOW),
};

beforeEach(() => resetStore());

describe("account invite from the platform console (F-20)", () => {
  it("recognises and validates console tokens", () => {
    const t = encodeInvite(invite);
    expect(isAccountInviteToken(t)).toBe(true);
    expect(isAccountInviteToken("abc123")).toBe(false);
    expect(checkAccountInvite(t)).toEqual({ ok: true, invite });
  });

  it("accepting creates an owned account with zero workspaces and the opening credit; twice is a no-op", () => {
    const a = acceptAccountInvite(invite);
    expect(a).toMatchObject({ id: "acc_wanjiru", accountRole: "ACCOUNT_OWNER", plan: "CONSTITUENCY" });
    expect(getState().workspaces.some((w) => w.accountId === "acc_wanjiru")).toBe(false);
    expect(accountWallet("acc_wanjiru")).toBe(500_000);
    acceptAccountInvite({ ...invite, openingCreditCents: 9_999_999 });
    expect(getState().accounts.filter((x) => x.id === "acc_wanjiru")).toHaveLength(1);
    expect(accountWallet("acc_wanjiru")).toBe(500_000);
  });
});

describe("account-level SMS wallet (06 default)", () => {
  it("workspaces of one account share a wallet; another account's is separate", () => {
    setState((s) => ({ walletCents: s.walletCents - 10_000 })); // Ekusi campaign spends KES 100
    activateWorkspace("office-ekusi-lore");
    expect(getState().walletCents).toBe(1_928_400 - 10_000);
    activateWorkspace("nasike-kalokol-mca");
    expect(getState().walletCents).toBe(250_000);
    activateWorkspace("ekusi-senate-2027");
    expect(getState().walletCents).toBe(1_918_400);
  });
});
