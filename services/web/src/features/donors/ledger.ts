/**
 * Donor aggregates (summary band, sources, top donors, donor drawer). Pure functions over the ledger rows the
 * store holds plus older history, so the UI and tests compute the same numbers.
 */
import type { Donation, Source } from "@/mocks/fixtures";
import { getState } from "@/mocks/store";
import { isSeedDonation } from "@/mocks/workspace-seed";

/** A ledger row; donations created in-app may carry the donor kind chosen in "New donor". */
export type LedgerRow = Donation & { kind?: "person" | "organisation" };

/** Mock compliance config (Settings → Compliance in the real app). */
export const COMPLIANCE = {
  /** anonymous cash above this must be attributed */
  anonymousLimitKes: 20_000,
  /** individual lifetime giving above this is flagged for disclosure */
  individualDisclosureKes: 500_000,
};

/** Older gifts (before the visible ledger page) so the drawer history and top donors are real rows. */
export const DONATION_HISTORY: LedgerRow[] = [
  ...[8_000, 6_000, 6_000, 5_000, 5_000, 5_000, 5_000, 5_000].map((k, i) => ({ id: `h_mary_${i}`, donor: "Mary Ekomwa", amountCents: k * 100, source: (i % 3 === 2 ? "Cash" : "M-Pesa") as Source, ref: i % 3 === 2 ? null : `SH${(30 + i).toString()}MK${(4410 + i * 7).toString()}`, date: ["Jun 12", "May 30", "May 18", "May 02", "Apr 21", "Apr 06", "Mar 20", "Feb 28"][i]!, createdBy: "usr_david" })),
  ...[12_000, 10_000, 9_000, 7_000].map((k, i) => ({ id: `h_forum_${i}`, donor: "Kalokol Business Forum", amountCents: k * 100, source: "EFT" as Source, ref: null, date: ["Jun 20", "May 22", "Apr 24", "Mar 27"][i]!, createdBy: "usr_david", kind: "organisation" as const })),
  ...[5_000, 4_000, 4_000, 3_000, 3_000, 3_000].map((k, i) => ({ id: `h_peter_${i}`, donor: "Peter Lokwawi", amountCents: k * 100, source: "M-Pesa" as Source, ref: `SH${(41 + i).toString()}PL${(2210 + i * 13).toString()}`, date: ["Jun 19", "Jun 02", "May 15", "Apr 30", "Apr 09", "Mar 14"][i]!, createdBy: "usr_joyce" })),
  { id: "h_akiru_0", donor: "Akiru Lokol", amountCents: 500_000, source: "M-Pesa", ref: "SH29AL7781", date: "May 30", createdBy: "usr_akiru" },
  { id: "h_akiru_1", donor: "Akiru Lokol", amountCents: 200_000, source: "Cash", ref: null, date: "Apr 18", createdBy: "usr_akiru" },
];

/** Older-gift history per workspace (the archived 2022 campaign shares the same donors). */
const HISTORY_BY_WS: Record<string, LedgerRow[]> = { "ekusi-senate-2027": DONATION_HISTORY, "turkana-caucus": DONATION_HISTORY };
export const donationHistory = (): LedgerRow[] => HISTORY_BY_WS[getState().activeSlug] ?? [];

/** Donations recorded in this session (not part of the server aggregates yet). */
export const addedSince = (rows: LedgerRow[]) => rows.filter((d) => !isSeedDonation(d.id));
/** Server aggregates of the active workspace (`GET /donations/summary`). */
const agg = () => getState().profile.donor;

const ORG = /\b(Ltd|Limited|SACCO|Forum|Holdings|Traders|Group|Company|Association|Chamber|Foundation)\b/i;
export function donorKind(name: string, rows: LedgerRow[] = []): "person" | "organisation" | "anonymous" {
  if (name === "Anonymous") return "anonymous";
  const explicit = rows.find((r) => r.donor === name && r.kind)?.kind;
  return explicit ?? (ORG.test(name) ? "organisation" : "person");
}

export const initialsOf = (name: string) => (name === "Anonymous" ? "··" : name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase());

/** Weekly inflow (KES thousands), last 8 weeks; the current week includes in-session donations. */
export function weeklyTimeline(rows: LedgerRow[]): { label: string; kesK: number; current: boolean }[] {
  const base = agg().weeklyK;
  const extra = addedSince(rows).reduce((a, d) => a + d.amountCents, 0) / 100_000;
  return base.map((v, i) => ({ label: `W${i + 1}`, kesK: i === base.length - 1 ? Math.round(v + extra) : v, current: i === base.length - 1 }));
}

