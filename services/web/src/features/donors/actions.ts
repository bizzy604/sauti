"use client";
/** Donor mutations against the in-process store; boundaries mirror 04 §5 (`POST /donations`, `/verify-mpesa`, `/payments/{id}/match`). */
import { C2B } from "@/mocks/fixtures";
import { getState, setState, uid } from "@/mocks/store";
import type { LedgerRow } from "./ledger";
import { normalizeCode, verifyMpesa, type VerifyResult } from "./verify";

/**
 * Codes Daraja has not confirmed yet. The first check returns `pending`; the confirmation "arrives" 30 s
 * later (the mock stands in for the C2B callback), so *Check again* then matches.
 */
const PENDING: Record<string, { amountCents: number; firstSeen?: number }> = { SI62PN4410: { amountCents: 100_000 } };
export const PENDING_RECHECK_MS = 30_000;

/** `POST /donations/verify-mpesa` (mock). Resolves after a short latency so the UI shows `checking`. */
export function verifyMpesaCode(ref: string, amountCents: number, latencyMs = 600): Promise<VerifyResult> {
  const code = normalizeCode(ref);
  const p = PENDING[code];
  const arrived = p?.firstSeen !== undefined && Date.now() - p.firstSeen >= PENDING_RECHECK_MS;
  if (p && p.firstSeen === undefined) p.firstSeen = Date.now();
  const confirmations = arrived ? [...C2B, { ref: code, amountCents: p!.amountCents }] : C2B;
  const pendingRefs = Object.keys(PENDING).filter((k) => !(k === code && arrived));
  const result = verifyMpesa(code, amountCents, { confirmations, donations: getState().donations, pendingRefs });
  return new Promise((res) => setTimeout(() => res(result), latencyMs));
}

export function recordDonation(input: Omit<LedgerRow, "id">): LedgerRow {
  const row: LedgerRow = { ...input, id: uid("dn"), ref: input.ref ? normalizeCode(input.ref) : null };
  setState((s) => ({
    donations: [row, ...s.donations],
    // a logged M-Pesa donation also clears the same payment from the unmatched queue
    unmatched: row.ref ? s.unmatched.filter((u) => u.ref !== row.ref) : s.unmatched,
  }));
  return row;
}

/** `POST /payments/{id}/match`: turns an unmatched Daraja payment into a verified donation. */
export function matchPayment(paymentId: string, donor: string, kind: LedgerRow["kind"], createdBy: string) {
  const p = getState().unmatched.find((u) => u.id === paymentId);
  if (!p) return null;
  const row: LedgerRow = { id: uid("dn"), donor, amountCents: p.amountCents, source: "M-Pesa", ref: p.ref, date: p.date, createdBy, kind };
  setState((s) => ({ donations: [row, ...s.donations], unmatched: s.unmatched.filter((u) => u.id !== paymentId) }));
  return row;
}
