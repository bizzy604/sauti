import { describe, expect, it } from "vitest";
import { ISSUES } from "@/mocks/fixtures";
import { categoryCounts, crmStats, filterIssues, nextIssueId, openStatusDonut, resolutionSms, resolveMode, shares, type CrmIssue } from "./model";

const ctx = {
  template: "Habari {first_name}, your {category} request in {ward} has been resolved. Asante, {office_title} {candidate_name}.",
  optOutLine: " STOP? SMS STOP to 20384", officeTitle: "Senator", candidateName: "Ekusi Lore",
};

describe("shares (donut percentages)", () => {
  it.each([[[2, 2, 2]], [[1, 1, 1]], [[2, 2, 0]], [[7, 3, 1]], [[1, 0, 0]], [[33, 33, 34]]])("%j sums to 100", (c) => {
    expect(shares(c).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it("all zero stays zero", () => expect(shares([0, 0, 0])).toEqual([0, 0, 0]));
  it("largest remainder gets the spare point", () => expect(shares([1, 1, 1])).toEqual([34, 33, 33]));
});

describe("CRM model", () => {
  it("stats from fixtures: 6 open across 5 wards, 4 high, resolved 90d = base + 3", () => {
    expect(crmStats(ISSUES)).toEqual({ open: 6, openWards: 5, resolved90d: 128, highOpen: 4 });
  });
  it("open-status donut legend counts New 2 / Triaged 2 / In Progress 2 and sums to 100", () => {
    const d = openStatusDonut(ISSUES);
    expect(d.legend.map((l) => l.count)).toEqual([2, 2, 2]);
    expect(d.legend.reduce((a, l) => a + l.pct, 0)).toBe(100);
    expect(d.gradient.startsWith("conic-gradient(")).toBe(true);
  });
  it("filters by category and search", () => {
    expect(filterIssues(ISSUES, "ROAD", "")).toHaveLength(2);
    expect(filterIssues(ISSUES, "all", "kerio").map((i) => i.id)).toEqual(["1039"]);
    expect(filterIssues(ISSUES, "all", "1050")).toHaveLength(1);
    expect(categoryCounts(ISSUES).BURSARY).toBe(2);
  });
  it("next id follows the highest", () => expect(nextIssueId(ISSUES)).toBe("1052"));
  it("resolution SMS renders every tag from the template and counts the opt-out line", () => {
    const r = resolutionSms(ISSUES[0]!, ctx);
    expect(r.text).toBe("Habari Ekitela, your road repair request in Kalokol has been resolved. Asante, Senator Ekusi Lore.");
    expect(r.analysis.units).toBe(r.text.length + ctx.optOutLine.length);
    expect(r.text).not.toMatch(/\{/);
  });
  it("resolve modes: opted-in + notify → notify; pending → silent; coordinator → silent; viewer → none; resolved", () => {
    const optedIn = ISSUES[0] as CrmIssue, pending = ISSUES[2] as CrmIssue, done = ISSUES[6] as CrmIssue;
    expect(resolveMode(optedIn, { write: true, notify: true })).toBe("notify");
    expect(resolveMode(pending, { write: true, notify: true })).toBe("silent");
    expect(resolveMode(optedIn, { write: true, notify: false })).toBe("silent");
    expect(resolveMode(optedIn, { write: false, notify: false })).toBe("none");
    expect(resolveMode(done, { write: true, notify: true })).toBe("resolved");
  });
});
