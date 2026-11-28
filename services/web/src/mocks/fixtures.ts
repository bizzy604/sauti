/**
 * Turkana fixture dataset (03 §6.2). Values copied from the design prototypes, reconciled per the
 * reconciliation table: canonical ward name "Kalokol", MOCK_NOW = 2026-06-28 09:30 EAT, KES ceil, etc.
 */
import type { Role } from "@sauti/rbac";

export const MOCK_NOW = new Date("2026-06-28T09:30:00+03:00");
const ago = (mins: number) => new Date(MOCK_NOW.getTime() - mins * 60_000).toISOString();
const days = (d: number) => ago(d * 24 * 60);

export type Consent = "OPTED_IN" | "PENDING" | "OPTED_OUT" | "REVOKED";
export type WorkspaceKind = "CAMPAIGN" | "OFFICE";

export interface Workspace {
  id: string; slug: string; name: string; accountId: string; kind: WorkspaceKind;
  status: "ACTIVE" | "ARCHIVED"; position?: "GOVERNOR" | "SENATOR" | "WOMAN_REP" | "MP" | "MCA";
  scopeLevel: "COUNTY" | "CONSTITUENCY" | "WARD"; area: string; electionDate: string;
  officeTitle: string; candidateName: string; role: Role; mark: string; markBg: string; markFg: string;
  contacts: number; team: number; ussdCode: string;
  /** slug of the archived workspace this campaign resumed from (wizard step 3) */
  resumedFrom?: string;
}

/** An account is the principal (candidate or organisation) Sauti staff provision (01 §3, F-20). */
export interface Account {
  id: string; name: string;
  /** the signed-in user's account role, null when they only hold workspace roles in it */
  accountRole: "ACCOUNT_OWNER" | "ACCOUNT_ADMIN" | null;
  plan: "WARD" | "CONSTITUENCY" | "COUNTY" | "OFFICE";
  kind: "CANDIDATE" | "ORGANISATION";
}
export const ACCOUNTS: Account[] = [
  { id: "acc_ekusi", name: "Ekusi Lore", accountRole: "ACCOUNT_OWNER", plan: "COUNTY", kind: "CANDIDATE" },
  { id: "acc_nasike", name: "Nasike", accountRole: null, plan: "WARD", kind: "CANDIDATE" },
];
/** Account-level SMS wallets, KES cents (06: one prepaid wallet per account, shared by its workspaces). */
export const ACCOUNT_WALLETS: Record<string, number> = { acc_ekusi: 1_928_400, acc_nasike: 250_000 };

export const WORKSPACES: Workspace[] = [
  { id: "ws_ekusi27", slug: "ekusi-senate-2027", name: "Ekusi Lore — Senate 2027", accountId: "acc_ekusi", kind: "CAMPAIGN", status: "ACTIVE", position: "SENATOR", scopeLevel: "COUNTY", area: "Turkana County", electionDate: "2027-08-10", officeTitle: "Senator", candidateName: "Ekusi Lore", role: "OWNER", mark: "EL", markBg: "#0A3F2A", markFg: "#F2EBDC", contacts: 12400, team: 5, ussdCode: "*384*27#" },
  { id: "ws_office", slug: "office-ekusi-lore", name: "Office of Senator Ekusi Lore", accountId: "acc_ekusi", kind: "OFFICE", status: "ACTIVE", scopeLevel: "COUNTY", area: "Turkana County", electionDate: "2027-08-10", officeTitle: "Senator", candidateName: "Ekusi Lore", role: "OWNER", mark: "OF", markBg: "#2A6F9E", markFg: "#FFFFFF", contacts: 640, team: 3, ussdCode: "*384*27#" },
  { id: "ws_caucus", slug: "turkana-caucus", name: "Turkana Caucus", accountId: "acc_ekusi", kind: "CAMPAIGN", status: "ARCHIVED", position: "SENATOR", scopeLevel: "COUNTY", area: "Turkana County", electionDate: "2022-08-09", officeTitle: "Senator", candidateName: "Ekusi Lore", role: "OWNER", mark: "TC", markBg: "#C98A2E", markFg: "#1C1B18", contacts: 8910, team: 3, ussdCode: "*384*27#" },
  { id: "ws_nasike", slug: "nasike-kalokol-mca", name: "Nasike — Kalokol MCA", accountId: "acc_nasike", kind: "CAMPAIGN", status: "ACTIVE", position: "MCA", scopeLevel: "WARD", area: "Kalokol Ward", electionDate: "2027-08-10", officeTitle: "MCA", candidateName: "Nasike", role: "MANAGER", mark: "NA", markBg: "#A23A2E", markFg: "#F2EBDC", contacts: 2180, team: 2, ussdCode: "*384*31#" },
];

