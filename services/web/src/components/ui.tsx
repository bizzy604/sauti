"use client";
/** Web UI kit: the shared primitives (@sauti/ui) plus web-only, domain-aware pieces. */
import type { Consent } from "@/mocks/fixtures";

export * from "@sauti/ui";

/** Avatar palette encodes consent for contacts (03 §3.5). */
export const consentPalette = (c: Consent) =>
  c === "OPTED_IN" ? { bg: "#E7F0EA", fg: "#0E5A3B" } : c === "REVOKED" ? { bg: "#FBEDE9", fg: "#A23A2E" } : c === "OPTED_OUT" ? { bg: "#F1ECE2", fg: "#726A5B" } : { bg: "#F6EFD9", fg: "#916321" };

export function ConsentBadge({ c }: { c: Consent }) {
  const cls = c === "OPTED_IN" ? "b-green" : c === "PENDING" ? "b-amber" : c === "REVOKED" ? "b-red" : "b-grey";
  return <span className={`badge ${cls}`}>{c}</span>;
}
