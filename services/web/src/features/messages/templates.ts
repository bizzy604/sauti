/** WhatsApp templates (fixture for GET /wa-templates). Variables are positional, Meta-style {{1}}. */
export type TemplateStatus = "APPROVED" | "PENDING" | "REJECTED";
export interface WaTemplate { id: string; name: string; category: "MARKETING" | "UTILITY"; language: string; body: string; status: TemplateStatus; defaults: string[]; submittedAt: string; reason?: string }

export const WA_TEMPLATES: WaTemplate[] = [
  { id: "wat_rally", name: "rally_invite", category: "MARKETING", language: "sw_KE", status: "APPROVED", submittedAt: "Jun 02",
    body: "Hujambo {{1}}! Join {{2}} at {{3}}. Reply YES to confirm you'll attend.", defaults: ["{first_name}", "{candidate}", "Lodwar Stadium, Sat 10am"] },
  { id: "wat_reg", name: "voter_registration_reminder", category: "UTILITY", language: "en", status: "APPROVED", submittedAt: "May 18",
    body: "Habari {{1}}, IEBC voter registration is open at your {{2}} centre until Friday. Bring your ID.", defaults: ["{first_name}", "{ward}"] },
  { id: "wat_baraza", name: "baraza_notice", category: "UTILITY", language: "sw_KE", status: "APPROVED", submittedAt: "May 30",
    body: "{{1}}, there is a community baraza in {{2}} on {{3}}. Karibu sana.", defaults: ["{first_name}", "{ward}", "Monday 2pm"] },
  { id: "wat_thanks", name: "fundraiser_thanks", category: "MARKETING", language: "en", status: "PENDING", submittedAt: "Jun 26",
    body: "Asante {{1}} for standing with {{2}}. Pamoja tunaweza.", defaults: ["{first_name}", "{candidate}"] },
  { id: "wat_change", name: "event_change", category: "UTILITY", language: "en", status: "REJECTED", submittedAt: "Jun 11", reason: "Variable at start of message",
    body: "{{1}} has moved to {{2}}.", defaults: ["Rally", "Saturday"] },
];

/** Fill {{n}} placeholders with mapped values (merge tags stay for renderMerge). */
export function fillTemplate(body: string, vars: string[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (m, n: string) => vars[Number(n) - 1] || m);
}
export function templateVarCount(body: string): number {
  return new Set(body.match(/\{\{\d+\}\}/g) ?? []).size;
}