export const CURRENT_USER = { id: "usr_akiru", name: "Akiru Lokol", initials: "AL", email: "akiru@ekusi2027.co.ke" };

/* ---------------- Geography (Geo prototype, 6 constituencies × 5 wards) ---------------- */
export const CONSTITUENCIES = ["Turkana North", "Turkana West", "Turkana Central", "Loima", "Turkana South", "Turkana East"];
export interface Ward { id: string; name: string; ci: number; constituency: string; coverage: number; sms: number; volunteers: number; contacts: number; stations: number; registered: number; }
const WARD_RAW: [string, number, number, number, number, number, number][] = [
  ["Kaeris",0,38,86,2,210,7],["Lapur",0,22,71,1,140,6],["Kibish",0,31,74,1,98,5],["Kaaleng",0,45,80,2,176,8],["Nakalale",0,52,83,2,240,7],
  ["Kakuma",1,74,95,5,1240,12],["Kalobeyei",1,61,90,3,820,9],["Letea",1,49,84,2,360,7],["Lokichoggio",1,57,88,3,540,8],["Songot",1,40,79,1,210,6],
  ["Lodwar Township",2,88,97,6,2310,14],["Kanamkemer",2,79,94,5,1620,11],["Kalokol",2,72,93,4,980,10],["Kerio Delta",2,18,71,1,288,6],["Kang'atotha",2,24,68,1,244,7],
  ["Turkwel",3,66,91,3,560,8],["Loima",3,54,85,2,420,7],["Kotaruk",3,47,82,2,300,6],["Lorengippi",3,35,76,1,180,5],["Lobei",3,42,80,2,260,6],
  ["Lokichar",4,41,83,2,410,7],["Katilu",4,63,90,3,640,9],["Kaputir",4,55,86,2,470,7],["Lobokat",4,48,84,2,330,6],["Kalapata",4,37,78,1,220,5],
  ["Lomelo",5,33,75,1,160,5],["Lokori",5,51,85,2,380,7],["Kochodin",5,44,81,2,290,6],["Napeitom",5,29,73,1,150,5],["Kapedo",5,46,82,2,310,6],
];
export const WARDS: Ward[] = WARD_RAW.map(([name, ci, coverage, sms, volunteers, contacts, stations]) => ({
  id: "wd_" + name.toLowerCase().replace(/[^a-z]+/g, "-"), name, ci, constituency: CONSTITUENCIES[ci]!, coverage, sms, volunteers, contacts, stations,
  registered: Math.round(contacts / Math.max(coverage, 8) * 100 * 1.6),
}));
export const wardByName = (n: string) => WARDS.find((w) => w.name === n);

