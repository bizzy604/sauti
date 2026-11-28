import { describe, expect, it } from "vitest";
import { WARDS, WORKSPACES, wardByName, type Issue } from "@/mocks/fixtures";
import { axialToPixel, neighbours, offsetToAxial, place, sizeFor, step, unitsFor } from "./layout";
import { evaluate, issuesBand, issuesScore, openIssuesByWard, NO_DATA_COLOR } from "./layers";
import { byLowestReach, stationsFor } from "./stations";
import { levelsFor, resolveView, toCsv } from "./scope";

const county = WORKSPACES.find((w) => w.slug === "ekusi-senate-2027")!;
const mca = WORKSPACES.find((w) => w.slug === "nasike-kalokol-mca")!;

describe("hex layout", () => {
  it("every ward gets a unique hex", () => {
    const units = unitsFor("ward", null);
    expect(units).toHaveLength(30);
    expect(new Set(units.map((u) => `${u.q},${u.r}`)).size).toBe(30);
  });
  it("neighbour relation is symmetric", () => {
    const units = unitsFor("ward", null);
    for (const u of units) for (const n of neighbours(units, u.id)) expect(neighbours(units, n)).toContain(u.id);
  });
  it("adjacent hexes are exactly one hex-width apart (no overlap, no gap)", () => {
    const units = unitsFor("ward", null);
    for (const u of units) for (const n of neighbours(units, u.id)) {
      const a = axialToPixel(u.q, u.r, 48), o = units.find((x) => x.id === n)!, b = axialToPixel(o.q, o.r, 48);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(48 * Math.sqrt(3), 6);
    }
  });
  it("odd columns sit half a hex lower (prototype arrangement)", () => {
    const a = axialToPixel(offsetToAxial(0, 0).q, offsetToAxial(0, 0).r, 48);
    const b = axialToPixel(offsetToAxial(1, 0).q, offsetToAxial(1, 0).r, 48);
    expect(b.y - a.y).toBeCloseTo((48 * Math.sqrt(3)) / 2, 6);
  });
  it("county, constituency, focused ward and station levels", () => {
    expect(unitsFor("county", null)).toHaveLength(1);
    expect(unitsFor("constituency", null)).toHaveLength(6);
    expect(unitsFor("ward", "Turkana Central").map((u) => u.name)).toEqual(["Lodwar Township", "Kanamkemer", "Kalokol", "Kerio Delta", "Kang'atotha"]);
    expect(unitsFor("station", wardByName("Kalokol")!.id)).toHaveLength(10);
  });
  it("constituency metrics are averages", () => {
    const tc = unitsFor("constituency", null).find((u) => u.name === "Turkana Central")!;
    expect(tc.metrics.coverage).toBe(Math.round((88 + 79 + 72 + 18 + 24) / 5));
    expect(tc.totals.contacts).toBe(2310 + 1620 + 980 + 288 + 244);
  });
  it("arrow keys move between neighbours and stop at the edge", () => {
    const units = unitsFor("ward", null);
    const kaeris = units.find((u) => u.name === "Kaeris")!; // top of column 0
    expect(step(units, kaeris.id, "down")).toBe(units.find((u) => u.name === "Lapur")!.id);
    expect(step(units, kaeris.id, "up")).toBeNull();
    expect(step(units, kaeris.id, "left")).toBeNull();
    const right = step(units, kaeris.id, "right");
    expect(units.find((u) => u.id === right)!.constituency).toBe("Turkana West");
  });
  it("viewBox contains every hex", () => {
    const { placed, viewBox } = place(unitsFor("ward", null), sizeFor("ward", null), "ward");
    const [x, y, w, h] = viewBox.split(" ").map(Number) as [number, number, number, number];
    for (const p of placed) { expect(p.x - 48).toBeGreaterThanOrEqual(x); expect(p.x + 48).toBeLessThanOrEqual(x + w); expect(p.y).toBeLessThanOrEqual(y + h); }
  });
});

describe("issues layer (office)", () => {
  it("is reversed: more issues = colder band", () => {
    expect(issuesBand(0)).toBe(0);
    expect(issuesBand(3)).toBe(1);
    expect(issuesBand(7)).toBe(2);
    expect(issuesBand(25)).toBe(3);
    expect(issuesScore(2, 10_000)).toBe(2);
  });
  it("counts only open issues", () => {
    const issues = [{ ward: "Kalokol", status: "NEW" }, { ward: "Kalokol", status: "RESOLVED" }, { ward: "Turkwel", status: "TRIAGED" }] as Issue[];
    const m = openIssuesByWard(issues);
    expect(m.get("Kalokol")).toBe(1);
    expect(m.get("Turkwel")).toBe(1);
  });
  it("no-data units are grey, never cold", () => {
    const u = unitsFor("ward", null)[0]!;
    const empty = { ...u, totals: { ...u.totals, contacts: 0 } };
    const e = evaluate("coverage", empty, { wards: WARDS, openByWard: new Map() });
    expect(e.band).toBeNull();
    expect(e.fill).toBe(NO_DATA_COLOR);
  });
});

describe("stations", () => {
  it("deterministic, one per station, lowest reach first", () => {
    const w = wardByName("Kerio Delta")!;
    expect(stationsFor(w)).toEqual(stationsFor(w));
    expect(stationsFor(w)).toHaveLength(w.stations);
    const sorted = byLowestReach(stationsFor(w));
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]!.reach).toBeGreaterThanOrEqual(sorted[i - 1]!.reach);
    expect(new Set(stationsFor(wardByName("Lodwar Township")!).map((s) => s.name)).size).toBe(14);
  });
});

describe("scope + URL resolution", () => {
  it("levels per scope", () => {
    expect(levelsFor("COUNTY")).toEqual(["county", "constituency", "ward"]);
    expect(levelsFor("WARD")).toEqual(["ward", "station"]);
  });
  it("defaults to Kerio Delta at ward level", () => expect(resolveView(county, {})).toEqual({ level: "ward", parent: null, unit: "wd_kerio-delta" }));
  it("Overview deep link selects the ward", () => expect(resolveView(county, { unit: "wd_kalokol" }).unit).toBe("wd_kalokol"));
  it("rejects an out-of-scope level and an unknown parent", () => {
    expect(resolveView(county, { level: "station" }).level).toBe("ward");
    expect(resolveView(county, { level: "ward", parent: "Nowhere" }).parent).toBeNull();
  });
  it("MCA scope opens on its ward's polling stations and cannot leave the ward", () => {
    expect(resolveView(mca, {})).toEqual({ level: "station", parent: "wd_kalokol", unit: "wd_kalokol" });
    expect(resolveView(mca, { unit: "wd_kerio-delta" }).unit).toBe("wd_kalokol");
  });
  it("CSV escapes apostrophes safely and quotes commas", () => {
    expect(toCsv([{ unit: "Kang'atotha", constituency: "Turkana Central", value: "24%", status: "NEEDS ATTENTION" }], "Coverage")).toBe("unit,constituency,Coverage,status\nKang'atotha,Turkana Central,24%,NEEDS ATTENTION");
    expect(toCsv([{ unit: "A, B", constituency: "x", value: "1", status: "s" }], "L").split("\n")[1]).toBe('"A, B",x,1,s');
  });
});
