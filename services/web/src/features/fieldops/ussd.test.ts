import { describe, expect, it } from "vitest";
import { USSD_SPEC as spec, start, step, type UssdContext, type UssdResult } from "./ussd";

const two: UssdContext = { ward: "Kalokol", assignments: [{ id: "ws_ekusi27", label: "Ekusi Lore Senate 2027" }, { id: "ws_nasike", label: "Nasike Kalokol MCA" }] };
const one: UssdContext = { ward: "Kalokol", assignments: [{ id: "ws_ekusi27", label: "Ekusi Lore Senate 2027" }] };

function run(ctx: UssdContext, inputs: string[]): UssdResult {
  let r = start(spec, ctx);
  for (const i of inputs) r = step(spec, r.session, i, ctx);
  return r;
}

describe("ussd interpreter (contracts/field/ussd-menu.v1.json)", () => {
  it("dial shows the PIN prompt as CON", () => {
    const r = start(spec, two);
    expect(r.screen.raw.startsWith("CON ")).toBe(true);
    expect(r.screen.text).toContain("6-digit PIN");
    expect(r.screen.mask).toBe(true);
  });

  it("PIN must be exactly 6 digits", () => {
    for (const bad of ["1234", "12345", "1234567", "12a456", ""]) {
      const r = run(two, [bad]);
      expect(r.session.screen).toBe("pin");
      expect(r.screen.text).toContain("exactly 6 digits");
    }
    expect(run(two, ["123456"]).session.screen).toBe("campaign");
  });

  it("checks the PIN when the context has one", () => {
    expect(run({ ...two, pin: "246810" }, ["123456"]).screen.text).toContain("Wrong PIN");
    expect(run({ ...two, pin: "246810" }, ["246810"]).session.screen).toBe("campaign");
  });

  it("campaign step lists assignments and is skipped for a single assignment", () => {
    const r = run(two, ["123456"]);
    expect(r.screen.text).toContain("1. Ekusi Lore Senate 2027");
    expect(r.screen.text).toContain("2. Nasike Kalokol MCA");
    const s = run(one, ["123456"]);
    expect(s.session.screen).toBe("logType");
    expect(s.session.data.campaign).toBe("Ekusi Lore Senate 2027");
  });

  it("happy canvassing path reaches Logged! with the ward and emits a log", () => {
    const r = run(two, ["123456", "1", "1", "47", "1", "1"]);
    expect(r.screen.end).toBe(true);
    expect(r.screen.raw.startsWith("END Logged!")).toBe(true);
    expect(r.screen.text).toContain("Canvassing: 47 contacts");
    expect(r.screen.text).toContain("Positive");
    expect(r.screen.text).toContain("Ward: Kalokol.");
    expect(r.emit).toEqual({ kind: "log", type: "Canvassing", count: 47, sentiment: "Positive", ward: "Kalokol", campaign: "Ekusi Lore Senate 2027" });
  });

  it("rally asks headcount and says attended", () => {
    const r = run(one, ["123456", "2", "1240", "2", "1"]);
    expect(r.screen.text).toContain("Rally: 1240 attended");
    expect(r.emit).toMatchObject({ kind: "log", type: "Rally", count: 1240, sentiment: "Neutral" });
  });

  it("incident path asks incident kind instead of contacts/sentiment", () => {
    const r1 = run(one, ["123456", "3"]);
    expect(r1.session.screen).toBe("incidentKind");
    expect(r1.screen.text).toContain("1. Violence");
    expect(r1.screen.text).toContain("2. Access blocked");
    const r = step(spec, r1.session, "3", one);
    expect(r.screen.end).toBe(true);
    expect(r.screen.text).toContain("Incident reported");
    expect(r.emit).toEqual({ kind: "incident", incidentKind: "Supplies", ward: "Kalokol", campaign: "Ekusi Lore Senate 2027" });
  });

  it("invalid menu choice re-prompts without advancing; cancel ends with no emit", () => {
    const r = run(one, ["123456", "9"]);
    expect(r.session.screen).toBe("logType");
    expect(r.screen.text.startsWith("Invalid choice.")).toBe(true);
    const c = run(one, ["123456", "1", "10", "3", "2"]);
    expect(c.screen.end).toBe(true);
    expect(c.emit).toBeUndefined();
  });

  it("an ended session ignores further input", () => {
    const r = run(one, ["123456", "1", "5", "1", "1"]);
    const again = step(spec, r.session, "1", one);
    expect(again.session).toBe(r.session);
    expect(again.emit).toBeUndefined();
  });
});
