import { describe, expect, it } from "vitest";
import { eatClock, forcedOffline, offlineReason, parseStored, shouldRegisterSw, staleLabel } from "./pwa";

const at = (iso: string) => new Date(iso);

describe("candidate PWA offline helpers (03 §9.11)", () => {
  it("formats EAT wall-clock time", () => {
    expect(eatClock(at("2026-06-28T03:00:00Z"))).toBe("06:00");
    expect(eatClock(at("2026-06-27T21:05:00Z"))).toBe("00:05");
  });

  it("shows the designed stale line only when offline", () => {
    const now = at("2026-06-28T06:30:00Z");
    expect(staleLabel(true, at("2026-06-28T03:00:00Z"), now)).toBeNull();
    expect(staleLabel(false, at("2026-06-28T03:00:00Z"), now)).toBe("Updated 06:00 · offline");
    expect(staleLabel(false, null, now)).toBe("Offline · not updated yet");
  });

  it("adds the weekday when the last load was an earlier EAT day", () => {
    // Sat 27 Jun 23:50 EAT vs Sun 28 Jun 09:30 EAT
    expect(staleLabel(false, at("2026-06-27T20:50:00Z"), at("2026-06-28T06:30:00Z"))).toBe("Updated Sat 23:50 · offline");
  });

  it("blocks network actions offline with a reason", () => {
    expect(offlineReason(true, "confirm")).toBeNull();
    expect(offlineReason(false, "confirm")).toBe("Reconnect to confirm");
    expect(offlineReason(false, "assign")).toBe("Reconnect to assign agents");
  });

  it("registers the service worker in production or with ?sw=1", () => {
    expect(shouldRegisterSw("production", "")).toBe(true);
    expect(shouldRegisterSw("development", "")).toBe(false);
    expect(shouldRegisterSw("development", "?sw=1")).toBe(true);
    expect(forcedOffline("?offline=1")).toBe(true);
    expect(forcedOffline("?offline=0")).toBe(false);
  });

  it("parses stored timestamps defensively", () => {
    expect(parseStored(null)).toBeNull();
    expect(parseStored("garbage")).toBeNull();
    expect(parseStored("2026-06-28T03:00:00.000Z")?.toISOString()).toBe("2026-06-28T03:00:00.000Z");
  });
});
