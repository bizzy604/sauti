/**
 * Global search (03 §4): pure matching, ranking and role scoping. The header field and Ctrl K popover
 * (GlobalSearch.tsx) render what this returns. In production this is `GET /search?q=` (role-shaped server
 * side); the groups and the lookup shape here are the contract the UI expects.
 */
import type { Capability } from "@sauti/rbac";
import type { Agent, CampaignEvent, Contact, Issue, Ward } from "@/mocks/fixtures";

export type Group = "supporters" | "constituents" | "issues" | "agents" | "wards" | "events";

export const GROUP_LABEL: Record<Group, string> = {
  supporters: "Supporters", constituents: "Constituents", issues: "Issues", agents: "Agents", wards: "Wards", events: "Events",
};

export interface Hit {
  id: string;
  group: Group;
  title: string;
  sub: string;
  /** path relative to /w/{ws}; null when the role may look up but not open (FINANCE on supporters) */
  href: string | null;
  score: number;
}

export interface SearchSources {
  contacts: Contact[];
  constituents: Contact[];
  issues: Issue[];
  agents: Agent[];
  wards: Ward[];
  events: CampaignEvent[];
}

export interface SearchContext {
  office: boolean;
  can: (cap: Capability) => boolean;
  /** display a phone per the rbac redaction rules (session.phone) */
  phone: (e164: string, resource?: "Contact" | "Constituent" | "Agent") => string;
}

export const MIN_QUERY = 2;
export const PER_GROUP = 5;

/** Groups the role gets, in display order (03 §4: placeholder lists only these). */
export function groupsFor(ctx: Pick<SearchContext, "office" | "can">): Group[] {
  const g: Group[] = [];
  if (ctx.office) {
    if (ctx.can("crm.read")) g.push("issues");
    if (ctx.can("supporters.read")) g.push("constituents");
  } else {
    if (ctx.can("contacts.lookup")) g.push("supporters");
    if (ctx.can("fieldops.read")) g.push("agents");
  }
  if (ctx.can("geo.read")) g.push("wards");
  if (!ctx.office && ctx.can("events.read")) g.push("events");
  return g;
}

export function placeholderFor(groups: Group[]): string {
  if (!groups.length) return "Search…";
  const words = groups.map((g) => GROUP_LABEL[g].toLowerCase());
  return `Search ${words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words[0]}…`;
}

/**
 * National digits of a phone-like query: "0712 004" → "712004", "+254 712" → "712", "254712" → "712".
 * Returns "" when the query has fewer than 3 digits or contains letters (it is a name search then).
 */
export function phoneDigits(q: string): string {
  if (/[a-z]/i.test(q)) return "";
  let d = q.replace(/\D/g, "");
  if (d.startsWith("254")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return d.length >= 3 ? d : "";
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").trim();

/** 3 = whole text starts with q, 2 = a word starts with q, 1 = substring, 0 = no match. */
export function textScore(text: string, q: string): number {
  const t = norm(text), n = norm(q);
  if (!n) return 0;
  if (t.startsWith(n)) return 3;
  if (t.split(/[\s\-·,/()]+/).some((w) => w.startsWith(n))) return 2;
  return t.includes(n) ? 1 : 0;
}

function phoneScore(e164: string, digits: string): number {
  if (!digits) return 0;
  const national = e164.replace(/^\+254/, "");
  return national.startsWith(digits) ? 3 : national.includes(digits) ? 1 : 0;
}

const best = (...s: number[]) => Math.max(0, ...s);

/** Search everything the role may see. Groups with no hits are dropped; each group is capped at PER_GROUP. */
export function search(q: string, src: SearchSources, ctx: SearchContext, limit = PER_GROUP): { group: Group; hits: Hit[] }[] {
  const query = q.trim();
  if (query.length < MIN_QUERY) return [];
  const digits = phoneDigits(query);
  const groups = groupsFor(ctx);
  const out: { group: Group; hits: Hit[] }[] = [];

  const rank = (hits: Hit[]) => hits.filter((h) => h.score > 0).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);

  for (const group of groups) {
    let hits: Hit[] = [];
    if (group === "supporters" || group === "constituents") {
      const list = (group === "supporters" ? src.contacts : src.constituents).filter((c) => !c.deletedAt);
      const resource = group === "supporters" ? "Contact" : "Constituent";
      const canOpen = ctx.can("supporters.read");
      const path = group === "supporters" ? "supporters" : "constituents";
      hits = list.map((c) => {
        const name = `${c.first} ${c.last}`;
        return {
          id: c.id, group, title: name,
          sub: `${ctx.phone(c.phone, resource)} · ${c.ward}${canOpen ? "" : " · lookup only"}`,
          href: canOpen ? `/${path}?selected=${encodeURIComponent(c.id)}` : null,
          score: best(textScore(name, query), textScore(c.last, query), phoneScore(c.phone, digits), textScore(c.ward, query) && 1),
        };
      });
    } else if (group === "agents") {
      hits = src.agents.map((a) => ({
        id: a.id, group, title: a.name, sub: `${a.ward} · ${a.role} · ${ctx.phone(a.phone, "Agent")}`,
        href: `/agents?agent=${encodeURIComponent(a.id)}`,
        score: best(textScore(a.name, query), phoneScore(a.phone, digits), textScore(a.ward, query) && 1),
      }));
    } else if (group === "wards") {
      hits = src.wards.filter((w) => w.contacts > 0).map((w) => ({
        id: w.id, group, title: w.name, sub: `${w.constituency} · ${w.coverage}% coverage`,
        href: `/geo?unit=${encodeURIComponent(w.id)}`,
        score: best(textScore(w.name, query), textScore(w.constituency, query) && 1),
      }));
    } else if (group === "events") {
      hits = src.events.map((e) => ({
        id: e.id, group, title: e.title, sub: `${e.type} · ${e.ward} · ${e.date}`,
        href: `/events?event=${encodeURIComponent(e.id)}`,
        score: best(textScore(e.title, query), textScore(e.ward, query) && 1, textScore(e.type, query) && 1),
      }));
    } else if (group === "issues") {
      hits = src.issues.map((i) => ({
        id: i.id, group, title: i.title, sub: `#${i.id} · ${i.ward} · ${i.status.replace("_", " ").toLowerCase()} · ${i.reporter}`,
        href: `/crm?issue=${encodeURIComponent(i.id)}`,
        score: best(textScore(i.title, query), query.replace(/^#/, "") === i.id ? 3 : 0, textScore(i.reporter, query) && 2, phoneScore(i.reporterPhone, digits), textScore(i.ward, query) && 1),
      }));
    }
    const ranked = rank(hits);
    if (ranked.length) out.push({ group, hits: ranked });
  }
  return out;
}

/** Flattened hits in display order (keyboard navigation moves across groups). */
export const flatten = (groups: { hits: Hit[] }[]): Hit[] => groups.flatMap((g) => g.hits);
