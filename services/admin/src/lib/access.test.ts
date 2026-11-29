import { describe, expect, it } from "vitest";
import { SCOPES, approve, canDecide, deny, durationLabel, isLive, requestBlocker, revoke, statusAt, timeLeft, type AccessRequest } from "./access";

const T0 = new Date("2026-06-28T09:30:00+03:00");
const at = (mins: number) => new Date(T0.getTime() + mins * 60_000);
const req: AccessRequest = {
  id: "ar1", accountId: "acc_ekusi", workspace: "Ekusi Lore — Senate 2027", scope: "CONTACTS_MESSAGES", durationMin: 60,
  ticket: "SUP-1042", reason: "Owner reports a broadcast that skipped Kalokol; need to inspect the audience.", requestedBy: "Amina Wekesa",
  requestedAt: T0.toISOString(), status: "PENDING",
};

describe("break-glass request form", () => {
  const ok = { workspace: "W", scope: "FULL_READ" as const, durationMin: 30, ticket: "SUP-1234", reason: "Owner asked us to check failed imports." };
  it("accepts a complete form", () => expect(requestBlocker(ok)).toBeNull());
  it("names the first missing piece", () => {
    expect(requestBlocker({ ...ok, workspace: "" })).toBe("Choose a workspace");
    expect(requestBlocker({ ...ok, scope: null })).toBe("Choose a scope");
    expect(requestBlocker({ ...ok, durationMin: 45 })).toBe("Choose a duration");
    expect(requestBlocker({ ...ok, ticket: "1234" })).toMatch(/ticket/);
    expect(requestBlocker({ ...ok, reason: "too short" })).toMatch(/at least 20/);
  });
  it("ticket is case-insensitive", () => expect(requestBlocker({ ...ok, ticket: "sup-77881" })).toBeNull());
  it("every scope has a label", () => { for (const s of Object.values(SCOPES)) expect(s.label.length).toBeGreaterThan(5); });
  it("duration labels", () => expect([30, 60, 240].map(durationLabel)).toEqual(["30 min", "1 h", "4 h"]));
});

describe("four-eyes approval", () => {
  it("the requester cannot approve or deny their own request", () => {
    expect(canDecide(req, "Amina Wekesa").ok).toBe(false);
    expect(approve(req, "Amina Wekesa", T0).ok).toBe(false);
    expect(deny(req, "Amina Wekesa", T0, "not needed now").ok).toBe(false);
  });
  it("another staff member approves: expiry = decision + duration, owner notified", () => {
    const r = approve(req, "Peter Oduor", at(5));
    expect(r.ok && r.request).toMatchObject({ status: "APPROVED", decidedBy: "Peter Oduor", expiresAt: at(65).toISOString(), ownerNotifiedAt: at(5).toISOString() });
  });
  it("a decided request can't be decided again", () => {
    const r = approve(req, "Peter Oduor", T0);
    if (!r.ok) throw new Error();
    expect(approve(r.request, "Peter Oduor", T0).ok).toBe(false);
    expect(deny(r.request, "Peter Oduor", T0, "changed my mind").ok).toBe(false);
  });
  it("deny needs a reason", () => {
    expect(deny(req, "Peter Oduor", T0, "no").ok).toBe(false);
    const r = deny(req, "Peter Oduor", T0, "Ticket is closed already");
    expect(r.ok && r.request.status).toBe("DENIED");
  });
});

describe("expiry and revocation", () => {
  const live = (() => { const r = approve(req, "Peter Oduor", T0); if (!r.ok) throw new Error(); return r.request; })();
  it("lapses on its own at expiry", () => {
    expect(statusAt(live, at(59))).toBe("APPROVED");
    expect(isLive(live, at(59))).toBe(true);
    expect(statusAt(live, at(60))).toBe("EXPIRED");
    expect(isLive(live, at(61))).toBe(false);
  });
  it("counts down", () => {
    expect(timeLeft(live, at(17.5))).toBe("42m 30s left");
    expect(timeLeft(live, at(60))).toBeNull();
    const long = (() => { const r = approve({ ...req, durationMin: 240 }, "Peter Oduor", T0); if (!r.ok) throw new Error(); return r.request; })();
    expect(timeLeft(long, at(10))).toBe("3h 50m left");
  });
  it("revoke ends a live grant; not an expired or pending one", () => {
    const r = revoke(live, "Amina Wekesa", at(10));
    expect(r.ok && r.request).toMatchObject({ status: "REVOKED", revokedBy: "Amina Wekesa" });
    expect(revoke(live, "Amina Wekesa", at(61)).ok).toBe(false);
    expect(revoke(req, "Peter Oduor", T0).ok).toBe(false);
  });
});
