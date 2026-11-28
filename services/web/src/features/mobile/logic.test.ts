import { describe, expect, it } from "vitest";
import { EVENTS, MOCK_NOW, SUPPORTER_STATS } from "@/mocks/fixtures";
import { DAILY_NEW_SUPPORTERS, goalPct, greetingDate, momentum, nextEvent, notableWards, shortDate, sparkline } from "./logic";

describe("momentum (01 F-17)", () => {
  it("fixture is Strong", () => expect(momentum(DAILY_NEW_SUPPORTERS)).toMatchObject({ label: "▲ Strong", tone: "up" }));
  it("fixture's last week matches the 318/wk stat", () => expect(DAILY_NEW_SUPPORTERS.slice(-7).reduce((a, b) => a + b, 0)).toBe(SUPPORTER_STATS.weekDelta));
  it("±10% is Steady (boundary inclusive)", () => {
    expect(momentum([...Array(14).fill(10), ...Array(14).fill(11)]).label).toBe("Steady"); // +10.0%
    expect(momentum([...Array(14).fill(10), ...Array(14).fill(9)]).label).toBe("Steady"); // −10.0%
  });
  it("below −10% is Slipping", () => expect(momentum([...Array(14).fill(10), ...Array(14).fill(8)]).label).toBe("▼ Slipping"));
  it("no prior supporters", () => expect(momentum([...Array(14).fill(0), ...Array(14).fill(2)]).growthPct).toBe(100));
});

describe("sparkline", () => {
  it("14 bars, last is the peak", () => {
    const s = sparkline(DAILY_NEW_SUPPORTERS);
    expect(s).toHaveLength(14);
    expect(s[13]).toBe(100);
  });
  it("floor keeps zero days visible", () => expect(sparkline([0, 0, 10]).slice(-3)).toEqual([8, 8, 100]));
});

describe("calendar labels (03 §6.2 reconciliation)", () => {
  it("28 June 2026 is a Sunday", () => expect(greetingDate(MOCK_NOW)).toBe("Sunday · 28 June"));
  it("2 July 2026 is a Thursday", () => expect(shortDate("2026-07-02")).toBe("Thu Jul 02"));
});

describe("notable wards and next event", () => {
  it("strongest, a good-band ward, weakest", () => {
    const [a, b, c] = notableWards();
    expect(a!.name).toBe("Lodwar Township");
    expect(b!.coverage).toBeGreaterThanOrEqual(52);
    expect(b!.coverage).toBeLessThan(70);
    expect(c!.name).toBe("Kerio Delta");
  });
  it("next event from today", () => expect(nextEvent(EVENTS, "2026-06-28")?.title).toBe("Lodwar Stadium Rally"));
  it("none after the last", () => expect(nextEvent(EVENTS, "2026-08-01")).toBeUndefined());
});

describe("goalPct", () => {
  it("40% of 6M", () => expect(goalPct(2_420_000, 6_000_000)).toBe(40));
  it("hidden without a goal", () => expect(goalPct(1, 0)).toBeNull());
  it("clamped", () => expect(goalPct(9e6, 6e6)).toBe(100));
});
