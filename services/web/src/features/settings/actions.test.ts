import { describe, expect, it } from "vitest";
import { getState } from "@/mocks/store";
import { markErasureDone } from "./actions";

describe("markErasureDone (DPA erasure, R-6)", () => {
  it("marks the request DONE and hard-deletes the matching contact", () => {
    const req = getState().erasureRequests.find((r) => r.status === "PENDING")!;
    expect(getState().contacts.some((c) => c.phone === req.phone)).toBe(true);
    markErasureDone(req.id);
    expect(getState().erasureRequests.find((r) => r.id === req.id)!.status).toBe("DONE");
    expect(getState().contacts.some((c) => c.phone === req.phone)).toBe(false);
  });
  it("leaves other contacts untouched", () => {
    const before = getState().contacts.length;
    markErasureDone("does-not-exist");
    expect(getState().contacts.length).toBe(before);
  });
});
