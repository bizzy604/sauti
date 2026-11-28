import { describe, expect, it } from "vitest";
import { AGENTS, COVERAGE_GAPS, WORKSPACES } from "@/mocks/fixtures";
import { agentStats, filterAgents, gapRows, inScope, initialsOf, leaderboard, registerBlocker, roleCounts } from "./logic";

describe("agents roster", () => {
  it("role counts include Drivers and Field coordinators (prototype delta)", () => {
    const c = roleCounts(AGENTS);
    expect(c.all).toBe(8);
    expect(c.Canvasser).toBe(5);
    expect(c.Driver).toBe(1);
    expect(c["Field coordinator"]).toBe(1);
    expect(c.Organiser).toBe(1);
  });
  it("filters by role and search (name, ward, phone digits incl. 07…)", () => {
    expect(filterAgents(AGENTS, "Driver", "").map((a) => a.name)).toEqual(["Mary Ekomwa"]);
    expect(filterAgents(AGENTS, "all", "kerio").map((a) => a.name)).toEqual(["Asha Akolong"]);
    expect(filterAgents(AGENTS, "all", "0701 920").map((a) => a.name)).toEqual(["Joseph Ngikatap"]);
    expect(filterAgents(AGENTS, "Canvasser", "joseph")).toHaveLength(0);
  });
  it("leaderboard sorts by logs", () => expect(leaderboard(AGENTS).map((a) => a.logs)).toEqual([18, 14, 11, 9]));
});

describe("coverage gaps", () => {
  it("fixture values unchanged with the fixture roster", () => {
    expect(gapRows(COVERAGE_GAPS, AGENTS, AGENTS).map((g) => [g.ward, g.have, g.need])).toEqual(COVERAGE_GAPS);
  });
  it("registering into a ward raises its count; reassigning out lowers it", () => {
    const added = [...AGENTS, { ...AGENTS[0]!, id: "x", ward: "Kerio Delta" }];
    expect(gapRows(COVERAGE_GAPS, AGENTS, added)[0]!.have).toBe(2);
    const moved = AGENTS.map((a) => (a.name === "Asha Akolong" ? { ...a, ward: "Kalokol" } : a));
    expect(gapRows(COVERAGE_GAPS, AGENTS, moved)[0]!.have).toBe(0);
  });
  it("bar colour: red under 40%, amber otherwise, green when filled", () => {
    const g = gapRows([["A", 1, 3], ["B", 1, 2], ["C", 2, 2]], [], []);
    expect(g.map((x) => x.color)).toEqual(["#A23A2E", "#C98A2E", "#0E5A3B"]);
  });
});

describe("register form", () => {
  it("gated with a reason until name + valid phone", () => {
    expect(registerBlocker("", null, "")).toBe("Add name & phone");
    expect(registerBlocker("Ann", null, "")).toBe("Add a phone");
    expect(registerBlocker("Ann", null, "0712")).toBe("Fix the phone number");
    expect(registerBlocker("", "+254712004118", "0712004118")).toBe("Add a name");
    expect(registerBlocker("Ann", "+254712004118", "0712004118")).toBeNull();
  });
  it("initials", () => expect(initialsOf("  akiru  lokol ")).toBe("AL"));
  it("scope check warns for out-of-ward picks in an MCA workspace", () => {
    const mca = WORKSPACES.find((w) => w.scopeLevel === "WARD")!;
    expect(inScope(mca, "Kalokol")).toBe(true);
    expect(inScope(mca, "Turkwel")).toBe(false);
    expect(inScope(WORKSPACES[0]!, "Turkwel")).toBe(true);
  });
  it("stats move with registrations", () => {
    expect(agentStats(AGENTS)[0]!.value).toBe("45");
    expect(agentStats([...AGENTS, AGENTS[0]!])[0]!.value).toBe("46");
  });
});
