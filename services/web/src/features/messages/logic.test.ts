import { describe, expect, it } from "vitest";
import { analyzeMessage, defaultOptOutLine } from "@sauti/sms-codec";
import { CONTACTS, EVENTS, MOCK_NOW, RECENT_BROADCASTS, WALLET } from "@/mocks/fixtures";
import {
  DEFAULT_BODY, DEFAULT_TAGS, DEFAULT_WARDS, aiVariants, cancelWindowOpen, dayLabel, draftEstimate, filterAudience,
  isSchedulable, parseAudienceParam, reviewBlocker, scheduleDates, selectionAudience, wardRecipients, type Draft,
} from "./logic";
import { deliveryRow, deliveryRows, reportModel, wardBars } from "./report";
import { fillTemplate, templateVarCount, WA_TEMPLATES } from "./templates";

const OPT_OUT = defaultOptOutLine(WALLET.shortcode);
const draft = (over: Partial<Draft> = {}): Draft => ({
  body: DEFAULT_BODY, channel: "sms", optOutLine: OPT_OUT, smsRateCents: WALLET.smsRateCents, waRateCents: WALLET.waRateCents,
  templateChosen: false, audience: filterAudience(DEFAULT_WARDS, DEFAULT_TAGS, "Ekusi Lore"), ...over,
});

describe("audience (03 §6.2 reconciliation)", () => {
  it("default 3 wards × activist = 551", () => expect(filterAudience(DEFAULT_WARDS, DEFAULT_TAGS, "x").recipients).toBe(551));
  it("no wards = all opted-in 2,690", () => expect(filterAudience([], [], "x").recipients).toBe(2690));
  it("adding a tag never grows a ward, adding a second tag never shrinks it", () => {
    for (const w of DEFAULT_WARDS) {
      expect(wardRecipients(w, ["youth"])).toBeLessThanOrEqual(wardRecipients(w, []));
      expect(wardRecipients(w, ["youth", "elder"])).toBeGreaterThanOrEqual(wardRecipients(w, ["youth"]));
    }
  });
  it("default audience is GSM-7 only (no UCS-2 names)", () => expect(filterAudience(DEFAULT_WARDS, DEFAULT_TAGS, "x").mergeStats.ucs2Recipients).toBe(0));
  it("selection counts only opted-in, reports skipped", () => {
    const a = selectionAudience(CONTACTS.filter((c) => ["ctc_akiru", "ctc_mary", "ctc_grace"].includes(c.id)), "x");
    expect(a.recipients).toBe(1);
    expect(a.selected).toBe(3);
    expect(a.skipped).toBe(2);
  });
  it("parses deep links", () => {
    expect(parseAudienceParam("contact:ctc_akiru")).toEqual(["ctc_akiru"]);
    expect(parseAudienceParam("selection:ctc_akiru,ctc_mary")).toEqual(["ctc_akiru", "ctc_mary"]);
    expect(parseAudienceParam("ward:x")).toBeNull();
    expect(parseAudienceParam(null)).toBeNull();
  });
});

describe("estimate", () => {
  it("default draft costs KES 221 (551 × 1 part × 0.40, ceil)", () => {
    const e = draftEstimate(draft());
    expect(e.parts).toBe(1);
    expect(e.costCents).toBe(22100);
    expect(e.segments).toBe(551);
  });
  it("150-char GSM body + opt-out line is 2 parts (prototype bug 1)", () => {
    expect(analyzeMessage("a".repeat(150), { optOutLine: OPT_OUT }).parts).toBe(2);
  });
  it("Both channel sums SMS and WhatsApp", () => {
    const e = draftEstimate(draft({ channel: "both", templateChosen: true }));
    expect(e.waRecipients).toBeGreaterThan(0);
    expect(e.costCents).toBe(e.smsCostCents + e.waCostCents);
    expect(e.waCostCents % 100).toBe(0);
  });
  it("blockers", () => {
    expect(reviewBlocker(draft({ body: " " }), draftEstimate(draft({ body: " " })), 1e9)).toBe("Write a message first");
    const d = draft();
    expect(reviewBlocker(d, draftEstimate(d), 100)).toBe("Top up required");
    const empty = draft({ audience: selectionAudience(CONTACTS.filter((c) => c.consent === "REVOKED"), "x") });
    expect(reviewBlocker(empty, draftEstimate(empty), 1e9)).toBe("No opted-in recipients in this audience");
    expect(reviewBlocker(draft({ channel: "wa" }), draftEstimate(draft({ channel: "wa" })), 1e9)).toBe("Choose a WhatsApp template");
    expect(reviewBlocker(d, draftEstimate(d), WALLET.balanceCents)).toBeNull();
  });
  it("UCS-2 names raise the worst case", () => {
    const d = draft({ audience: filterAudience(["Kang'atotha"], [], "x") });
    expect(d.audience.mergeStats.ucs2Recipients).toBeGreaterThan(0);
    const e = draftEstimate(d);
    expect(e.segments).toBeGreaterThan(d.audience.recipients);
  });
});

