/**
 * Messages: pure logic (deterministic, unit-tested). Stands in for the estimate endpoint's audience
 * intersection + mergeStats (03 §9.3) until the messaging service exists. No React. Ward counts come from
 * the ACTIVE workspace's profile (the estimate endpoint is workspace-scoped).
 */
import { analyzeMessage, detectEncoding, estimate, renderMerge, type Analysis, type MergeStats } from "@sauti/sms-codec";
import type { Contact } from "@/mocks/fixtures";
import { getState } from "@/mocks/store";

export type Channel = "sms" | "wa" | "both";

/** The prototype's default draft (Messages prototype state). */
export const DEFAULT_BODY = "Hujambo {first_name}! Join Senator Ekusi Lore this Saturday at Lodwar Stadium, 10am. Pamoja tunaweza.";
export const DEFAULT_WARDS = ["Kalokol", "Lodwar Township", "Turkwel"];
export const DEFAULT_TAGS = ["activist"];
export const MERGE_TAGS = ["{first_name}", "{ward}", "{candidate}"] as const;

/** Composer ward catalogue of the active workspace (prototype order for the design dataset). */
export const wardCatalog = (): string[] => Object.keys(getState().profile.wardOptedIn);

/** Opted-in supporters in a ward of the active workspace (non-catalogue wards fall back to its map data). */
export function wardOptedIn(ward: string): number {
  const p = getState().profile;
  if (p.wardOptedIn[ward] !== undefined) return p.wardOptedIn[ward]!;
  const w = p.wards.find((x) => x.name === ward);
  return w ? Math.round(w.contacts * 0.9) : 0;
}

/**
 * Composer defaults for the active workspace: the prototype draft (3 wards × activist = 551) where its
 * wards exist, otherwise the workspace's own wards with no tag filter and a body naming its candidate.
 */
export function composerDefaults(candidate: string): { body: string; wards: string[]; tags: string[] } {
  const cat = wardCatalog();
  if (DEFAULT_WARDS.every((w) => cat.includes(w))) return { body: DEFAULT_BODY, wards: DEFAULT_WARDS, tags: DEFAULT_TAGS };
  return { body: `Hujambo {first_name}! ${candidate} wants to hear from you in {ward}. Karibu to our next baraza. Pamoja tunaweza.`, wards: cat.slice(0, 3), tags: [] };
}

/** Share of a ward's opted-in supporters carrying a tag (fixture stand-in for the API intersection). */
const TAG_SHARE: Record<string, number> = { activist: 0.315, youth: 0.42, women_leader: 0.18, elder: 0.22, canvasser: 0.08, organiser: 0.05, driver: 0.02 };
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Deterministic ±6% per-ward variation for every tag except `activist` (keeps the canonical 551). */
function jitter(ward: string, tag: string): number {
  return tag === "activist" ? 1 : 1 + ((hash(ward + "|" + tag) % 13) - 6) / 100;
}
export function tagCount(ward: string, tag: string): number {
  const total = wardOptedIn(ward);
  return Math.min(total, Math.round(total * (TAG_SHARE[tag] ?? 0.05) * jitter(ward, tag)));
}

/** Opted-in recipients in one ward with ANY of the tags (union by inclusion–exclusion under independence). */
export function wardRecipients(ward: string, tags: string[]): number {
  const total = wardOptedIn(ward);
  if (!tags.length) return total;
  if (tags.length === 1) return tagCount(ward, tags[0]!);
  const miss = tags.reduce((p, t) => p * (1 - tagCount(ward, t) / Math.max(1, total)), 1);
  return Math.round(total * (1 - miss));
}

const WA_SHARE: Record<string, number> = { "Kalokol": 0.41, "Lodwar Township": 0.56, "Turkwel": 0.38, "Kerio Delta": 0.22, "Kang'atotha": 0.27, "Lokichar": 0.35 };
/** WhatsApp-eligible (separate WhatsApp opt-in, 01 F-12 AC-4). */
export function wardWaEligible(ward: string, recipients: number): number {
  return Math.round(recipients * (WA_SHARE[ward] ?? 0.3));
}

/** Longest first name and non-GSM name counts per ward (estimate mergeStats stand-in). */
const LONGEST_FIRST: Record<string, string> = { "Kalokol": "Ngamatak", "Lodwar Township": "Lokorikeju", "Turkwel": "Ngasike", "Kerio Delta": "Akaale", "Kang'atotha": "Nakiru", "Lokichar": "Ekalale" };
const UCS2_NAMES: Record<string, number> = { "Kang'atotha": 3, "Kerio Delta": 2 };