/** Source split: server totals this cycle plus in-session donations. Percentages are of the total. */
export function sourceSplit(rows: LedgerRow[]): { name: Source; kes: number; pct: number; color: string }[] {
  const base: Record<Source, number> = { ...agg().sourceBase };
  for (const d of addedSince(rows)) base[d.source] += d.amountCents / 100;
  const total = Object.values(base).reduce((a, b) => a + b, 0);
  const colors: Record<Source, string> = { "M-Pesa": "#0E5A3B", Cash: "#2E7D55", EFT: "#C98A2E", Cheque: "#B5AC99" };
  return (Object.keys(base) as Source[]).map((name) => ({ name, kes: base[name], pct: total ? Math.round((base[name] / total) * 100) : 0, color: colors[name] }));
}

export function summary(rows: LedgerRow[]) {
  const added = addedSince(rows);
  const addedKes = added.reduce((a, d) => a + d.amountCents, 0) / 100;
  const a = agg();
  const raisedKes = a.raisedKes + addedKes;
  const donations = a.donations + added.length;
  const split = sourceSplit(rows);
  const top = [...split].sort((a, b) => b.kes - a.kes)[0]!;
  return {
    raisedKes, weekKes: a.weekKes + addedKes, donations,
    avgGiftKes: added.length ? Math.round(raisedKes / donations) : a.avgGiftKes,
    medianKes: a.medianKes, topSource: top.name, topSourcePct: top.pct,
  };
}

export interface DonorProfile { name: string; kind: ReturnType<typeof donorKind>; gifts: LedgerRow[]; lifetimeCents: number; avgCents: number; since: string }

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayKey = (d: string) => { const [m, day] = d.split(" "); return MONTH.indexOf(m ?? "") * 100 + Number(day ?? 0); };

export function donorProfile(name: string, rows: LedgerRow[]): DonorProfile {
  const all = [...rows, ...donationHistory()];
  const gifts = all.filter((d) => d.donor === name).sort((a, b) => dayKey(b.date) - dayKey(a.date));
  const lifetimeCents = gifts.reduce((a, d) => a + d.amountCents, 0);
  const first = gifts[gifts.length - 1];
  return {
    name, kind: donorKind(name, all), gifts, lifetimeCents,
    avgCents: gifts.length ? Math.round(lifetimeCents / gifts.length) : 0,
    since: first ? `${first.date.split(" ")[0]} 2026` : "—",
  };
}

/** Top 5 named donors by lifetime giving (anonymous gifts excluded). */
export function topDonors(rows: LedgerRow[]): DonorProfile[] {
  const names = new Set([...rows, ...donationHistory()].map((d) => d.donor).filter((n) => n !== "Anonymous"));
  return [...names].map((n) => donorProfile(n, rows)).sort((a, b) => b.lifetimeCents - a.lifetimeCents).slice(0, 5);
}

export function complianceNote(p: DonorProfile): { tone: "green" | "amber"; icon: string; text: string } {
  if (p.kind === "organisation") return { tone: "amber", icon: "⚖", text: "Corporate donor — KYC on file. Flag single gifts above the IEBC disclosure threshold." };
  if (p.kind === "anonymous") return { tone: "green", icon: "✓", text: `Anonymous cash gift — allowed up to KES ${COMPLIANCE.anonymousLimitKes.toLocaleString("en-KE")} per gift.` };
  if (p.lifetimeCents / 100 > COMPLIANCE.individualDisclosureKes) return { tone: "amber", icon: "⚖", text: `Individual giving above KES ${COMPLIANCE.individualDisclosureKes.toLocaleString("en-KE")} — include in the disclosure report.` };
  return { tone: "green", icon: "✓", text: "Individual donor · within campaign-finance limits." };
}

/** Reconciliation rate: Daraja auto-matched M-Pesa donations vs the ones awaiting manual review. */
export function matchRate(unmatchedCount: number, manuallyMatched: number) {
  const matched = agg().autoMatched + manuallyMatched;
  const total = matched + unmatchedCount;
  return { matched, total, pct: total ? (matched / total) * 100 : 100 };
}

/** "Jun 28" from a yyyy-mm-dd input value. */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return m && d ? `${MONTH[Number(m) - 1]} ${String(Number(d)).padStart(2, "0")}` : iso;
}
