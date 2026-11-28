import { describe, expect, it } from "vitest";
import { SECTIONS, isSection } from "./sections";

describe("settings sections", () => {
  it("seven sections in design order", () => expect(SECTIONS.map(([k]) => k)).toEqual(["team", "campaigns", "messaging", "compliance", "field", "escalation", "templates"]));
  it("validates params", () => { expect(isSection("field")).toBe(true); expect(isSection("bogus")).toBe(false); expect(isSection(null)).toBe(false); });
});
