/**
 * Per-workspace fixture data (D-03: each campaign is an isolated workspace). Every workspace gets its
 * own contacts, agents, events, ledger, broadcasts, settings and headline numbers ("profile", the
 * values the real API returns from aggregates). Seeds are deterministic: same workspace, same data.
 *
 * - `ekusi-senate-2027`: the Turkana design dataset (prototype values).
 * - `office-ekusi-lore`: casework only (CRM issues), no campaign data.
 * - `turkana-caucus`: the archived 2022 campaign, read-only history.
 * - `nasike-kalokol-mca`: another account's MCA campaign scoped to Kalokol ward.
 * - anything else (created by the wizard): empty, so Overview shows the onboarding checklist.
 *   A campaign resumed from an archive starts with that archive's supporters as PENDING.
 */
import * as F from "./fixtures";
import type { Broadcast } from "./store";

export type Source = F.Source;

/** Headline aggregates per workspace (server-computed in production). */
export interface Profile {
  /** true for a workspace with no data yet: Overview shows the onboarding checklist */
  empty: boolean;
  supporters: { total: number; weekDelta: number; optedIn: number; pending: number; revoked: number };
  /** opted-in supporters per ward (composer chips, RSVP invites) */
  wardOptedIn: Record<string, number>;
  allOptedIn: number;
  sms: { deliveryPct: string; deltaPts: string };
  agents: { total: number; newThisWeek: number; activeWeek: number; wardsCovered: number; avgLogs: number };
  coverageGaps: [string, number, number][];
  donor: {
    raisedKes: number; donations: number; avgGiftKes: number; medianKes: number; weekKes: number; matchRate: string; autoMatched: number;
    weeklyK: number[]; sourceBase: Record<F.Source, number>;
  };
  /** Daraja C2B confirmations the M-Pesa verify call checks against */
  c2b: { ref: string; amountCents: number }[];
  /** new supporters per day, last 28 days (candidate momentum) */
  dailyNew: number[];
  /** field-log aggregates before the feed rows the store holds (logs today / last hour), active agents, wards with logs */
  field: { logsTodayBase: number; logsLastHour: number; activeAgents: number; wardsActive: number; avgLogTime: string };
  /** ward metrics for this workspace's map (coverage, SMS rate, agents, contacts per ward) */
  wards: F.Ward[];
}

export interface WsData {
  contacts: F.Contact[];
  agents: F.Agent[];
  events: F.CampaignEvent[];
  donations: F.Donation[];
  unmatched: typeof F.UNMATCHED;
  issues: F.Issue[];
  incidents: typeof F.INCIDENTS;
  fieldLogs: F.FieldLog[];
  members: typeof F.MEMBERS;
  broadcasts: Broadcast[];
  walletCents: number;
  segments: { id: string; name: string; wards: string[]; tags: string[] }[];
  invites: { id: string; to: string; role: F.Workspace["role"]; sentAt: string }[];
  senderIds: { value: string; status: string; purpose?: string }[];
  escalationRoutes: typeof F.ESCALATION_ROUTES;
  erasureRequests: { id: string; requester: string; phone: string; receivedAt: string; status: "PENDING" | "DONE" }[];
  settings: {
    optInKeyword: string; optOutLine: string; fundraisingGoalKes: number; anonymiseLogs: boolean;
    crmTemplate: string; wardTargets: Record<string, number>;
  };
  profile: Profile;
}

const ago = (mins: number) => new Date(F.MOCK_NOW.getTime() - mins * 60_000).toISOString();
const clone = <T,>(v: T): T => structuredClone(v);
const CRM_TEMPLATE = "Habari {first_name}, your {category} request in {ward} has been resolved. Asante, {office_title} {candidate_name}.";
const optOut = (shortcode: string) => " STOP? SMS STOP to " + shortcode;

const ZERO_SOURCES: Record<F.Source, number> = { "M-Pesa": 0, Cash: 0, EFT: 0, Cheque: 0 };

