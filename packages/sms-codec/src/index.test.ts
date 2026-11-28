import { describe, expect, it } from "vitest";
import { analyze, analyzeMessage, defaultOptOutLine, estimate, renderMerge, replaceTypography } from "./index";

const x = (n: number) => "x".repeat(n);

describe("analyze: GSM-7 boundaries", () => {
  it.each([
    [160, 1], [161, 2], [306, 2], [307, 3], [459, 3], [460, 4],
  ])("%i chars → %i parts", (n, parts) => {
    const a = analyze(x(n));
    expect(a.encoding).toBe("GSM-7");
    expect(a.parts).toBe(parts);
  });
});

describe("analyze: UCS-2 boundaries", () => {
  const u = (n: number) => "é".repeat(0) + "ш".repeat(n); // Cyrillic forces UCS-2
  it.each([
    [70, 1], [71, 2], [134, 2], [135, 3],
  ])("%i chars → %i parts", (n, parts) => {
    const a = analyze(u(n));
    expect(a.encoding).toBe("UCS-2");
    expect(a.parts).toBe(parts);
  });
});

describe("extension characters", () => {
  it("count as 2 septets", () => {
    expect(analyze("€").units).toBe(2);
    expect(analyze("{first_name}").units).toBe(14);
  });
  it("an escape pair is never split across parts", () => {
    // 152 x + € (2 units) would straddle unit 153 → € moves whole to part 2
    const a = analyze(x(152) + "€" + x(10));
    expect(a.parts).toBe(2);
    expect(a.units).toBe(164);
    // part 1 holds 152, part 2 holds 2 + 10 = 12 → remaining 141
    expect(a.remainingInPart).toBe(153 - 12);
  });
});

describe("surrogate pairs", () => {
  it("emoji forces UCS-2 and is never split", () => {
    const a = analyze("a".repeat(66) + "😀" + "a".repeat(10));
    expect(a.encoding).toBe("UCS-2");
    expect(a.offendingChars).toEqual(["😀"]);
    expect(a.units).toBe(78);
    expect(a.parts).toBe(2);
    expect(a.remainingInPart).toBe(67 - 12); // emoji (2) + 10 moved to part 2
  });
  it("Turkana diacritics ï ë force UCS-2", () => {
    expect(analyze("Lokïru").encoding).toBe("UCS-2");
    expect(analyze("Aëmun").offendingChars).toEqual(["ë"]);
  });
});

describe("opt-out line (prototype defect: suffix not counted)", () => {
  it("150-char body + suffix is 2 parts", () => {
    const a = analyzeMessage(x(150), { optOutLine: " Reply STOP to opt out." });
    expect(a.units).toBe(173);
    expect(a.parts).toBe(2);
  });
  it("default line names the shortcode", () => {
    expect(defaultOptOutLine("20384")).toBe(" STOP? SMS STOP to 20384");
  });
});

describe("renderMerge", () => {
  it("replaces every occurrence (prototype replaced only the first)", () => {
    expect(renderMerge("{first_name} {first_name}", { first_name: "Akiru" })).toBe("Akiru Akiru");
  });
  it("uses fallbacks for empty values, never leaves a literal tag when a fallback exists", () => {
    expect(renderMerge("Hujambo {first_name}!", { first_name: "" }, { first_name: "Rafiki" })).toBe("Hujambo Rafiki!");
  });
});

describe("estimate", () => {
  const body = "Hujambo {first_name}! Join Senator Ekusi Lore this Saturday at Lodwar Stadium, 10am. Pamoja tunaweza.";
  it("prototype default audience: 551 × 1 part × KES 0.40 = 220.40 → ceil KES 221", () => {
    const e = estimate({
      body, optOutLine: " Reply STOP to opt out.", recipients: 551, smsRateCents: 40,
      mergeStats: { maxLength: { first_name: 8 }, longestValue: { first_name: "Nakwawii" }, ucs2Recipients: 0 },
    });
    expect(e.maxParts).toBe(1);
    expect(e.costCents).toBe(22100);
  });
  it("847 recipients → KES 339 (ceil of 338.80)", () => {
    const e = estimate({
      body, optOutLine: " Reply STOP to opt out.", recipients: 847, smsRateCents: 40,
      mergeStats: { maxLength: {}, longestValue: { first_name: "Akiru" }, ucs2Recipients: 0 },
    });
    expect(e.costCents).toBe(33900);
  });
  it("UCS-2 names are priced at their UCS-2 part count", () => {
    const e = estimate({
      body, optOutLine: " Reply STOP to opt out.", recipients: 100, smsRateCents: 40,
      mergeStats: { maxLength: {}, longestValue: { first_name: "Akiru" }, ucs2Recipients: 10 },
    });
    // GSM body ~127 units = 1 part; as UCS-2 it is 2 parts
    expect(e.gsmParts).toBe(1);
    expect(e.ucs2Parts).toBe(2);
    expect(e.costCents).toBe(Math.ceil(((90 * 1 + 10 * 2) * 40) / 100) * 100);
  });
});

describe("properties", () => {
  it("no part exceeds its unit budget (packing check)", () => {
    for (let n = 140; n <= 470; n++) {
      const t = x(n) + "€" + x(n % 13);
      const a = analyze(t);
      expect(a.remainingInPart).toBeGreaterThanOrEqual(0);
      expect(a.units).toBeLessThanOrEqual(a.parts === 1 ? 160 : a.parts * 153);
    }
  });
  it("monotonic in length for plain GSM", () => {
    let prev = 1;
    for (let n = 1; n <= 1000; n++) {
      const p = analyze(x(n)).parts;
      expect(p).toBeGreaterThanOrEqual(prev);
      prev = p;
    }
  });
});

describe("replaceTypography", () => {
  it("turns curly quotes and dashes into GSM", () => {
    const t = replaceTypography("“Pamoja” – tunaweza…");
    expect(analyze(t).encoding).toBe("GSM-7");
  });
});
