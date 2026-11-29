"use client";
import { useEffect, useState } from "react";
import { MOCK_NOW } from "@/mocks/fixtures";

/**
 * The console's clock. Mocks freeze "today" at MOCK_NOW (03 §6.2) but countdowns must visibly tick, so the
 * mock clock is MOCK_NOW plus the real time elapsed since the page loaded.
 */
const BOOT = typeof performance !== "undefined" ? performance.now() : 0;
export const mockNow = () => new Date(MOCK_NOW.getTime() + ((typeof performance !== "undefined" ? performance.now() : 0) - BOOT));

/** Ticking clock for countdowns. Renders MOCK_NOW on the server and first paint (no hydration mismatch). */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(MOCK_NOW);
  useEffect(() => {
    const t = setInterval(() => setNow(mockNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
