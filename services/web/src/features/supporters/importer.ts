/** Import mapping, ward matching and dry-run validation (03 §9.2.2). Pure functions. */
import { normalizeKenyanMobile } from "@sauti/phone-ke";
import type { Contact } from "@/mocks/fixtures";

export type ImportField = "full_name" | "first_name" | "last_name" | "phone" | "ward" | "tags" | "ignore";
export const FIELD_LABELS: Record<ImportField, string> = {
  full_name: "first_name + last_name", first_name: "first_name", last_name: "last_name", phone: "phone", ward: "ward", tags: "tags", ignore: "Don't import",
};

/** Guess a field for a CSV header. */
export function guessField(header: string): ImportField {
  const h = header.toLowerCase().replace(/[^a-z]/g, "");
  if (/^(fullname|name|names|contactname|supporter)$/.test(h)) return "full_name";
  if (/^(first|firstname|givenname|fname)$/.test(h)) return "first_name";
  if (/^(last|lastname|surname|familyname|lname)$/.test(h)) return "last_name";
  if (/(phone|mobile|msisdn|tel|cell|number)/.test(h)) return "phone";
  if (/(ward|location|area|village)/.test(h)) return "ward";
  if (/(tag|note|label|group)/.test(h)) return "tags";
  return "ignore";
}

export const autoMap = (headers: string[]): ImportField[] => headers.map(guessField);

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(ward|central)\b/g, "").replace(/[^a-z]/g, "");

function lev(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}

/** Fuzzy-match a free-text ward to a scope unit name: exact → unique prefix → edit distance ≤ 2. */
export function matchWard(value: string, wards: string[]): string | null {
  const v = norm(value);
  if (!v) return null;
  const exact = wards.find((w) => norm(w) === v);
  if (exact) return exact;
  const prefix = wards.filter((w) => norm(w).startsWith(v) || v.startsWith(norm(w)));
  if (prefix.length === 1) return prefix[0]!;
  let best: string | null = null, bestD = 3;
  for (const w of wards) {
    const dd = lev(v, norm(w));
    if (dd < bestD) { best = w; bestD = dd; }
  }
  return best;
}

/** "Food Security" → "food_security": lowercase snake_case, ascii only; "" when nothing usable remains. */
export function snakeTag(raw: string): string {
  return raw.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export interface ImportRow { first: string; last: string; phone: string; ward: string; tags: string[]; raw: string[] }
export type RejectReason = "invalid_phone" | "previously_revoked" | "duplicate_existing" | "duplicate_in_file";
export interface DryRun {
  valid: ImportRow[];
  duplicates: { row: string[]; reason: RejectReason }[];
  invalid: { row: string[]; reason: RejectReason }[];
  /** raw ward text with no scope-unit match → row count */
  unmatchedWards: Record<string, number>;
}

/**
 * Dry-run an import. `wardOverrides` maps unmatched raw ward text → chosen unit ("" leaves it blank).
 * Phones of REVOKED contacts are rejected `previously_revoked` (suppression list, 04 §3.2).
 */
export function dryRun(
  rows: string[][], mapping: ImportField[], existing: Pick<Contact, "phone" | "consent">[], wards: string[], wardOverrides: Record<string, string> = {},
): DryRun {
  const col = (f: ImportField) => mapping.indexOf(f);
  const iFull = col("full_name"), iFirst = col("first_name"), iLast = col("last_name"), iPhone = col("phone"), iWard = col("ward"), iTags = col("tags");
  const known = new Map(existing.map((c) => [c.phone, c.consent]));
  const seen = new Set<string>();
  const out: DryRun = { valid: [], duplicates: [], invalid: [], unmatchedWards: {} };
  for (const r of rows) {
    const p = normalizeKenyanMobile(iPhone >= 0 ? r[iPhone] ?? "" : "");
    if (!p.ok) { out.invalid.push({ row: r, reason: "invalid_phone" }); continue; }
    const prior = known.get(p.e164);
    if (prior === "REVOKED") { out.invalid.push({ row: r, reason: "previously_revoked" }); continue; }
    if (prior) { out.duplicates.push({ row: r, reason: "duplicate_existing" }); continue; }
    if (seen.has(p.e164)) { out.duplicates.push({ row: r, reason: "duplicate_in_file" }); continue; }
    seen.add(p.e164);
    let first = "", last = "";
    if (iFull >= 0) { const parts = (r[iFull] ?? "").split(/\s+/).filter(Boolean); first = parts[0] ?? ""; last = parts.slice(1).join(" "); }
    if (iFirst >= 0) first = r[iFirst] ?? first;
    if (iLast >= 0) last = r[iLast] ?? last;
    const rawWard = iWard >= 0 ? (r[iWard] ?? "").trim() : "";
    let ward = rawWard ? matchWard(rawWard, wards) : null;
    if (rawWard && !ward) {
      out.unmatchedWards[rawWard] = (out.unmatchedWards[rawWard] ?? 0) + 1;
      ward = wardOverrides[rawWard] || null;
    }
    const tags = iTags >= 0 ? (r[iTags] ?? "").split(/[;,|]/).map(snakeTag).filter(Boolean) : [];
    out.valid.push({ first, last, phone: p.e164, ward: ward ?? "", tags, raw: r });
  }
  return out;
}

export const REASON_LABEL: Record<RejectReason, string> = {
  invalid_phone: "invalid phone", previously_revoked: "previously revoked (suppressed)", duplicate_existing: "already a contact", duplicate_in_file: "duplicate in file",
};

/** Files above this are rejected client-side (03 §9.2 edge cases). */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

/** Sample file offered by "Use sample file" (exercises every outcome: valid, duplicate, revoked, invalid, unmatched ward). */
export const SAMPLE_CSV = `Full Name,Mobile,Location,Notes
Lokiru Ekal,0712887220,Kalokol Central,youth; activist
Esinyen Apolot,+254 733 091 884,Turkwel,women_leader
Lochodo Aemun,254720445109,Lokichar,elder
Ekai Nakiru,0722 310 554,Lodwar,canvasser
Amina Lotukoi,0741-882-019,Kanamkemer,youth
Etabo Lomuria,0799120443,Kangatotha,driver
Napeyok Ewoton,0711 482 097,Lodwar Township,
Akai Lopeyok,0712 004 118,Kalokol,activist
Lomulen Ekidor,12345,Kerio Delta,
Nakiru Esekon,0733887412,Kibish,youth
Ebei Loiyang,0733887412,Kibish,
Aule Ngasike,0702 553 118,Nairobi West,organiser
Ewesit Lokaale,0715 900 221,Katilu,elder; organiser
Kapua Ngitira,0789 664 031,Kakuma,youth`;