function emptyProfile(wards: F.Ward[]): Profile {
  return {
    empty: true,
    supporters: { total: 0, weekDelta: 0, optedIn: 0, pending: 0, revoked: 0 },
    wardOptedIn: {}, allOptedIn: 0,
    sms: { deliveryPct: "—", deltaPts: "no sends yet" },
    agents: { total: 0, newThisWeek: 0, activeWeek: 0, wardsCovered: 0, avgLogs: 0 },
    coverageGaps: [],
    donor: { raisedKes: 0, donations: 0, avgGiftKes: 0, medianKes: 0, weekKes: 0, matchRate: "—", autoMatched: 0, weeklyK: [0, 0, 0, 0, 0, 0, 0, 0], sourceBase: { ...ZERO_SOURCES } },
    c2b: [],
    dailyNew: Array(28).fill(0),
    field: { logsTodayBase: 0, logsLastHour: 0, activeAgents: 0, wardsActive: 0, avgLogTime: "—" },
    wards,
  };
}

/** Seeded donation ids (fixture rows); anything else was recorded in this session. */
export const isSeedDonation = (id: string) => /^(dn\d+|nk_dn\d+)$/.test(id);

/** Ward metrics with no campaign activity: grey "No data" on the map, never "cold". */
export const zeroWards = (): F.Ward[] => F.WARDS.map((w) => ({ ...w, coverage: 0, sms: 0, volunteers: 0, contacts: 0 }));

/* ------------------------------------------------------------------ Ekusi (design dataset) */
function ekusi(): WsData {
  return {
    contacts: clone(F.CONTACTS), agents: clone(F.AGENTS), events: clone(F.EVENTS), donations: clone(F.DONATIONS),
    unmatched: clone(F.UNMATCHED), issues: [], incidents: clone(F.INCIDENTS), fieldLogs: clone(F.FIELD_LOGS),
    members: clone(F.MEMBERS), broadcasts: clone(F.RECENT_BROADCASTS), walletCents: F.WALLET.balanceCents,
    segments: [{ id: "seg_youth_central", name: "Youth · Turkana Central", wards: ["Lodwar Township", "Kanamkemer", "Kalokol"], tags: ["youth"] }],
    invites: [], senderIds: clone(F.SENDER_IDS), escalationRoutes: clone(F.ESCALATION_ROUTES),
    erasureRequests: [{ id: "er1", requester: "Mary Ekomwa", phone: "+254711482097", receivedAt: ago(5 * 60), status: "PENDING" }],
    settings: { optInKeyword: "EKUSI", optOutLine: optOut(F.WALLET.shortcode), fundraisingGoalKes: 6_000_000, anonymiseLogs: true, crmTemplate: CRM_TEMPLATE, wardTargets: {} },
    profile: {
      empty: false,
      supporters: clone(F.SUPPORTER_STATS),
      wardOptedIn: clone(F.WARD_OPTED_IN), allOptedIn: F.ALL_OPTED_IN_DEFAULT,
      sms: { deliveryPct: "94.1%", deltaPts: "▲ 1.2 pts" },
      agents: { total: 45, newThisWeek: 6, activeWeek: 38, wardsCovered: 22, avgLogs: 9.4 },
      coverageGaps: clone(F.COVERAGE_GAPS),
      donor: {
        raisedKes: F.DONOR_SUMMARY.raisedKes, donations: F.DONOR_SUMMARY.donations, avgGiftKes: F.DONOR_SUMMARY.avgGiftKes, medianKes: F.DONOR_SUMMARY.medianKes,
        weekKes: 214_000, matchRate: F.DONOR_SUMMARY.matchRate, autoMatched: 212,
        weeklyK: [180, 240, 210, 320, 290, 360, 410, 214], sourceBase: { "M-Pesa": 1_720_000, Cash: 410_000, EFT: 198_000, Cheque: 92_000 },
      },
      c2b: clone(F.C2B),
      dailyNew: [18, 20, 17, 22, 19, 21, 20, 18, 23, 19, 20, 22, 21, 20, 22, 25, 24, 28, 30, 33, 35, 38, 40, 44, 42, 48, 51, 55],
      field: { logsTodayBase: 208, logsLastHour: 32, activeAgents: 45, wardsActive: 22, avgLogTime: "1:48" },
      wards: clone(F.WARDS),
    },
  };
}