export interface Audience {
  kind: "filter" | "selection";
  label: string;
  /** opted-in SMS recipients */
  recipients: number;
  waEligible: number;
  wards: string[];
  mergeStats: MergeStats;
  /** selection only: how many selected and how many skipped (pending/revoked/opted-out/removed) */
  selected?: number;
  skipped?: number;
}

/** Audience from ward/tag filters. No wards = "All opted-in supporters" across the catalogue. */
export function filterAudience(wards: string[], tags: string[], candidate: string): Audience {
  const pool = wards.length ? wards : wardCatalog();
  let recipients = 0, wa = 0, ucs2 = 0, longest = "", longestWard = "";
  for (const w of pool) {
    const r = wardRecipients(w, tags);
    recipients += r;
    wa += wardWaEligible(w, r);
    ucs2 += Math.round((UCS2_NAMES[w] ?? 0) * (r / Math.max(1, wardOptedIn(w))));
    const name = LONGEST_FIRST[w] ?? "Lokwawi";
    if (name.length > longest.length) longest = name;
    if (w.length > longestWard.length) longestWard = w;
  }
  const label = (wards.length ? `${wards.length} ward${wards.length === 1 ? "" : "s"}` : "All opted-in supporters") + (tags.length ? ` · #${tags.join(" #")}` : "");
  return { kind: "filter", label, recipients, waEligible: wa, wards: pool, mergeStats: stats(longest, longestWard, candidate, ucs2) };
}

/** Audience from an explicit contact selection (bulk Message / detail ✉ Message). Only OPTED_IN receive. */
export function selectionAudience(contacts: Contact[], candidate: string): Audience {
  const ok = contacts.filter((c) => c.consent === "OPTED_IN" && !c.deletedAt);
  let longest = "", longestWard = "", ucs2 = 0;
  for (const c of ok) {
    if (c.first.length > longest.length) longest = c.first;
    if (c.ward.length > longestWard.length) longestWard = c.ward;
    if (detectEncoding(c.first + c.last).encoding === "UCS-2") ucs2++;
  }
  return {
    kind: "selection",
    label: contacts.length === 1 ? `${contacts[0]!.first} ${contacts[0]!.last}` : `${contacts.length} selected contacts`,
    recipients: ok.length, waEligible: ok.filter((c) => c.whatsappOptIn).length,
    wards: [...new Set(ok.map((c) => c.ward))],
    mergeStats: stats(longest, longestWard, candidate, ucs2),
    selected: contacts.length, skipped: contacts.length - ok.length,
  };
}

function stats(first: string, ward: string, candidate: string, ucs2: number): MergeStats {
  return {
    maxLength: { first_name: first.length, ward: ward.length, candidate: candidate.length },
    longestValue: { first_name: first, ward, candidate },
    ucs2Recipients: ucs2,
  };
}

/** `?audience=contact:<id>` | `selection:<id1>,<id2>` → contact ids (null when absent/invalid). */
export function parseAudienceParam(v: string | null): string[] | null {
  if (!v) return null;
  const m = /^(contact|selection):(.+)$/.exec(v);
  if (!m) return null;
  const ids = m[2]!.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length ? ids : null;
}

export interface Draft { body: string; channel: Channel; optOutLine: string; audience: Audience; smsRateCents: number; waRateCents: number; templateChosen: boolean }
export interface DraftEstimate {
  /** worst-case analysis of the body as sent (longest merge values + opt-out line) */
  counter: Analysis;
  /** body has merge tags, so the counter is an upper bound */
  approx: boolean;
  parts: number;
  segments: number;
  smsCostCents: number;
  waCostCents: number;
  costCents: number;
  smsRecipients: number;
  waRecipients: number;
}

const ceilShilling = (cents: number) => Math.ceil(cents / 100) * 100;

