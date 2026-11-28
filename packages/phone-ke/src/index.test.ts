import { describe, expect, it } from "vitest";
import { formatDisplay, maskPhone, normalizeKenyanMobile } from "./index";

describe("normalizeKenyanMobile", () => {
  it.each([
    ["0712004118", "+254712004118"],
    ["0712 004 118", "+254712004118"],
    ["712004118", "+254712004118"],
    ["254712004118", "+254712004118"],
    ["+254 712 004 118", "+254712004118"],
    ["00254712004118", "+254712004118"],
    ["0110123456", "+254110123456"],
    ["+254-720-551-902", "+254720551902"],
  ])("%s → %s", (input, e164) => {
    const r = normalizeKenyanMobile(input);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.e164).toBe(e164);
  });

  it.each([["", "empty"], ["   ", "empty"], ["12345", "invalid"], ["+255712004118", "invalid"], ["071200411", "invalid"]])(
    "%j rejected (%s)",
    (input, reason) => {
      const r = normalizeKenyanMobile(input);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe(reason);
    },
  );

  it("landline is not a mobile", () => {
    const r = normalizeKenyanMobile("+254202345678");
    expect(r.ok).toBe(false);
  });
});

describe("display and mask", () => {
  it("formats like the design", () => expect(formatDisplay("+254712004118")).toBe("+254 712 004 118"));
  it("masks keeping first national digit and last three", () => {
    expect(maskPhone("+254712004118")).toBe("+254 7•• ••• 118");
    expect(maskPhone("+254 720 551 902")).toBe("+254 7•• ••• 902");
  });
});