/* ------------------------------------------------------------------ Office (casework only) */
function office(): WsData {
  const base = ekusi();
  return {
    ...emptyData(F.WARDS, "EKUSI"),
    issues: clone(F.ISSUES),
    members: clone(F.MEMBERS.slice(0, 3)),
    walletCents: 412_000,
    senderIds: [{ value: "SENEKUSI", status: "APPROVED" }],
    settings: { ...base.settings, optInKeyword: "OFISI", fundraisingGoalKes: 0 },
    profile: { ...emptyProfile(clone(F.WARDS)), empty: false, supporters: { total: 640, weekDelta: 12, optedIn: 512, pending: 118, revoked: 10 } },
  };
}

/* ------------------------------------------------------------------ Archived 2022 campaign */
function caucus(): WsData {
  const base = ekusi();
  const old = (d: number) => new Date(Date.parse("2022-08-09T09:00:00+03:00") - d * 86_400_000).toISOString();
  return {
    ...base,
    events: [], incidents: [], unmatched: [], erasureRequests: [], segments: [],
    fieldLogs: base.fieldLogs.map((l, i) => ({ ...l, id: "tc_" + l.id, at: old(2 + i), incidentId: undefined })),
    broadcasts: [
      { id: "tc_eve", title: "Election eve: polling station reminder", at: old(1), sent: 7_940, rate: "97.4%", channel: "SMS", costCents: 317_600, status: "SENT" },
      { id: "tc_rally", title: "Lodwar final rally", at: old(5), sent: 6_210, rate: "96.8%", channel: "SMS", costCents: 248_400, status: "SENT" },
    ],
    walletCents: 0,
    senderIds: [{ value: "CAUCUS22", status: "APPROVED" }],
    settings: { ...base.settings, optInKeyword: "CAUCUS", fundraisingGoalKes: 4_000_000 },
    profile: {
      ...base.profile,
      supporters: { total: 8_910, weekDelta: 0, optedIn: 7_940, pending: 0, revoked: 970 },
      allOptedIn: 7_940,
      sms: { deliveryPct: "97.1%", deltaPts: "final cycle" },
      agents: { total: 31, newThisWeek: 0, activeWeek: 0, wardsCovered: 19, avgLogs: 0 },
      donor: { ...base.profile.donor, raisedKes: 3_180_000, donations: 1_642, weekKes: 0, weeklyK: [0, 0, 0, 0, 0, 0, 0, 0] },
      c2b: [],
      dailyNew: Array(28).fill(0),
      field: { logsTodayBase: 0, logsLastHour: 0, activeAgents: 0, wardsActive: 19, avgLogTime: "1:52" },
    },
  };
}

