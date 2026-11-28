/**
 * M-Pesa verification (03 §9.8). The real call is `POST /donations/verify-mpesa`, which looks the code up in
 * ingested Daraja C2B confirmations. This pure function is that lookup, used by the mock and as the test oracle.
 * Prototype delta: the prototype only regex-checked the code and still claimed a ledger match.
 */

export type VerifyState =
  | "idle" | "checking" | "matched" | "pending" | "not_found" | "amount_mismatch" | "already_linked" | "format_invalid";

export interface C2BConfirmation { ref: string; amountCents: number }
export interface LinkedDonation { ref: string | null; donor: string }

export interface VerifyResult {
  state: Exclude<VerifyState, "idle" | "checking">;
  /** confirmation amount when the code exists (matched / amount_mismatch) */
  c2bAmountCents?: number;
  /** donor the code is already recorded against (already_linked) */
  linkedTo?: string;
}

/** M-Pesa transaction codes: 10 uppercase letters/digits, starting with a letter (e.g. SI47KL2901). */
export const MPESA_CODE = /^[A-Z][A-Z0-9]{9}$/;

export const normalizeCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, "");

/** Client-side format check, run before any network call. */
export const isValidCode = (raw: string) => MPESA_CODE.test(normalizeCode(raw));

export function verifyMpesa(
  rawRef: string,
  amountCents: number,
  ctx: { confirmations: C2BConfirmation[]; donations: LinkedDonation[]; pendingRefs?: string[] },
): VerifyResult {
  const ref = normalizeCode(rawRef);
  if (!MPESA_CODE.test(ref)) return { state: "format_invalid" };
  const linked = ctx.donations.find((d) => d.ref !== null && normalizeCode(d.ref) === ref);
  if (linked) return { state: "already_linked", linkedTo: linked.donor };
  const c2b = ctx.confirmations.find((c) => normalizeCode(c.ref) === ref);
  if (!c2b) return { state: (ctx.pendingRefs ?? []).includes(ref) ? "pending" : "not_found" };
  if (c2b.amountCents !== amountCents) return { state: "amount_mismatch", c2bAmountCents: c2b.amountCents };
  return { state: "matched", c2bAmountCents: c2b.amountCents };
}

/** User-facing copy for each state (one place, so the modal and tests agree). */
export function verifyMessage(r: { state: VerifyState; c2bAmountCents?: number; linkedTo?: string }, fmtKes: (cents: number) => string): { text: string; tone: "muted" | "green" | "amber" | "red" } {
  switch (r.state) {
    case "idle": return { text: "Checks the code against Daraja C2B confirmations.", tone: "muted" };
    case "checking": return { text: "Checking Daraja…", tone: "muted" };
    case "matched": return { text: `✓ Matched an inbound M-Pesa payment of ${fmtKes(r.c2bAmountCents ?? 0)}.`, tone: "green" };
    case "pending": return { text: "⏳ Daraja hasn't confirmed this payment yet. Confirmations can take a minute.", tone: "amber" };
    case "not_found": return { text: "⚠ No M-Pesa payment with this code. Check the code on the donor's SMS.", tone: "red" };
    case "amount_mismatch": return { text: `⚠ Code found, but Daraja shows ${fmtKes(r.c2bAmountCents ?? 0)}. Correct the amount.`, tone: "red" };
    case "already_linked": return { text: `⚠ Already recorded for ${r.linkedTo ?? "another donor"}. Duplicate donations are blocked.`, tone: "red" };
    case "format_invalid": return { text: "⚠ M-Pesa codes are 10 letters and digits, e.g. SI47KL2901.", tone: "red" };
  }
}