/* ---------------- Supporters (Supporters prototype) ---------------- */
export interface Activity { dot: string; text: string; when: string }
export interface Contact {
  id: string; first: string; last: string; phone: string; ward: string; consent: Consent;
  channel: string; date: string; source: string; tags: string[]; tagline: string; activity: Activity[]; deletedAt?: string;
  whatsappOptIn?: boolean; telcoBlocked?: boolean;
}
export const CONTACTS: Contact[] = [
  { id: "ctc_akiru", first: "Akiru", last: "Lokol", tagline: "activist · youth", phone: "+254712004118", ward: "Kalokol", consent: "OPTED_IN", channel: "IN_PERSON", date: "2026-03-12", source: "MANUAL", tags: ["activist", "youth", "women_leader"], whatsappOptIn: true,
    activity: [{ dot: "#0E5A3B", text: 'Received "Lodwar Stadium rally invite"', when: "2 days ago" }, { dot: "#0E5A3B", text: "Replied YES to attendance poll", when: "2 days ago" }, { dot: "#C98A2E", text: "Added to segment: activist", when: "Mar 12" }] },
  { id: "ctc_ekitela", first: "Ekitela", last: "Emaniman", tagline: "canvasser", phone: "+254720551902", ward: "Kalokol", consent: "OPTED_IN", channel: "SMS", date: "2026-02-28", source: "USSD", tags: ["canvasser", "elder"],
    activity: [{ dot: "#0E5A3B", text: "Logged canvassing · 47 reached", when: "2 min ago" }, { dot: "#0E5A3B", text: "Received voter registration reminder", when: "6 days ago" }] },
  { id: "ctc_nakwawi", first: "Nakwawi", last: "Lochoro", tagline: "rally organiser", phone: "+254733118740", ward: "Lodwar Township", consent: "PENDING", channel: "FORM", date: "2026-06-20", source: "FORM", tags: ["organiser"],
    activity: [{ dot: "#C98A2E", text: "Consent request sent · awaiting reply", when: "8 days ago" }, { dot: "#857C6B", text: "Added via sign-up form", when: "Jun 20" }] },
  { id: "ctc_joseph", first: "Joseph", last: "Ngikatap", tagline: "rally organiser", phone: "+254701920334", ward: "Turkwel", consent: "OPTED_IN", channel: "WHATSAPP", date: "2026-01-15", source: "IMPORT", tags: ["organiser", "driver"], whatsappOptIn: true,
    activity: [{ dot: "#0E5A3B", text: "Logged rally headcount · 1,240", when: "23 min ago" }, { dot: "#0E5A3B", text: "Organised Turkwel baraza", when: "Jun 18" }] },
  { id: "ctc_asha", first: "Asha", last: "Akolong", tagline: "canvasser · women_leader", phone: "+254740663215", ward: "Kerio Delta", consent: "OPTED_IN", channel: "IN_PERSON", date: "2026-04-02", source: "MANUAL", tags: ["canvasser", "women_leader"],
    activity: [{ dot: "#C98A2E", text: "Logged canvassing · 31 reached · Neutral", when: "41 min ago" }] },
  { id: "ctc_mary", first: "Mary", last: "Ekomwa", tagline: "former supporter", phone: "+254711482097", ward: "Lodwar Township", consent: "REVOKED", channel: "SMS", date: "2026-05-30", source: "IMPORT", tags: ["inactive"],
    activity: [{ dot: "#A23A2E", text: "Withdrew consent · permanently blocked", when: "May 30" }, { dot: "#857C6B", text: "Replied STOP to broadcast", when: "May 30" }] },
  { id: "ctc_peter", first: "Peter", last: "Lokwawi", tagline: "youth", phone: "+254729305661", ward: "Lokichar", consent: "OPTED_IN", channel: "WHATSAPP", date: "2026-03-22", source: "FORM", tags: ["youth"], whatsappOptIn: true,
    activity: [{ dot: "#0E5A3B", text: "Joined youth WhatsApp broadcast list", when: "Mar 22" }] },
  { id: "ctc_grace", first: "Grace", last: "Ewoi", tagline: "pending review", phone: "+254706771200", ward: "Kang'atotha", consent: "PENDING", channel: "FORM", date: "2026-06-25", source: "FORM", tags: ["new"],
    activity: [{ dot: "#C98A2E", text: "Consent request queued", when: "3 days ago" }] },
];
export const SUPPORTER_STATS = { total: 12400, weekDelta: 318, optedIn: 11210, pending: 960, revoked: 230 };
export const TAGS = ["activist", "youth", "women_leader", "elder", "canvasser", "organiser", "driver"];

