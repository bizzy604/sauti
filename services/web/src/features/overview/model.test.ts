import { describe, expect, it } from "vitest";
import { WORKSPACES } from "@/mocks/fixtures";
import { seedWorkspace } from "@/mocks/workspace-seed";
import { NO_DATA, electionLabel, hero, kpiTiles, onboarding, weakest } from "./model";

const ws = (slug: string) => WORKSPACES.find((w) => w.slug === slug)!;
const ekusi = seedWorkspace(ws("ekusi-senate-2027")).profile;
const nasike = seedWorkspace(ws("nasike-kalokol-mca")).profile;
const all = () => true;
const tiles = (p: typeof ekusi, can: (c: string) => boolean = all) =>
  kpiTiles({ can, p, raisedKes: p.donor.raisedKes, agentsAdded: 0, events: 7, wardTotal: 30, daysToPoll: 408, electionLabel: "10 Aug 2027" });

describe("overview model (03 §9.1)", () => {
  it("county hero: 30 wards, 13% strong (4 wards ≥70%; the prototype's 47% was a fixed-seed paint), all layers", () => {
    const h = hero(ws("ekusi-senate-2027"), ekusi, "coverage");
    expect([h.cells.length, h.strongPct, h.title, h.layers.length]).toEqual([30, 13, "Turkana Coverage Map", 3]);
    expect(h.cells.some((c) => c.color === NO_DATA)).toBe(false);
  });

  it("MCA hero: the ward's polling stations, coverage only", () => {
    const h = hero(ws("nasike-kalokol-mca"), nasike, "sms");
    expect(h.title).toBe("Kalokol Coverage");
    expect(h.unitWord).toBe("stations");
    expect(h.cells).toHaveLength(10);
    expect(h.layers).toEqual(["coverage"]);
    expect(weakest(ws("nasike-kalokol-mca"), nasike).heading).toBe("Weakest Stations");
  });

  it("units without data are grey, never cold", () => {
    const empty = { ...nasike, wards: nasike.wards.map((w) => ({ ...w, contacts: 0 })) };
    expect(hero(ws("ekusi-senate-2027"), empty, "coverage").cells.every((c) => c.color === NO_DATA)).toBe(true);
    expect(weakest(ws("ekusi-senate-2027"), empty).rows).toEqual([]);
  });

  it("design KPI strip", () => {
    expect(tiles(ekusi).map((t) => [t.label, t.value, t.delta])).toEqual([
      ["Supporters", "12,400", "▲ 318 / wk"], ["SMS Delivery", "94.1%", "▲ 1.2 pts"], ["Agents", "45", "22 wards"], ["Raised", "2.4M", "KES · M-Pesa"],
    ]);
  });

  it("FINANCE sees Raised, Events, Wards covered, Days to poll", () => {
    const finance = (c: string) => c === "donors.ledger.read" || c === "events.read";
    expect(tiles(ekusi, finance).map((t) => t.label)).toEqual(["Raised", "Events · 30d", "Wards covered", "Days to poll"]);
    expect(tiles(ekusi, finance)[2]!.value).toBe("22 / 30");
  });

  it("per-workspace KPIs", () => {
    expect(tiles(nasike).slice(0, 3).map((t) => t.value)).toEqual(["2,180", "96.2%", "9"]);
  });

  it("onboarding counts completed steps", () => {
    expect(onboarding("/w/x", { contacts: 0, teamInvited: false, agents: 0, broadcasts: 0 }).done).toBe(0);
    const o = onboarding("/w/x", { contacts: 10, teamInvited: true, agents: 0, broadcasts: 0 });
    expect(o.done).toBe(2);
    expect(o.steps.find((s) => !s.done)!.href).toBe("/w/x/agents");
  });

  it("election label", () => expect(electionLabel("2027-08-10")).toBe("10 Aug 2027"));
});
