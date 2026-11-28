/** List filtering and consent rules for the Supporters / Constituents screens. Pure. */
import type { Consent, Contact } from "@/mocks/fixtures";

export interface Filters { consent: "all" | Consent; q: string; tag: string; ward: string; removed: boolean }

export function filterContacts(list: Contact[], f: Filters): Contact[] {
  const q = f.q.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  return list.filter((c) => {
    if (f.removed ? !c.deletedAt : !!c.deletedAt) return false;
    if (f.consent !== "all" && c.consent !== f.consent) return false;
    if (f.tag && !c.tags.includes(f.tag)) return false;
    if (f.ward && c.ward !== f.ward) return false;
    if (q) {
      const name = `${c.first} ${c.last}`.toLowerCase();
      const digits = c.phone.replace(/\D/g, "");
      const local = qDigits.replace(/^0/, "");
      const phoneHit = qDigits.length >= 3 && (digits.includes(qDigits) || (local.length >= 3 && digits.includes(local)));
      if (!name.includes(q) && !phoneHit) return false;
    }
    return true;
  });
}

/** Chip counts over the active (non-removed) list, honouring tag/ward/q but not the consent chip. */
export function consentCounts(list: Contact[], f: Filters): Record<"all" | Consent, number> {
  const base = filterContacts(list, { ...f, consent: "all", removed: false });
  const out = { all: base.length, OPTED_IN: 0, PENDING: 0, OPTED_OUT: 0, REVOKED: 0 };
  for (const c of base) out[c.consent]++;
  return out;
}

/** Contacts removed within the last 30 days can be restored (F-03 AC-9). */
export function restorable(c: Contact, now: Date): boolean {
  return !!c.deletedAt && now.getTime() - new Date(c.deletedAt).getTime() <= 30 * 86_400_000;
}

/**
 * Consent statuses a staff member may set (04 §3.2 transition table). `null` = create.
 * REVOKED → nothing: only the data subject can re-opt-in (public form or SMS keyword).
 */
export function staffConsentOptions(from: Consent | null): Consent[] {
  switch (from) {
    case null: return ["OPTED_IN", "PENDING"];
    case "PENDING": return ["PENDING", "OPTED_IN", "OPTED_OUT"];
    case "OPTED_IN": return ["OPTED_IN", "REVOKED"];
    case "OPTED_OUT": return ["OPTED_OUT", "OPTED_IN"];
    case "REVOKED": return [];
  }
}

/** Moves into these states need an evidence note (demonstrable consent / recorded withdrawal). */
export const needsEvidence = (from: Consent | null, to: Consent) => from !== to && (to === "OPTED_IN" || to === "REVOKED");

export const fullName = (c: Pick<Contact, "first" | "last">) => `${c.first} ${c.last}`.trim();
