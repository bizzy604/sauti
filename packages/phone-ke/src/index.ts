/**
 * @sauti/phone-ke — Kenyan phone parsing, E.164 normalisation and masking.
 * Kenyan mobile numbers: +254 7XX XXX XXX and +254 1XX XXX XXX (9 national digits after the country code).
 */
import { parsePhoneNumberFromString } from "libphonenumber-js/min";

export type PhoneResult =
  | { ok: true; e164: string; display: string }
  | { ok: false; reason: "empty" | "invalid" | "not_mobile" };

/** Normalise 07xx, 01xx, 7xx, 2547xx, +2547xx, with spaces/dashes, to E.164 +254XXXXXXXXX. */
export function normalizeKenyanMobile(input: string): PhoneResult {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, reason: "empty" };
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("00")) digits = "+" + digits.slice(2);
  if (/^0[17]\d{8}$/.test(digits)) digits = "+254" + digits.slice(1);
  else if (/^[17]\d{8}$/.test(digits)) digits = "+254" + digits;
  else if (/^254[17]\d{8}$/.test(digits)) digits = "+" + digits;
  const parsed = parsePhoneNumberFromString(digits, "KE");
  if (!parsed || !parsed.isValid() || parsed.countryCallingCode !== "254") return { ok: false, reason: "invalid" };
  const national = parsed.nationalNumber; // 9 digits
  if (!/^[17]\d{8}$/.test(national)) return { ok: false, reason: "not_mobile" };
  const e164 = `+254${national}`;
  return { ok: true, e164, display: formatDisplay(e164) };
}

/** "+254712004118" → "+254 712 004 118" (the design's display format). */
export function formatDisplay(e164: string): string {
  const m = /^\+254(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `+254 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

/** Redaction mask (rbac): "+254 7•• ••• 118". Keeps country code, first national digit, last three. */
export function maskPhone(e164OrDisplay: string): string {
  const d = e164OrDisplay.replace(/\D/g, "");
  const m = /^254(\d)\d{5}(\d{3})$/.exec(d);
  return m ? `+254 ${m[1]}•• ••• ${m[2]}` : "+254 •••";
}
