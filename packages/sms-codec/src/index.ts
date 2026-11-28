/**
 * @sauti/sms-codec — the single source of truth for SMS encoding, part counting and cost.
 * Used by the web composer (estimate) and the messaging service (billing), so estimate == bill (PRD R-5).
 *
 * Rules (3GPP TS 23.038):
 *  - GSM-7 basic charset: 1 septet per char. Extension table chars cost 2 (escape + char).
 *  - Single part: 160 septets (GSM-7) / 70 UTF-16 code units (UCS-2).
 *  - Concatenated: 153 septets / 67 code units per part (UDH takes the rest).
 *  - A GSM escape pair or a UTF-16 surrogate pair is never split across parts.
 */

const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001BÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€\f";

const BASIC = new Set(Array.from(GSM_BASIC));
const EXTENDED = new Set(Array.from(GSM_EXTENDED));

export type Encoding = "GSM-7" | "UCS-2";

export interface Analysis {
  encoding: Encoding;
  /** septets for GSM-7, UTF-16 code units for UCS-2 */
  units: number;
  parts: number;
  /** characters that forced UCS-2 (unique, in order of first appearance) */
  offendingChars: string[];
  /** units available in the last part before another part is needed */
  remainingInPart: number;
}

export const LIMITS = {
  "GSM-7": { single: 160, multi: 153 },
  "UCS-2": { single: 70, multi: 67 },
} as const;

/** Septet cost of one character in GSM-7, or null if it is not representable. */
export function gsmCost(ch: string): 1 | 2 | null {
  if (BASIC.has(ch)) return 1;
  if (EXTENDED.has(ch)) return 2;
  return null;
}

export function detectEncoding(text: string): { encoding: Encoding; offendingChars: string[] } {
  const offending: string[] = [];
  for (const ch of Array.from(text)) {
    if (gsmCost(ch) === null && !offending.includes(ch)) offending.push(ch);
  }
  return { encoding: offending.length ? "UCS-2" : "GSM-7", offendingChars: offending };
}

/** Per-character unit costs that must stay together within one part. */
function tokenCosts(text: string, encoding: Encoding): number[] {
  // Array.from iterates by code point, so surrogate pairs stay one token (cost 2 in UCS-2).
  return Array.from(text).map((ch) =>
    encoding === "GSM-7" ? (gsmCost(ch) as number) : ch.length /* 1 or 2 UTF-16 units */,
  );
}

/** Pack tokens into parts without splitting a token; returns the number of parts and fill of last part. */
function pack(costs: number[], perPart: number): { parts: number; lastFill: number } {
  let parts = 1;
  let fill = 0;
  for (const c of costs) {
    if (fill + c > perPart) {
      parts += 1;
      fill = 0;
    }
    fill += c;
  }
  return { parts, lastFill: fill };
}

export function analyze(text: string): Analysis {
  const { encoding, offendingChars } = detectEncoding(text);
  const costs = tokenCosts(text, encoding);
  const units = costs.reduce((a, b) => a + b, 0);
  const lim = LIMITS[encoding];
  if (units <= lim.single) {
    return { encoding, units, parts: 1, offendingChars, remainingInPart: lim.single - units };
  }
  const { parts, lastFill } = pack(costs, lim.multi);
  return { encoding, units, parts, offendingChars, remainingInPart: lim.multi - lastFill };
}

export interface MessageOptions {
  /** Rendered opt-out line, appended to every supporter/constituent SMS (PRD R-2). Pass "" for agent/staff notices. */
  optOutLine: string;
}

/** Analyze the final text exactly as it will be sent: body + opt-out line. */
export function analyzeMessage(body: string, opts: MessageOptions): Analysis {
  return analyze(body + opts.optOutLine);
}

export function defaultOptOutLine(shortcode: string): string {
  return ` STOP? SMS STOP to ${shortcode}`;
}

/** Replace every occurrence of each merge tag (the prototype only replaced the first). */
export function renderMerge(body: string, values: Record<string, string>, fallbacks: Record<string, string> = {}): string {
  return body.replace(/\{([a-z_]+)\}/g, (m, key: string) => {
    const v = values[key];
    if (v !== undefined && v !== "") return v;
    if (fallbacks[key] !== undefined) return fallbacks[key];
    return m;
  });
}

export interface MergeStats {
  /** longest value per merge tag in the audience */
  maxLength: Record<string, number>;
  /** a representative longest value per tag (used to test encoding) */
  longestValue: Record<string, string>;
  /** recipients whose values contain non-GSM characters */
  ucs2Recipients: number;
}

export interface EstimateInput {
  body: string;
  optOutLine: string;
  recipients: number;
  mergeStats: MergeStats;
  /** KES cents per part at the quoted gateway */
  smsRateCents: number;
}

export interface Estimate {
  maxParts: number;
  gsmParts: number;
  ucs2Parts: number;
  encoding: Encoding;
  /** total cost in cents, rounded UP to the whole shilling (never under-quote) */
  costCents: number;
}

/**
 * Upper-bound estimate (R-5): renders each tag at its longest audience value.
 * Recipients with non-GSM names are priced at their UCS-2 part count.
 */
export function estimate(input: EstimateInput): Estimate {
  const worstGsm = renderMerge(input.body, input.mergeStats.longestValue);
  const a = analyzeMessage(worstGsm, { optOutLine: input.optOutLine });
  let ucs2Parts = a.parts;
  if (input.mergeStats.ucs2Recipients > 0 && a.encoding === "GSM-7") {
    // force UCS-2 accounting for those recipients
    const costs = tokenCosts(worstGsm + input.optOutLine, "UCS-2");
    const units = costs.reduce((x, y) => x + y, 0);
    ucs2Parts = units <= LIMITS["UCS-2"].single ? 1 : pack(costs, LIMITS["UCS-2"].multi).parts;
  }
  const gsmRecipients = Math.max(0, input.recipients - input.mergeStats.ucs2Recipients);
  const ucs2Recipients = input.recipients - gsmRecipients;
  const totalParts =
    a.encoding === "UCS-2" ? input.recipients * a.parts : gsmRecipients * a.parts + ucs2Recipients * ucs2Parts;
  const raw = totalParts * input.smsRateCents;
  const costCents = Math.ceil(raw / 100) * 100;
  return {
    maxParts: Math.max(a.parts, ucs2Parts),
    gsmParts: a.parts,
    ucs2Parts,
    encoding: a.encoding,
    costCents,
  };
}

/** Common typography replacements offered when a message falls into UCS-2. */
export const REPLACEMENTS: Record<string, string> = {
  "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", " ": " ",
};

export function replaceTypography(text: string): string {
  return Array.from(text).map((c) => REPLACEMENTS[c] ?? c).join("");
}
