import { describe, expect, it } from "vitest";
import { DONATIONS } from "@/mocks/fixtures";
import { complianceNote, donorKind, donorProfile, matchRate, shortDate, sourceSplit, summary, topDonors, weeklyTimeline, type LedgerRow } from "./ledger";

const extra: LedgerRow = { id: "dn_new", donor: "Ekai Ltd", amountCents: 1_000_000, source: "EFT", ref: null, date: "Jun 28", createdBy: "usr_akiru" };

describe("donor aggregates", () => {
  it("summary matches the fixture before any in-session donation", () => {
    const s = summary(DONATIONS);
    expect(s.raisedKes).toBe(2_420_000);
    expect(s.donations).toBe(1284);
    expect(s.avgGiftKes).toBe(1880);
    expect(s.topSource).toBe("M-Pesa");
    expect(s.topSourcePct).toBe(71);
  });
  it("in-session donations move raised, count, week and the current timeline bar", () => {
    const s = summary([...DONATIONS, extra]);
    expect(s.raisedKes).toBe(2_430_000);
    expect(s.donations).toBe(1285);
    expect(weeklyTimeline([...DONATIONS, extra]).at(-1)).toEqual({ label: "W8", kesK: 224, current: true });
    expect(sourceSplit([...DONATIONS, extra]).find((x) => x.name === "EFT")!.kes).toBe(208_000);
  });
  it("donor kind: explicit kind wins, then org pattern, anonymous", () => {
    expect(donorKind("Lokol Holdings Ltd")).toBe("organisation");
    expect(donorKind("Anonymous")).toBe("anonymous");
    expect(donorKind("Ekai", [{ ...extra, donor: "Ekai", kind: "organisation" }])).toBe("organisation");
    expect(donorKind("Grace Ewoi")).toBe("person");
  });
  it("profile combines ledger and history, newest first", () => {
    const p = donorProfile("Akiru Lokol", DONATIONS);
    expect(p.gifts.map((g) => g.date)).toEqual(["Jun 27", "May 30", "Apr 18"]);
    expect(p.lifetimeCents).toBe(1_200_000);
    expect(p.since).toBe("Apr 2026");
  });
  it("top donors: five, sorted, no anonymous", () => {
    const t = topDonors(DONATIONS);
    expect(t).toHaveLength(5);
    expect(t[0]!.name).toBe("Lokol Holdings Ltd");
    expect(t.map((x) => x.name)).not.toContain("Anonymous");
    for (let i = 1; i < t.length; i++) expect(t[i - 1]!.lifetimeCents).toBeGreaterThanOrEqual(t[i]!.lifetimeCents);
  });
  it("compliance note per kind", () => {
    expect(complianceNote(donorProfile("Lokol Holdings Ltd", DONATIONS)).icon).toBe("⚖");
    expect(complianceNote(donorProfile("Grace Ewoi", DONATIONS)).tone).toBe("green");
  });
  it("match rate: 3 unmatched → 98.6%, all matched → 100%", () => {
    expect(matchRate(3, 0).pct.toFixed(1)).toBe("98.6");
    expect(matchRate(0, 3).pct).toBe(100);
  });
  it("shortDate", () => expect(shortDate("2026-06-08")).toBe("Jun 08"));
});