export function draftEstimate(d: Draft): DraftEstimate {
  const counter = analyzeMessage(renderMerge(d.body, d.audience.mergeStats.longestValue), { optOutLine: d.optOutLine });
  const useSms = d.channel !== "wa";
  const useWa = d.channel !== "sms";
  const smsRecipients = useSms ? d.audience.recipients : 0;
  const waRecipients = useWa ? d.audience.waEligible : 0;
  const sms = useSms && d.body.trim()
    ? estimate({ body: d.body, optOutLine: d.optOutLine, recipients: smsRecipients, mergeStats: d.audience.mergeStats, smsRateCents: d.smsRateCents })
    : null;
  const smsCostCents = sms?.costCents ?? 0;
  const waCostCents = useWa && d.templateChosen ? ceilShilling(waRecipients * d.waRateCents) : 0;
  const parts = sms?.maxParts ?? (useSms ? counter.parts : 0);
  let smsSegments = 0;
  if (sms) {
    const ucs2 = sms.encoding === "UCS-2" ? 0 : Math.min(smsRecipients, d.audience.mergeStats.ucs2Recipients);
    smsSegments = (smsRecipients - ucs2) * sms.gsmParts + ucs2 * sms.ucs2Parts;
  }
  return {
    counter, approx: /\{[a-z_]+\}/.test(d.body), parts, segments: smsSegments + waRecipients,
    smsCostCents, waCostCents, costCents: smsCostCents + waCostCents, smsRecipients, waRecipients,
  };
}

/** Why Review & Send is disabled, or null when sendable (03 §8 gated primary buttons). */
export function reviewBlocker(d: Draft, e: DraftEstimate, walletCents: number): string | null {
  if (d.channel !== "wa" && !d.body.trim()) return "Write a message first";
  if (d.channel !== "sms" && !d.templateChosen) return "Choose a WhatsApp template";
  if (e.smsRecipients + e.waRecipients === 0) return "No opted-in recipients in this audience";
  if (e.costCents > walletCents) return "Top up required";
  return null;
}

/* ---------------- schedule picker ---------------- */
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** YYYY-MM-DD of an instant in EAT (UTC+3, no DST). */
export function eatDate(d: Date): string {
  return new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}
/** "2026-07-02" → "Thu Jul 02" (weekday computed, never copied from the prototype). */
export function dayLabel(ymd: string): string {
  const wd = WD[new Date(ymd + "T12:00:00Z").getUTCDay()]!;
  return `${wd} ${MO[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(8, 10)}`;
}
function addDays(ymd: string, n: number): string {
  const d = new Date(ymd + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Today, Tomorrow, then the dates of the next two upcoming events (03 §6.2 reconciliation). */
export function scheduleDates(now: Date, eventDates: string[]): { ymd: string; label: string }[] {
  const today = eatDate(now), tomorrow = addDays(today, 1);
  const upcoming = [...new Set(eventDates)].filter((d) => d > tomorrow).sort().slice(0, 2);
  return [{ ymd: today, label: "Today" }, { ymd: tomorrow, label: "Tomorrow" }, ...upcoming.map((ymd) => ({ ymd, label: dayLabel(ymd) }))];
}
export const SCHEDULE_TIMES = ["08:00", "10:00", "12:00", "17:00", "19:00"];
export function scheduleInstant(ymd: string, hhmm: string): Date {
  return new Date(`${ymd}T${hhmm}:00+03:00`);
}
/** Scheduled sends must be at least 5 minutes out (they become uncancellable inside 5 min). */
export function isSchedulable(ymd: string, hhmm: string, now: Date): boolean {
  return /^\d{2}:\d{2}$/.test(hhmm) && scheduleInstant(ymd, hhmm).getTime() - now.getTime() >= 5 * 60_000;
}
export function cancelWindowOpen(scheduledFor: string, now: Date): boolean {
  return new Date(scheduledFor).getTime() - now.getTime() > 5 * 60_000;
}
export function scheduleSummary(ymd: string, hhmm: string, now: Date): string {
  const today = eatDate(now);
  const label = ymd === today ? "Today" : ymd === addDays(today, 1) ? "Tomorrow" : dayLabel(ymd);
  return `${label} at ${hhmm}`;
}

/* ---------------- AI assist (mock, deterministic) ---------------- */
export interface Variant { text: string; analysis: Analysis }
/** Up to 3 rewrites. Mock for POST /ai/draft; each carries its own part count and encoding. */
export function aiVariants(body: string, optOutLine: string, candidate: string): Variant[] {
  const firstSentence = body.split(/(?<=[.!?])\s/)[0] ?? body;
  const texts = [
    `Hujambo {first_name}! Kura yako ni sauti yako. Join ${candidate} at Lodwar Stadium this Saturday 10am. Tujenge Turkana pamoja.`,
    body.length > 90 ? `${firstSentence.trim()} Pamoja tunaweza.` : `${body.trim()} Reply YES to confirm.`,
    `Habari {first_name} of {ward}! ${candidate} wants to hear from you this Saturday, 10am, Lodwar Stadium. Karibu!`,
  ];
  return [...new Set(texts)].filter((t) => t.trim() && t !== body).slice(0, 3).map((text) => ({ text, analysis: analyzeMessage(text, { optOutLine }) }));
}
