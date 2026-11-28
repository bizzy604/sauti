import { describe, expect, it } from "vitest";
import { passwordProblem } from "./password";

describe("passwordProblem", () => {
  it("length first", () => expect(passwordProblem("short1", "short1")).toBe("Use at least 12 characters"));
  it("single class", () => {
    expect(passwordProblem("abcdefghijklm", "abcdefghijklm")).toBe("Mix letters with numbers or symbols");
    expect(passwordProblem("1234567890123", "1234567890123")).toBe("Mix letters with numbers or symbols");
  });
  it("mismatch", () => expect(passwordProblem("pamoja-2027-tk", "pamoja-2027-tx")).toBe("Passwords don't match"));
  it("ok", () => expect(passwordProblem("pamoja-2027-tk", "pamoja-2027-tk")).toBeNull());
});
