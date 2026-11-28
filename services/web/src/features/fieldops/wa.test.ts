import { describe, expect, it } from "vitest";
import { WA_INITIAL, waExpectsText, waReduce, waReplies, waTranscript, type WaAction, type WaState } from "./wa";

const ctx = { ward: "Turkwel" };
const play = (acts: WaAction[]) => acts.reduce<WaState>((s, a) => waReduce(s, a, ctx), WA_INITIAL);
const r = (value: string): WaAction => ({ kind: "reply", value });
const t = (value: string): WaAction => ({ kind: "text", value });

describe("whatsapp field bot", () => {
  it("offers four log types as a list", () => expect(waReplies(WA_INITIAL).map((x) => x.value)).toEqual(["Canvassing", "Rally", "Incident", "Other"]));

  it("canvassing: typed count, sentiment, location, note, confirmation with GPS ward", () => {
    const s = play([r("Canvassing"), t("42"), r("Positive"), r("location"), t("met the chief")]);
    expect(s.step).toBe("done");
    expect(s).toMatchObject({ type: "Canvassing", count: 42, sentiment: "Positive", ward: "Turkwel", note: "met the chief" });
    const last = waTranscript(s).at(-1)!;
    expect(last.from).toBe("bot");
    expect(last.text).toContain("42 reached");
    expect(last.text).toContain("Turkwel");
  });

  it("count must be a typed number (no buckets)", () => {
    const s = play([r("Canvassing"), t("under 25")]);
    expect(s.step).toBe("count");
    expect(s.error).toMatch(/number/);
    expect(waExpectsText(s)).toBe(true);
  });

  it("incident asks kind, then location; note can be skipped", () => {
    const s = play([r("Incident"), r("Violence"), r("location"), r("skip")]);
    expect(s).toMatchObject({ step: "done", incidentKind: "Violence", ward: "Turkwel", note: undefined });
    expect(waTranscript(s).at(-1)!.text).toContain("Incident (Violence) reported");
  });

  it("location step only accepts the share-location reply", () => {
    const s = play([r("Other"), t("Lodwar")]);
    expect(s.step).toBe("location");
    expect(s.error).toContain("Share location");
  });

  it("log another resets", () => expect(play([r("Other"), r("location"), r("skip"), r("reset")])).toEqual(WA_INITIAL));
});