describe("schedule", () => {
  it("chips: Today, Tomorrow, then next two event dates with computed weekdays", () => {
    const d = scheduleDates(MOCK_NOW, EVENTS.map((e) => e.date));
    expect(d.map((x) => x.label)).toEqual(["Today", "Tomorrow", "Thu Jul 02", "Mon Jul 06"]);
  });
  it("weekday labels", () => expect(dayLabel("2026-06-28")).toBe("Sun Jun 28"));
  it("past and inside-5-min times are blocked", () => {
    expect(isSchedulable("2026-06-28", "08:00", MOCK_NOW)).toBe(false);
    expect(isSchedulable("2026-06-28", "09:33", MOCK_NOW)).toBe(false);
    expect(isSchedulable("2026-06-28", "10:00", MOCK_NOW)).toBe(true);
    expect(isSchedulable("2026-06-28", "bad", MOCK_NOW)).toBe(false);
  });
  it("cancel window closes 5 minutes before dispatch", () => {
    expect(cancelWindowOpen("2026-06-28T09:34:00+03:00", MOCK_NOW)).toBe(false);
    expect(cancelWindowOpen("2026-06-28T10:00:00+03:00", MOCK_NOW)).toBe(true);
  });
});

describe("AI variants", () => {
  it("returns up to 3 variants, each analysed, none equal to the body", () => {
    const v = aiVariants(DEFAULT_BODY, OPT_OUT, "Ekusi Lore");
    expect(v.length).toBeGreaterThan(0);
    expect(v.length).toBeLessThanOrEqual(3);
    for (const x of v) { expect(x.text).not.toBe(DEFAULT_BODY); expect(x.analysis.parts).toBeGreaterThan(0); }
  });
});

describe("delivery report", () => {
  const rally = RECENT_BROADCASTS[0]!;
  it("fixture rally report: 847 recipients, 99.3% → 6 failed, 1 part", () => {
    const m = reportModel(rally, WALLET.smsRateCents);
    expect(m.status).toBe("SENT");
    expect(m.recipients).toBe(847);
    expect(m.failed).toBe(6);
    expect(m.delivered).toBe(841);
    expect(m.parts).toBe(1);
    expect(m.pct).toBe(100);
  });
  it("exactly `failed` rows fail and rows are deterministic", () => {
    const m = reportModel(rally, WALLET.smsRateCents);
    expect(deliveryRows(m, "Failed", "").length).toBe(6);
    expect(deliveryRow(42, m)).toEqual(deliveryRow(42, m));
    expect(deliveryRow(0, m).name).toBe("Akiru Lokol");
  });
  it("search by name", () => {
    const m = reportModel(rally, WALLET.smsRateCents);
    expect(deliveryRows(m, "All", "akiru lokol").length).toBeGreaterThan(0);
  });
  it("scheduled: all queued, bars at 0", () => {
    const m = reportModel({ ...rally, status: "SCHEDULED", recipients: 551 }, WALLET.smsRateCents);
    expect(deliveryRows(m, "Queued", "").length).toBe(551);
    expect(wardBars(m).every((b) => b.pct === 0)).toBe(true);
  });
  it("sending: delivered + failed + sending = recipients", () => {
    const m = reportModel({ ...rally, status: "SENDING", recipients: 100, delivered: 40, failed: 2 }, WALLET.smsRateCents);
    const all = deliveryRows(m, "All", "");
    expect(all.filter((r) => r.status === "Delivered").length).toBe(40);
    expect(all.filter((r) => r.status === "Failed").length).toBe(2);
    expect(all.filter((r) => r.status === "Sending").length).toBe(58);
    expect(m.pct).toBe(42);
  });
});

describe("templates", () => {
  it("fills positional variables", () => {
    const t = WA_TEMPLATES[0]!;
    expect(templateVarCount(t.body)).toBe(3);
    expect(fillTemplate(t.body, t.defaults)).toContain("{first_name}");
    expect(fillTemplate(t.body, t.defaults)).not.toContain("{{");
  });
});