/* ------------------------------------------------------------------ Nasike, MCA, Kalokol ward (other account) */
function nasike(): WsData {
  const wards = F.WARDS.map((w) => (w.name === "Kalokol" ? { ...w, coverage: 64, sms: 96, volunteers: 9, contacts: 2_180 } : { ...w, coverage: 0, sms: 0, volunteers: 0, contacts: 0 }));
  const c = (id: string, first: string, last: string, phone: string, consent: F.Consent, tagline: string, tags: string[], date: string, source: string): F.Contact => ({
    id, first, last, phone, ward: "Kalokol", consent, channel: source === "USSD" ? "SMS" : "IN_PERSON", date, source, tags, tagline,
    activity: [{ dot: consent === "OPTED_IN" ? "#0E5A3B" : consent === "PENDING" ? "#C98A2E" : "#A23A2E", text: consent === "OPTED_IN" ? "Opted in at Kalokol baraza" : consent === "PENDING" ? "Consent request sent · awaiting reply" : "Replied STOP · permanently blocked", when: date.slice(5).replace("-", "/") }],
  });
  return {
    contacts: [
      c("nk_lomuria", "Lomuria", "Ekal", "+254721334506", "OPTED_IN", "fisher · elder", ["elder"], "2026-04-11", "MANUAL"),
      c("nk_akai", "Akai", "Lokiru", "+254745210877", "OPTED_IN", "youth leader", ["youth", "activist"], "2026-05-02", "USSD"),
      c("nk_esekon", "Esekon", "Nakai", "+254713665021", "OPTED_IN", "women_leader", ["women_leader"], "2026-05-19", "MANUAL"),
      c("nk_nachuro", "Nachuro", "Ebei", "+254799104433", "PENDING", "market trader", ["new"], "2026-06-24", "FORM"),
      c("nk_lopeyok", "Lopeyok", "Ewesit", "+254702448190", "OPTED_IN", "canvasser", ["canvasser"], "2026-03-30", "MANUAL"),
      c("nk_atabo", "Atabo", "Lomeri", "+254716902334", "REVOKED", "former supporter", ["inactive"], "2026-06-02", "IMPORT"),
    ],
    agents: [
      { id: "nk_ag_lopeyok", initials: "LE", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Lopeyok Ewesit", phone: "+254702448190", ward: "Kalokol", role: "Canvasser", status: "Active", dot: "#5BBF8A", logs: 12, reached: 286, events: 2, lastSeen: "14m ago" },
      { id: "nk_ag_akai", initials: "AL", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Akai Lokiru", phone: "+254745210877", ward: "Kalokol", role: "Organiser", status: "Active", dot: "#5BBF8A", logs: 8, reached: 140, events: 3, lastSeen: "1h ago" },
      { id: "nk_ag_ekiru", initials: "EN", avBg: "#F6EFD9", avFg: "#946611", name: "Ekiru Nangiro", phone: "+254733870142", ward: "Kalokol", role: "Driver", status: "Idle", dot: "#C98A2E", logs: 3, reached: 0, events: 2, lastSeen: "5h ago" },
    ],
    events: [
      { id: "nk_ev1", date: "2026-07-04", type: "Baraza", title: "Kalokol Beach Baraza", ward: "Kalokol", time: "4:00pm", expected: 350, rsvp: 212, organiser: "Akai Lokiru", orgPhone: "+254745210877", logistics: [{ label: "Chief's permission letter", owner: "Ops", done: true }, { label: "Shade tents (2)", owner: "Akai L.", done: false }, { label: "PA system", owner: "Logistics", done: false }] },
      { id: "nk_ev2", date: "2026-07-18", type: "Door-to-door", title: "Namukuse Village Canvass", ward: "Kalokol", time: "8:30am", expected: 120, rsvp: 40, organiser: "Lopeyok Ewesit", orgPhone: "+254702448190", logistics: [{ label: "Canvass sheets printed", owner: "Ops", done: false }] },
    ],
    donations: [
      { id: "nk_dn1", donor: "Lomuria Ekal", amountCents: 150_000, source: "M-Pesa", ref: "SJ21NK4410", date: "Jun 27", createdBy: "usr_akiru" },
      { id: "nk_dn2", donor: "Kalokol Fishermen Co-op", amountCents: 2_000_000, source: "Cheque", ref: null, date: "Jun 22", createdBy: "usr_akiru" },
      { id: "nk_dn3", donor: "Anonymous", amountCents: 30_000, source: "Cash", ref: null, date: "Jun 20", createdBy: "usr_akiru" },
    ],
    unmatched: [{ id: "nk_pay1", ref: "SJ25NK0098", amountCents: 50_000, payer: "2547•••••871", date: "Jun 27" }],
    issues: [], incidents: [],
    fieldLogs: [
      { id: "nk_fl1", initials: "LE", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Lopeyok Ewesit", type: "Canvassing", detail: "Kalokol · 22 reached · Positive", at: ago(14), channel: "USSD" },
      { id: "nk_fl2", initials: "AL", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Akai Lokiru", type: "Other", detail: "Kalokol · beach baraza venue confirmed", at: ago(62), channel: "WHATSAPP" },
      { id: "nk_fl3", initials: "LE", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Lopeyok Ewesit", type: "Canvassing", detail: "Kalokol · 31 reached · Neutral", at: ago(26 * 60), channel: "USSD" },
    ],
    members: [
      { id: "usr_nasike", initials: "NA", avBg: "#FBEDE9", avFg: "#A23A2E", name: "Nasike Ekiru", email: "nasike@nasike.co.ke", role: "OWNER", lastActive: "1h ago" },
      { id: "usr_akiru", initials: "AL", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Akiru Lokol", email: "akiru@ekusi2027.co.ke", role: "MANAGER", lastActive: "now" },
    ],
    broadcasts: [{ id: "nk_brd1", title: "Kalokol beach baraza notice", at: ago(3 * 24 * 60), sent: 1_812, rate: "96.2%", channel: "SMS", costCents: 72_500, status: "SENT", wards: ["Kalokol"] }],
    walletCents: 250_000,
    segments: [], invites: [], senderIds: [{ value: "NASIKE", status: "APPROVED" }], escalationRoutes: clone(F.ESCALATION_ROUTES),
    erasureRequests: [],
    settings: { optInKeyword: "NASIKE", optOutLine: optOut("20384"), fundraisingGoalKes: 500_000, anonymiseLogs: true, crmTemplate: CRM_TEMPLATE, wardTargets: {} },
    profile: {
      empty: false,
      supporters: { total: 2_180, weekDelta: 46, optedIn: 1_904, pending: 231, revoked: 45 },
      wardOptedIn: { Kalokol: 1_904 }, allOptedIn: 1_904,
      sms: { deliveryPct: "96.2%", deltaPts: "▲ 0.4 pts" },
      agents: { total: 9, newThisWeek: 1, activeWeek: 7, wardsCovered: 1, avgLogs: 7.1 },
      coverageGaps: [],
      donor: { raisedKes: 184_000, donations: 212, avgGiftKes: 868, medianKes: 300, weekKes: 12_400, matchRate: "97.2%", autoMatched: 35, weeklyK: [14, 18, 16, 22, 25, 21, 30, 12], sourceBase: { "M-Pesa": 121_000, Cash: 28_000, EFT: 0, Cheque: 35_000 } },
      c2b: [{ ref: "SJ21NK4410", amountCents: 150_000 }, { ref: "SJ25NK0098", amountCents: 50_000 }, { ref: "SJ26NK7731", amountCents: 100_000 }],
      dailyNew: [2, 1, 3, 2, 2, 4, 3, 2, 3, 3, 4, 2, 5, 4, 3, 5, 6, 4, 7, 6, 5, 8, 7, 6, 9, 7, 8, 9],
      field: { logsTodayBase: 15, logsLastHour: 2, activeAgents: 7, wardsActive: 1, avgLogTime: "1:31" },
      wards,
    },
  };
}

/* ------------------------------------------------------------------ New workspace */
function emptyData(wards: F.Ward[], keyword: string): WsData {
  return {
    contacts: [], agents: [], events: [], donations: [], unmatched: [], issues: [], incidents: [], fieldLogs: [],
    members: [{ id: F.CURRENT_USER.id, initials: F.CURRENT_USER.initials, avBg: "#FBEDE9", avFg: "#A23A2E", name: F.CURRENT_USER.name, email: F.CURRENT_USER.email, role: "OWNER", lastActive: "now" }],
    broadcasts: [], walletCents: 0, segments: [], invites: [], senderIds: [], escalationRoutes: clone(F.ESCALATION_ROUTES), erasureRequests: [],
    settings: { optInKeyword: keyword, optOutLine: optOut(F.WALLET.shortcode), fundraisingGoalKes: 0, anonymiseLogs: true, crmTemplate: CRM_TEMPLATE, wardTargets: {} },
    profile: emptyProfile(wards),
  };
}

const keywordFor = (ws: F.Workspace) => ws.candidateName.split(/\s+/)[0]!.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 10) || "JOIN";

/**
 * Seed data for a workspace. `resumedFrom` (the archived workspace's data) carries its supporters over as
 * PENDING (consent is re-confirmed for a new campaign; REVOKED stay suppressed and are not carried).
 */
export function seedWorkspace(ws: F.Workspace, resumedFrom?: WsData): WsData {
  switch (ws.slug) {
    case "ekusi-senate-2027": return ekusi();
    case "office-ekusi-lore": return office();
    case "turkana-caucus": return caucus();
    case "nasike-kalokol-mca": return nasike();
  }
  const data = emptyData(zeroWards(), keywordFor(ws));
  if (ws.kind === "OFFICE") return { ...data, profile: { ...data.profile, empty: false } };
  if (resumedFrom) {
    const carried = resumedFrom.contacts.filter((c) => c.consent !== "REVOKED" && !c.deletedAt).map((c) => ({
      ...c, consent: "PENDING" as const, date: F.MOCK_NOW.toISOString().slice(0, 10), source: "RESUME",
      activity: [{ dot: "#C98A2E", text: "Carried over from archived campaign · consent re-confirmation sent", when: "today" }, ...c.activity],
    }));
    data.contacts = carried;
    data.profile = { ...data.profile, supporters: { ...data.profile.supporters, total: carried.length, pending: carried.length } };
  }
  return data;
}
