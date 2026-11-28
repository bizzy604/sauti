import { describe, expect, it } from "vitest";
import { WORKSPACES, MOCK_NOW } from "@/mocks/fixtures";
import { defaultWardTarget, erasureDeadline, markFor, nextGeneralElection, seatConflict, secondTuesdayOfAugust, slugify } from "./logic";

describe("election date", () => {
  it("second Tuesday of August", () => {
    expect(secondTuesdayOfAugust(2027)).toBe("2027-08-10");
    expect(secondTuesdayOfAugust(2022)).toBe("2022-08-09");
    expect(secondTuesdayOfAugust(2017)).toBe("2017-08-08");
    expect(secondTuesdayOfAugust(2032)).toBe("2032-08-10");
  });
  it("next general election from MOCK_NOW is 2027-08-10", () => expect(nextGeneralElection(MOCK_NOW)).toBe("2027-08-10"));
  it("rolls to the next cycle after polling day", () => {
    expect(nextGeneralElection(new Date("2027-08-10T12:00:00Z"))).toBe("2027-08-10");
    expect(nextGeneralElection(new Date("2027-08-11T00:00:00Z"))).toBe("2032-08-10");
    expect(nextGeneralElection(new Date("2023-01-01T00:00:00Z"))).toBe("2027-08-10");
  });
});

describe("slugify", () => {
  it("lowercases and dashes", () => expect(slugify("Nasike — Kalokol MCA 2027!")).toBe("nasike-kalokol-mca-2027"));
  it("strips diacritics", () => expect(slugify("Ëkïtela Lokorï")).toBe("ekitela-lokori"));
  it("dedupes", () => expect(slugify("Turkana Caucus", ["turkana-caucus", "turkana-caucus-2"])).toBe("turkana-caucus-3"));
  it("never empty", () => expect(slugify("—")).toBe("campaign"));
});

describe("ward targets", () => {
  it("floor of 2", () => { expect(defaultWardTarget(0)).toBe(2); expect(defaultWardTarget(3999)).toBe(2); });
  it("ceil per 2,000", () => { expect(defaultWardTarget(4001)).toBe(3); expect(defaultWardTarget(10000)).toBe(5); });
});

describe("erasure deadline (24 h)", () => {
  it("counts down", () => {
    const r = erasureDeadline(new Date(MOCK_NOW.getTime() - 5 * 3_600_000).toISOString(), MOCK_NOW);
    expect(r.label).toBe("19h 00m left");
    expect(r.overdue).toBe(false);
  });
  it("flags overdue", () => {
    const r = erasureDeadline(new Date(MOCK_NOW.getTime() - 25.5 * 3_600_000).toISOString(), MOCK_NOW);
    expect(r).toMatchObject({ overdue: true, label: "OVERDUE 1h 30m" });
  });
  it("minutes only under an hour", () => expect(erasureDeadline(new Date(MOCK_NOW.getTime() - (24 * 60 - 7) * 60_000).toISOString(), MOCK_NOW).label).toBe("7m left"));
});

describe("seat conflict", () => {
  it("finds the active senate campaign in the same account", () => expect(seatConflict(WORKSPACES, "acc_ekusi", "SENATOR", "Turkana County")?.slug).toBe("ekusi-senate-2027"));
  it("archived campaigns don't block", () => expect(seatConflict(WORKSPACES.filter((w) => w.slug !== "ekusi-senate-2027"), "acc_ekusi", "SENATOR", "Turkana County")).toBeUndefined());
  it("other accounts don't block", () => expect(seatConflict(WORKSPACES, "acc_ekusi", "MCA", "Kalokol Ward")).toBeUndefined());
});

describe("markFor", () => {
  it("initials", () => { expect(markFor("Ekusi Lore — Senate 2027")).toBe("EL"); expect(markFor("Nasike")).toBe("N"); });
});
