/** Settings sub-nav (03 §9.10). Plain module so server pages can validate the [section] param. */
export const SECTIONS = [
  ["team", "Team & Roles"],
  ["campaigns", "Campaigns"],
  ["messaging", "Messaging & Gateways"],
  ["compliance", "Compliance & Data"],
  ["field", "Field settings"],
  ["escalation", "Escalation routes"],
  ["templates", "Message templates"],
] as const;
export type SectionKey = (typeof SECTIONS)[number][0];
export const isSection = (v: string | null | undefined): v is SectionKey => SECTIONS.some(([k]) => k === v);
