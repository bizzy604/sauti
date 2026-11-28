/**
 * Minimal RFC-4180-style CSV parser for the import wizard (03 §9.2.2). Pure, no dependencies.
 * Detects the delimiter (comma, semicolon, tab) from the header line, handles quoted fields with
 * embedded delimiters, newlines and doubled quotes, strips a UTF-8 BOM and ignores blank lines.
 */
export type Delimiter = "," | ";" | "\t";
export interface ParsedCsv { delimiter: Delimiter; headers: string[]; rows: string[][] }

const stripBom = (t: string) => (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);

function countOutsideQuotes(line: string, d: string): number {
  let n = 0, q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === d && !q) n++;
  }
  return n;
}

export function detectDelimiter(text: string): Delimiter {
  const firstLine = stripBom(text).split(/\r?\n/, 1)[0] ?? "";
  const counts = ([",", ";", "\t"] as Delimiter[]).map((d) => [d, countOutsideQuotes(firstLine, d)] as const);
  const best = [...counts].sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 0 ? best[0] : ",";
}

export function parseCsv(input: string, delimiter: Delimiter = detectDelimiter(input)): ParsedCsv {
  const text = stripBom(input);
  const records: string[][] = [];
  let field = "", record: string[] = [], q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") q = true;
    else if (ch === delimiter) { record.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      record.push(field); field = "";
      records.push(record); record = [];
    } else field += ch;
  }
  if (field !== "" || record.length) { record.push(field); records.push(record); }
  const nonBlank = records.filter((r) => r.some((c) => c.trim() !== ""));
  const [head = [], ...rows] = nonBlank;
  return { delimiter, headers: head.map((h) => h.trim()), rows: rows.map((r) => r.map((c) => c.trim())) };
}

/** Serialise rows back to CSV (rejected-rows download). Quotes only when needed. */
export function toCsv(headers: string[], rows: string[][]): string {
  const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [headers, ...rows].map((r) => r.map(esc).join(",")).join("\n");
}
