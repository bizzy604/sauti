import { describe, expect, it } from "vitest";
import { access, can, canAccount, CAPABILITIES, label, redactionFor, rolesWith } from "./index";

describe("matrix (PRD §4.3)", () => {
  it("every capability has a label", () => {
    for (const c of CAPABILITIES) expect(label(c)).not.toBe(c);
  });
  it.each([
    ["OWNER", "messages.send", true],
    ["MANAGER", "messages.send", true],
    ["COORDINATOR", "messages.send", false],
    ["FINANCE", "supporters.read", false],
    ["FINANCE", "contacts.lookup", true],
    ["VIEWER", "contacts.lookup", false],
    ["MANAGER", "donors.ledger.read", false], // D-01 default
    ["FINANCE", "donors.ledger.read", true],
    ["COORDINATOR", "events.write", true],
    ["COORDINATOR", "crm.resolve_notify", false],
    ["OWNER", "events.confirm_attendance", true],
    ["MANAGER", "events.confirm_attendance", false],
  ] as const)("%s %s → %s", (role, cap, allowed) => {
    expect(can(role, cap)).toBe(allowed);
  });
  it("access levels", () => {
    expect(access("COORDINATOR", "supporters.read")).toBe("redacted");
    expect(access("VIEWER", "messages.read")).toBe("aggregate");
    expect(access("VIEWER", "fieldops.read")).toBe("redacted");
    expect(access(null, "dashboard.view")).toBeNull();
  });
  it("donors badge roles", () => expect(rolesWith("donors.ledger.read")).toEqual(["OWNER", "FINANCE"]));
});

describe("account capabilities", () => {
  it("billing is ACCOUNT_OWNER only; create/archive also ACCOUNT_ADMIN", () => {
    expect(canAccount("ACCOUNT_OWNER", "billing.manage")).toBe(true);
    expect(canAccount("ACCOUNT_ADMIN", "billing.manage")).toBe(false);
    expect(canAccount("ACCOUNT_ADMIN", "campaign.create")).toBe(true);
    expect(canAccount(null, "campaign.create")).toBe(false);
  });
});

describe("redactions", () => {
  it("coordinator sees masked contact phones", () => expect(redactionFor("COORDINATOR", "Contact", "phone")).toBe("mask"));
  it("manager sees full contact phones", () => expect(redactionFor("MANAGER", "Contact", "phone")).toBeNull());
  it("viewer agent phones masked", () => expect(redactionFor("VIEWER", "Agent", "phone")).toBe("mask"));
  it("manager cannot see donation amounts, except their own", () => {
    expect(redactionFor("MANAGER", "Donation", "amountCents", { createdBy: "u2" }, "u1")).toBe("omit");
    expect(redactionFor("MANAGER", "Donation", "amountCents", { createdBy: "u1" }, "u1")).toBeNull();
    expect(redactionFor("FINANCE", "Donation", "amountCents", { createdBy: "u2" }, "u1")).toBeNull();
  });
  it("raised KPI omitted without ledger access", () => {
    expect(redactionFor("COORDINATOR", "OverviewKpis", "raisedCents")).toBe("omit");
    expect(redactionFor("OWNER", "OverviewKpis", "raisedCents")).toBeNull();
  });
});
