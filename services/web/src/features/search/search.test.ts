import { describe, expect, it } from "vitest";
import { can, type Capability, type Role } from "@sauti/rbac";
import { maskPhone, formatDisplay } from "@sauti/phone-ke";
import { redactionFor } from "@sauti/rbac";
import { AGENTS, CONTACTS, EVENTS, ISSUES, WARDS } from "@/mocks/fixtures";
import { MIN_QUERY, PER_GROUP, flatten, groupsFor, phoneDigits, placeholderFor, search, textScore, type SearchContext } from "./search";

const src = { contacts: CONTACTS, constituents: [], issues: ISSUES, agents: AGENTS, wards: WARDS, events: EVENTS };
const ctx = (role: Role, office = false): SearchContext => ({
  office,
  can: (c: Capability) => can(role, c),
  phone: (p, r = "Contact") => (redactionFor(role, r, "phone") === "mask" ? maskPhone(p) : formatDisplay(p)),
});
const groupsOf = (q: string, c: SearchContext) => search(q, src, c).map((g) => g.group);

describe("role scoping (03 §4)", () => {
  it("campaign groups per role", () => {
    expect(groupsFor(ctx("OWNER"))).toEqual(["supporters", "agents", "wards", "events"]);
    expect(groupsFor(ctx("FINANCE"))).toEqual(["supporters", "wards", "events"]);
    expect(groupsFor(ctx("VIEWER"))).toEqual(["agents", "wards", "events"]);
    expect(groupsFor(ctx("COORDINATOR"))).toEqual(["supporters", "agents", "wards", "events"]);
  });
  it("office workspaces search issues and constituents instead", () => {
    expect(groupsFor(ctx("OWNER", true))).toEqual(["issues", "constituents", "wards"]);
    expect(groupsFor(ctx("VIEWER", true))).toEqual(["issues", "wards"]);
  });
  it("placeholder lists only the role's groups", () => {
    expect(placeholderFor(groupsFor(ctx("OWNER")))).toBe("Search supporters, agents, wards and events…");
    expect(placeholderFor(groupsFor(ctx("VIEWER")))).toBe("Search agents, wards and events…");
  });
  it("VIEWER never gets supporter hits", () => expect(groupsOf("akiru", ctx("VIEWER"))).not.toContain("supporters"));
  it("FINANCE gets the lookup shape but cannot open the record", () => {
    const h = search("akiru", src, ctx("FINANCE")).find((g) => g.group === "supporters")!.hits[0]!;
    expect(h.href).toBeNull();
    expect(h.sub).toContain("lookup only");
  });
  it("COORDINATOR sees masked phones, OWNER full", () => {
    expect(search("akiru", src, ctx("COORDINATOR"))[0]!.hits[0]!.sub).toContain("+254 7•• ••• 118");
    expect(search("akiru", src, ctx("OWNER"))[0]!.hits[0]!.sub).toContain("+254 712 004 118");
  });
});

describe("matching and ranking", () => {
  it("needs at least 2 characters", () => {
    expect(MIN_QUERY).toBe(2);
    expect(search("a", src, ctx("OWNER"))).toEqual([]);
  });
  it("phone digits in 07…, +254 and bare forms", () => {
    expect(phoneDigits("0712 004")).toBe("712004");
    expect(phoneDigits("+254 712 004")).toBe("712004");
    expect(phoneDigits("254712")).toBe("712");
    expect(phoneDigits("71")).toBe("");
    expect(phoneDigits("ab12345")).toBe("");
    for (const q of ["0712004", "+254712004", "712004"]) expect(flatten(search(q, src, ctx("OWNER"))).map((h) => h.title)).toContain("Akiru Lokol");
  });
  it("prefix beats word-prefix beats substring", () => {
    expect(textScore("Lodwar Township", "lod")).toBe(3);
    expect(textScore("Lodwar Township", "town")).toBe(2);
    expect(textScore("Lodwar Township", "wnsh")).toBe(1);
    expect(textScore("Lodwar Township", "xyz")).toBe(0);
  });
  it("ignores case and accents", () => expect(textScore("Kang'atotha", "KANG'A")).toBe(3));
  it("ranks a name prefix above a ward-only match", () => {
    const hits = search("lo", src, ctx("OWNER")).find((g) => g.group === "supporters")!.hits;
    expect(hits[0]!.score).toBeGreaterThanOrEqual(hits[hits.length - 1]!.score);
  });
  it("caps each group at 5", () => {
    expect(PER_GROUP).toBe(5);
    for (const g of search("ka", src, ctx("OWNER"))) expect(g.hits.length).toBeLessThanOrEqual(5);
  });
  it("finds wards and events with deep links", () => {
    const groups = search("kalokol", src, ctx("OWNER"));
    expect(groups.find((g) => g.group === "wards")!.hits[0]!.href).toBe("/geo?unit=wd_kalokol");
    expect(groups.find((g) => g.group === "events")!.hits[0]!.href).toBe("/events?event=ev2");
  });
  it("office: issue by number and by reporter", () => {
    expect(search("#1042", src, ctx("OWNER", true))[0]!.hits[0]!.href).toBe("/crm?issue=1042");
    expect(flatten(search("ekitela", src, ctx("OWNER", true))).some((h) => h.group === "issues")).toBe(true);
  });
  it("removed contacts are not found", () => {
    const removed = { ...src, contacts: CONTACTS.map((c) => (c.id === "ctc_akiru" ? { ...c, deletedAt: "2026-06-28" } : c)) };
    expect(flatten(search("akiru", removed, ctx("OWNER"))).some((h) => h.id === "ctc_akiru")).toBe(false);
  });
});
