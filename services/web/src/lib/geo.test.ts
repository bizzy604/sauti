import { describe, expect, it } from "vitest";
import { WARDS, wardByName } from "@/mocks/fixtures";
import { LAYERS, band, wardStatus } from "./geo";
import { daysToPoll, kes, rel } from "./format";

describe("geo layer bands (03 §9.7)", () => {
  it("coverage thresholds 70/52/38", () => {
    expect(band("coverage", wardByName("Lodwar Township")!)).toBe(0); // 88
    expect(band("coverage", wardByName("Kakuma")!)).toBe(0); // 74
    expect(band("coverage", wardByName("Kalobeyei")!)).toBe(1); // 61
    expect(band("coverage", wardByName("Letea")!)).toBe(2); // 49
    expect(band("coverage", wardByName("Kerio Delta")!)).toBe(3); // 18
  });
  it("every layer has four legend labels", () => {
    for (const l of Object.values(LAYERS)) expect(l.legend).toHaveLength(4);
  });
  it("status badge is three-valued", () => {
    const labels = new Set(WARDS.map((w) => wardStatus(w).label));
    expect([...labels].sort()).toEqual(["NEEDS ATTENTION", "PATCHY", "STRONG"]);
  });
});

describe("format", () => {
  it("days to poll at MOCK_NOW is 408 (03 §6.2)", () => expect(daysToPoll("2027-08-10")).toBe(408));
  it("KES display", () => expect(kes(33900)).toBe("KES 339"));
  it("relative time", () => expect(rel(new Date(Date.parse("2026-06-28T09:28:00+03:00")).toISOString())).toBe("2m"));
});