/* Opted-in counts per ward for the composer (Messages prototype catalog). */
export const WARD_OPTED_IN: Record<string, number> = {
  "Kalokol": 412, "Lodwar Township": 980, "Turkwel": 356, "Kerio Delta": 288, "Kang'atotha": 244, "Lokichar": 410,
};
export const ALL_OPTED_IN_DEFAULT = 2690;

/* ---------------- Field ops ---------------- */
export interface FieldLog { id: string; initials: string; avBg: string; avFg: string; name: string; type: "Canvassing" | "Rally" | "Incident" | "Other"; detail: string; at: string; channel: "USSD" | "WHATSAPP"; incidentId?: string }
export const FIELD_LOGS: FieldLog[] = [
  { id: "fl1", initials: "EM", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Ekitela Emaniman", type: "Canvassing", detail: "Kalokol · 47 reached · Positive", at: ago(2), channel: "USSD" },
  { id: "fl2", initials: "NL", avBg: "#FBEDE9", avFg: "#A23A2E", name: "Nakwawi Lochoro", type: "Incident", detail: "Lodwar Township · water shortage at rally site", at: ago(9), channel: "WHATSAPP", incidentId: "inc1" },
  { id: "fl3", initials: "JN", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Joseph Ngikatap", type: "Rally", detail: "Turkwel · 1,240 attended · Positive", at: ago(23), channel: "WHATSAPP" },
  { id: "fl4", initials: "AA", avBg: "#F6EFD9", avFg: "#946611", name: "Asha Akolong", type: "Canvassing", detail: "Kerio Delta · 31 reached · Neutral", at: ago(41), channel: "USSD" },
  { id: "fl5", initials: "PL", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Peter Lokwawi", type: "Canvassing", detail: "Lokichar · 52 reached · Positive", at: ago(58), channel: "USSD" },
  { id: "fl6", initials: "GE", avBg: "#F6EFD9", avFg: "#946611", name: "Grace Ewoi", type: "Other", detail: "Kang'atotha · requested more posters", at: ago(60), channel: "WHATSAPP" },
];
export const INCIDENTS = [
  { id: "inc1", kind: "SUPPLIES", severity: "HIGH", title: "Water shortage at rally site", agent: "Nakwawi Lochoro", ward: "Lodwar Township", detail: "Lodwar Township · water shortage at rally site", channel: "WHATSAPP", at: ago(9), status: "OPEN" as "OPEN" | "ESCALATED" | "ACKNOWLEDGED" | "CLOSED", routes: [] as string[] },
];
export const ESCALATION_ROUTES = [
  { id: "security", icon: "🛡", name: "County Security Desk", desc: "Police liaison · 24/7", bg: "#FBEDE9", fg: "#A23A2E" },
  { id: "ops", icon: "📋", name: "Campaign Ops Lead", desc: "Akiru Lokol · Manager", bg: "#E7F0EA", fg: "#0E5A3B" },
  { id: "legal", icon: "⚖", name: "Legal / IEBC Agent", desc: "For electoral violations", bg: "#EDE8F3", fg: "#6B4FA0" },
];

/* ---------------- Agents (Volunteers prototype) ---------------- */
export type AgentRole = "Canvasser" | "Organiser" | "Field coordinator" | "Driver";
export interface Agent { id: string; initials: string; avBg: string; avFg: string; name: string; phone: string; ward: string; role: AgentRole; status: "Active" | "Idle" | "Quiet" | "New"; dot: string; logs: number; reached: number; events: number; lastSeen: string }
export const AGENTS: Agent[] = [
  { id: "ag_joseph", initials: "JN", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Joseph Ngikatap", phone: "+254701920334", ward: "Turkwel", role: "Organiser", status: "Active", dot: "#5BBF8A", logs: 18, reached: 412, events: 4, lastSeen: "23m ago" },
  { id: "ag_ekitela", initials: "EM", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Ekitela Emaniman", phone: "+254720551902", ward: "Kalokol", role: "Canvasser", status: "Active", dot: "#5BBF8A", logs: 14, reached: 389, events: 2, lastSeen: "2m ago" },
  { id: "ag_asha", initials: "AA", avBg: "#F6EFD9", avFg: "#946611", name: "Asha Akolong", phone: "+254740663215", ward: "Kerio Delta", role: "Canvasser", status: "Idle", dot: "#C98A2E", logs: 7, reached: 168, events: 1, lastSeen: "41m ago" },
  { id: "ag_nakwawi", initials: "NL", avBg: "#FBEDE9", avFg: "#A23A2E", name: "Nakwawi Lochoro", phone: "+254733118740", ward: "Lodwar Township", role: "Field coordinator", status: "Active", dot: "#5BBF8A", logs: 11, reached: 240, events: 3, lastSeen: "9m ago" },
  { id: "ag_peter", initials: "PL", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Peter Lokwawi", phone: "+254729305661", ward: "Lokichar", role: "Canvasser", status: "Active", dot: "#5BBF8A", logs: 9, reached: 152, events: 1, lastSeen: "58m ago" },
  { id: "ag_grace", initials: "GE", avBg: "#F6EFD9", avFg: "#946611", name: "Grace Ewoi", phone: "+254706771200", ward: "Kang'atotha", role: "Canvasser", status: "Quiet", dot: "#B5AC99", logs: 2, reached: 48, events: 0, lastSeen: "1h ago" },
  { id: "ag_mary", initials: "MK", avBg: "#FBEDE9", avFg: "#A23A2E", name: "Mary Ekomwa", phone: "+254711482097", ward: "Lodwar Township", role: "Driver", status: "Active", dot: "#5BBF8A", logs: 6, reached: 0, events: 5, lastSeen: "3h ago" },
  { id: "ag_rebecca", initials: "RC", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Rebecca Churo", phone: "+254714905330", ward: "Kanamkemer", role: "Canvasser", status: "Active", dot: "#5BBF8A", logs: 8, reached: 174, events: 2, lastSeen: "2h ago" },
];
export const COVERAGE_GAPS: [string, number, number][] = [["Kerio Delta", 1, 3], ["Kang'atotha", 1, 3], ["Lapur", 0, 2], ["Kibish", 1, 2]];

/* ---------------- Events (July 2026; next rally Thu Jul 02) ---------------- */
export type EventType = "Rally" | "Baraza" | "Door-to-door" | "Fundraiser" | "Press conference";
export const EVENT_COLORS: Record<EventType, string> = { Rally: "#A23A2E", Baraza: "#0E5A3B", "Door-to-door": "#C98A2E", Fundraiser: "#6B4FA0", "Press conference": "#2A6F9E" };
export interface CampaignEvent { id: string; date: string; type: EventType; title: string; ward: string; time: string; expected: number; rsvp: number; organiser: string; orgPhone: string; logistics: { label: string; owner: string; done: boolean }[]; attendance?: number }
const logi = () => [
  { label: "Venue booked & permit secured", owner: "Ops", done: true },
  { label: "PA system + stage", owner: "Logistics", done: false },
  { label: "Transport for 3 wards", owner: "Joseph N.", done: false },
  { label: "Security & first aid", owner: "County", done: false },
];
export const EVENTS: CampaignEvent[] = [
  { id: "ev1", date: "2026-07-02", type: "Rally", title: "Lodwar Stadium Rally", ward: "Lodwar Township", time: "10:00am", expected: 2000, rsvp: 1240, organiser: "Joseph Ngikatap", orgPhone: "+254701920334", logistics: logi() },
  { id: "ev2", date: "2026-07-06", type: "Baraza", title: "Kalokol Community Baraza", ward: "Kalokol", time: "2:00pm", expected: 600, rsvp: 410, organiser: "Ekitela Emaniman", orgPhone: "+254720551902", logistics: logi() },
  { id: "ev3", date: "2026-07-09", type: "Door-to-door", title: "Kerio Delta Canvass Drive", ward: "Kerio Delta", time: "8:00am", expected: 300, rsvp: 88, organiser: "Asha Akolong", orgPhone: "+254740663215", logistics: logi() },
  { id: "ev4", date: "2026-07-14", type: "Rally", title: "Turkwel Grounds Rally", ward: "Turkwel", time: "11:00am", expected: 1500, rsvp: 520, organiser: "Joseph Ngikatap", orgPhone: "+254701920334", logistics: logi() },
  { id: "ev5", date: "2026-07-18", type: "Fundraiser", title: "Business Forum Dinner", ward: "Lodwar Township", time: "7:00pm", expected: 120, rsvp: 96, organiser: "Akiru Lokol", orgPhone: "+254712004118", logistics: logi() },
  { id: "ev6", date: "2026-07-23", type: "Baraza", title: "Kang'atotha Elders Meeting", ward: "Kang'atotha", time: "3:00pm", expected: 200, rsvp: 54, organiser: "Grace Ewoi", orgPhone: "+254706771200", logistics: logi() },
  { id: "ev7", date: "2026-07-27", type: "Rally", title: "Lokichar Market Rally", ward: "Lokichar", time: "10:30am", expected: 900, rsvp: 210, organiser: "Peter Lokwawi", orgPhone: "+254729305661", logistics: logi() },
];

/* ---------------- Broadcasts ---------------- */
export const RECENT_BROADCASTS = [
  { id: "brd_rally", title: "Lodwar Stadium rally invite", at: days(2), sent: 847, rate: "99.3%", channel: "SMS", costCents: 33900 },
  { id: "brd_reg", title: "Voter registration reminder", at: days(6), sent: 4210, rate: "96.1%", channel: "SMS + WA", costCents: 168400 },
  { id: "brd_kalokol", title: "Kalokol baraza notice", at: days(9), sent: 612, rate: "98.0%", channel: "WhatsApp", costCents: 36800 },
];
export const SENDER_IDS = [{ value: "EKUSI2027", status: "APPROVED" }, { value: "SAUTI", status: "APPROVED" }, { value: "LORE4TK", status: "PENDING" }];
export const WALLET = { balanceCents: 1928400, smsRateCents: 40, waRateCents: 60, shortcode: "20384" };

/* ---------------- Donors ---------------- */
export type Source = "M-Pesa" | "Cash" | "EFT" | "Cheque";
export interface Donation { id: string; donor: string; amountCents: number; source: Source; ref: string | null; date: string; createdBy: string }
export const DONATIONS: Donation[] = [
  { id: "dn1", donor: "Lokol Holdings Ltd", amountCents: 25_000_000, source: "EFT", ref: null, date: "Jun 26", createdBy: "usr_david" },
  { id: "dn2", donor: "Akiru Lokol", amountCents: 500_000, source: "M-Pesa", ref: "SI47KL2901", date: "Jun 27", createdBy: "usr_akiru" },
  { id: "dn3", donor: "Joseph Ngikatap", amountCents: 200_000, source: "M-Pesa", ref: "SI39TR8842", date: "Jun 27", createdBy: "usr_david" },
  { id: "dn4", donor: "Turkana Traders SACCO", amountCents: 12_000_000, source: "Cheque", ref: null, date: "Jun 25", createdBy: "usr_david" },
  { id: "dn5", donor: "Asha Akolong", amountCents: 100_000, source: "M-Pesa", ref: "SI51KD6620", date: "Jun 26", createdBy: "usr_joyce" },
  { id: "dn6", donor: "Anonymous", amountCents: 50_000, source: "Cash", ref: null, date: "Jun 26", createdBy: "usr_joyce" },
  { id: "dn7", donor: "Grace Ewoi", amountCents: 150_000, source: "M-Pesa", ref: "SI44KG3310", date: "Jun 24", createdBy: "usr_david" },
];
export const UNMATCHED = [
  { id: "pay1", ref: "SI52KP9011", amountCents: 300_000, payer: "2547•••••220", date: "Jun 27" },
  { id: "pay2", ref: "SI52KQ7745", amountCents: 150_000, payer: "2547•••••008", date: "Jun 27" },
  { id: "pay3", ref: "SI51MR2230", amountCents: 1_000_000, payer: "2547•••••410", date: "Jun 26" },
];
export const DONOR_SUMMARY = { raisedKes: 2_420_000, goalKes: 6_000_000, donations: 1284, avgGiftKes: 1880, medianKes: 500, topSource: "M-Pesa", topSourcePct: 71, matchRate: "98.6%" };
/* Ingested C2B confirmations the verify call checks against (code + amount). */
export const C2B = [{ ref: "SI47KL2901", amountCents: 500_000 }, { ref: "SI52KP9011", amountCents: 300_000 }, { ref: "SI52KQ7745", amountCents: 150_000 }, { ref: "SI51MR2230", amountCents: 1_000_000 }, { ref: "SI60AB1234", amountCents: 250_000 }];

/* ---------------- Constituent CRM (office workspace) ---------------- */
export type IssueCat = "ROAD" | "WATER" | "SCHOOL" | "HEALTH" | "SECURITY" | "BURSARY" | "OTHER";
export type IssueStatus = "NEW" | "TRIAGED" | "IN_PROGRESS" | "RESOLVED";
export interface Issue { id: string; cat: IssueCat; title: string; ward: string; status: IssueStatus; priority: "HIGH" | "MEDIUM" | "LOW"; assignee: string; reporter: string; reporterPhone: string; consent: Consent; logged: string; openFor: string; age: string; timeline: { dot: string; title: string; detail: string; when: string }[] }
const iss = (id: string, cat: IssueCat, title: string, ward: string, status: IssueStatus, priority: Issue["priority"], assignee: string, age: string, reporter: string, reporterPhone: string, consent: Consent, logged: string, openFor: string): Issue => ({
  id, cat, title, ward, status, priority, assignee, age, reporter, reporterPhone, consent, logged, openFor,
  timeline: [
    ...(assignee !== "Unassigned" ? [{ dot: "#2A6F9E", title: "Assigned to " + assignee, detail: "Action team is handling the request.", when: "recently" }] : []),
    { dot: "#857C6B", title: "Issue logged", detail: `"${title}"`, when: logged },
  ],
});
export const ISSUES: Issue[] = [
  iss("1042", "ROAD", "Turkwel bridge approach washed out", "Kalokol", "IN_PROGRESS", "HIGH", "County Roads Team", "12d", "Ekitela Emaniman", "+254720551902", "OPTED_IN", "2026-06-16", "12 days"),
  iss("1039", "WATER", "Borehole pump failure — 3 villages dry", "Kerio Delta", "IN_PROGRESS", "HIGH", "Water Dept", "8d", "Asha Akolong", "+254740663215", "OPTED_IN", "2026-06-20", "8 days"),
  iss("1051", "BURSARY", "Form 4 fees request — 14 students", "Lodwar Township", "NEW", "MEDIUM", "Unassigned", "2d", "Nakwawi Lochoro", "+254733118740", "PENDING", "2026-06-26", "2 days"),
  iss("1050", "SCHOOL", "Kalokol Primary roof damaged in storm", "Kalokol", "NEW", "HIGH", "Unassigned", "3d", "Joseph Ngikatap", "+254701920334", "OPTED_IN", "2026-06-25", "3 days"),
  iss("1033", "HEALTH", "Dispensary out of malaria stock", "Turkwel", "TRIAGED", "HIGH", "Health Office", "5d", "Peter Lokwawi", "+254729305661", "OPTED_IN", "2026-06-23", "5 days"),
  iss("1028", "SECURITY", "Boundary dispute at Kaaleng grazing land", "Kaaleng", "TRIAGED", "MEDIUM", "Chief / Admin", "9d", "Grace Ewoi", "+254706771200", "OPTED_IN", "2026-06-19", "9 days"),
  iss("1015", "ROAD", "Lokichar–Katilu road graded", "Lokichar", "RESOLVED", "MEDIUM", "County Roads Team", "closed", "Mary Ekomwa", "+254711482097", "OPTED_IN", "2026-05-30", "18 days"),
  iss("1009", "WATER", "Water kiosk reconnected — Kanamkemer", "Kanamkemer", "RESOLVED", "LOW", "Water Dept", "closed", "Rebecca Churo", "+254714905330", "OPTED_IN", "2026-05-22", "11 days"),
  iss("1004", "BURSARY", "Bursary disbursed — 9 students", "Katilu", "RESOLVED", "MEDIUM", "Bursary Cttee", "closed", "Akiru Lokol", "+254712004118", "OPTED_IN", "2026-05-12", "21 days"),
];
export const CAT_META: Record<IssueCat, { label: string; color: string; text: string; word: string }> = {
  ROAD: { label: "Road", color: "#A23A2E", text: "#FFFFFF", word: "road repair" },
  WATER: { label: "Water", color: "#2A6F9E", text: "#FFFFFF", word: "water supply" },
  SCHOOL: { label: "School", color: "#C98A2E", text: "#1C1B18", word: "school" },
  HEALTH: { label: "Health", color: "#0E5A3B", text: "#FFFFFF", word: "health" },
  SECURITY: { label: "Security", color: "#6B4FA0", text: "#FFFFFF", word: "security" },
  BURSARY: { label: "Bursary", color: "#B8742A", text: "#1C1B18", word: "bursary" },
  OTHER: { label: "Other", color: "#746C5D", text: "#FFFFFF", word: "service" },
};
export const AGENCIES = ["County Roads Team", "Water Dept", "Health Office", "Chief / Admin", "Bursary Cttee"];

/* ---------------- Team ---------------- */
export const MEMBERS = [
  { id: "usr_akiru", initials: "AL", avBg: "#FBEDE9", avFg: "#A23A2E", name: "Akiru Lokol", email: "akiru@ekusi2027.co.ke", role: "OWNER" as Role, lastActive: "now" },
  { id: "usr_joyce", initials: "JM", avBg: "#E7F0EA", avFg: "#0E5A3B", name: "Joyce Madara", email: "joyce@ekusi2027.co.ke", role: "MANAGER" as Role, lastActive: "12m ago" },
  { id: "usr_david", initials: "DK", avBg: "#E6EEF5", avFg: "#2A6F9E", name: "David Kiptoo", email: "david@ekusi2027.co.ke", role: "FINANCE" as Role, lastActive: "1h ago" },
  { id: "usr_caroline", initials: "CN", avBg: "#F6EFD9", avFg: "#916321", name: "Caroline Nasike", email: "caroline@ekusi2027.co.ke", role: "COORDINATOR" as Role, lastActive: "3h ago" },
  { id: "usr_samuel", initials: "ST", avBg: "#EDE8F3", avFg: "#6B4FA0", name: "Samuel Tioko", email: "samuel@ekusi2027.co.ke", role: "VIEWER" as Role, lastActive: "2d ago" },
];

/* IEBC units for the wizard (sample; national list arrives with the names/codes fixture, 05 Sprint 2 task 9). */
export const IEBC_UNITS = {
  county: ["Turkana", "Marsabit", "West Pokot", "Samburu", "Baringo", "Nairobi City", "Mombasa", "Kisumu"],
  constituency: CONSTITUENCIES,
  ward: WARDS.map((w) => w.name),
};
