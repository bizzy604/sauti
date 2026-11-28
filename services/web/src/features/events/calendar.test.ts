import { describe, expect, it } from "vitest";
import { MOCK_NOW } from "@/mocks/fixtures";
import { addMonths, daysBetween, isMonth, monthGrid, monthLabel, shortDate, todayEAT } from "./calendar";
import { attendanceWindow, inviteQuote } from "./actions";

describe("calendar math (03 §9.5)", () => {
  it("July 2026 starts on Wednesday with 31 days", () => {
    const g = monthGrid("2026-07");
    expect(g.offset).toBe(3);
    expect(g.days).toBe(31);
    expect(g.cells.slice(0, 3)).toEqual([null, null, null]);
    expect(g.cells[3]).toEqual({ day: 1, iso: "2026-07-01" });
    expect(g.cells.length).toBe(35);
    expect(g.cells.filter(Boolean)).toHaveLength(31);
  });
  it("February 2027 starts on Monday with 28 days", () => {
    const g = monthGrid("2027-02");
    expect(g.offset).toBe(1);
    expect(g.days).toBe(28);
    expect(g.cells.length).toBe(35);
    expect(g.cells.at(-1)).toBeNull();
  });
  it("leap February and a six-week month", () => {
    expect(monthGrid("2028-02").days).toBe(29);
    expect(monthGrid("2026-08").cells.length).toBe(42); // starts Saturday, 31 days
  });
  it("month arithmetic across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(monthLabel("2026-07")).toBe("July 2026");
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-07")).toBe(true);
  });
  it("today in EAT and weekday labels", () => {
    expect(todayEAT(MOCK_NOW)).toBe("2026-06-28");
    expect(todayEAT(new Date("2026-06-28T22:30:00Z"))).toBe("2026-06-29"); // 01:30 EAT next day
    expect(shortDate("2026-07-02")).toBe("Thu Jul 02");
    expect(daysBetween("2026-06-28", "2026-07-02")).toBe(4);
  });
});

describe("event rules", () => {
  it("RSVP invite quote: ceil to the shilling, blocked at 0 recipients or low balance", () => {
    expect(inviteQuote(412, 40, 1_000_000)).toEqual({ recipients: 412, parts: 1, costCents: 16_500, balanceAfterCents: 983_500, blocked: null });
    expect(inviteQuote(0, 40, 1_000_000).blocked).toBe("No opted-in supporters in this ward");
    expect(inviteQuote(412, 40, 10_000).blocked).toBe("Top up required");
  });
  it("attendance opens on the event day and locks 48 h after", () => {
    expect(attendanceWindow("2026-07-02", "2026-06-28")).toBe("not_yet");
    expect(attendanceWindow("2026-06-28", "2026-06-28")).toBe("open");
    expect(attendanceWindow("2026-06-26", "2026-06-28")).toBe("open");
    expect(attendanceWindow("2026-06-25", "2026-06-28")).toBe("locked");
  });
});
