/**
 * Pure USSD menu interpreter (03 §9.4). The phone mock is a thin renderer over this: every key press
 * sends `{session, input}` and renders the returned screen, exactly as Africa's Talking would deliver
 * "CON …" / "END …" text. The same spec (contracts/field/ussd-menu.v1.json) drives the field service,
 * so sandbox behaviour matches production by construction.
 */
import specJson from "../../../../../contracts/field/ussd-menu.v1.json";

export interface MenuOption { key: string; label: string; next: string }
export type UssdScreenDef =
  | { type: "input"; text: string; validate: string; error?: string; mask?: boolean; save?: string; next: string }
  | { type: "menu"; text: string; options?: MenuOption[]; optionsFrom?: "assignments"; skipIfSingle?: boolean; save?: string; next?: string }
  | { type: "end"; text: string; emit?: "log" | "incident" };
export interface UssdSpec { version: number; start: string; screens: Record<string, UssdScreenDef> }

export const USSD_SPEC = specJson as unknown as UssdSpec;

export interface UssdContext {
  /** campaigns the agent is assigned to (the campaign step is skipped when there is one) */
  assignments: { id: string; label: string }[];
  /** the agent's ward (sandbox: ward centroid; production: agent record) */
  ward: string;
  /** optional PIN check; the training sandbox accepts any 6 digits */
  pin?: string;
}

export interface UssdSession { screen: string; data: Record<string, string>; ended: boolean }
export interface UssdScreen { text: string; end: boolean; /** AT wire format */ raw: string; mask: boolean; expects: "digits" | "choice" | "none"; options: string[] }
export type UssdEmit =
  | { kind: "log"; type: string; count?: number; sentiment?: string; ward: string; campaign?: string }
  | { kind: "incident"; incidentKind: string; ward: string; campaign?: string };
export interface UssdResult { session: UssdSession; screen: UssdScreen; emit?: UssdEmit }

function fill(text: string, data: Record<string, string>): string {
  return text.replace(/\{([a-zA-Z]+)\}/g, (m, k: string) => data[k] ?? m);
}

function optionsOf(def: Extract<UssdScreenDef, { type: "menu" }>, ctx: UssdContext): MenuOption[] {
  if (def.optionsFrom === "assignments") return ctx.assignments.map((a, i) => ({ key: String(i + 1), label: a.label, next: def.next ?? "" }));
  return def.options ?? [];
}

function render(spec: UssdSpec, session: UssdSession, ctx: UssdContext, prefix = ""): UssdScreen {
  const def = spec.screens[session.screen];
  if (!def) throw new Error(`ussd: unknown screen ${session.screen}`);
  const data = { ...session.data, ward: ctx.ward, countNoun: session.data.type === "Rally" ? "attended" : "contacts" };
  let body = fill(def.text, data);
  let options: string[] = [];
  if (def.type === "menu") {
    const opts = optionsOf(def, ctx);
    options = opts.map((o) => o.key);
    body += "\n" + opts.map((o) => `${o.key}. ${o.label}`).join("\n");
  }
  const text = (prefix ? prefix + "\n" : "") + body;
  const end = def.type === "end";
  return {
    text, end, raw: (end ? "END " : "CON ") + text,
    mask: def.type === "input" && !!def.mask,
    expects: def.type === "input" ? "digits" : def.type === "menu" ? "choice" : "none",
    options,
  };
}

/** Enter a screen, applying skipIfSingle (auto-select the only assignment). */
function enter(spec: UssdSpec, screen: string, data: Record<string, string>, ctx: UssdContext): UssdSession {
  const def = spec.screens[screen];
  if (def?.type === "menu" && def.skipIfSingle && def.optionsFrom === "assignments" && ctx.assignments.length === 1) {
    const only = ctx.assignments[0]!;
    return enter(spec, def.next ?? "", def.save ? { ...data, [def.save]: only.label } : data, ctx);
  }
  return { screen, data, ended: def?.type === "end" };
}

function emitFor(def: UssdScreenDef, data: Record<string, string>, ctx: UssdContext): UssdEmit | undefined {
  if (def.type !== "end" || !def.emit) return undefined;
  if (def.emit === "incident") return { kind: "incident", incidentKind: data.incidentKind ?? "Other", ward: ctx.ward, campaign: data.campaign };
  return {
    kind: "log", type: data.type ?? "Other", ward: ctx.ward, campaign: data.campaign,
    count: data.count !== undefined ? Number(data.count) : undefined, sentiment: data.sentiment,
  };
}

/** Dial: the first request of a session (AT sends text ""). */
export function start(spec: UssdSpec, ctx: UssdContext): UssdResult {
  const session = enter(spec, spec.start, {}, ctx);
  return { session, screen: render(spec, session, ctx) };
}

/** One request: the agent's latest input on the current screen. */
export function step(spec: UssdSpec, session: UssdSession, input: string, ctx: UssdContext): UssdResult {
  if (session.ended) return { session, screen: render(spec, session, ctx) };
  const def = spec.screens[session.screen]!;
  const value = input.trim();

  if (def.type === "input") {
    if (!new RegExp(def.validate).test(value)) return { session, screen: render(spec, session, ctx, def.error ?? "Invalid input.") };
    if (def.save === "pin" && ctx.pin !== undefined && value !== ctx.pin) return { session, screen: render(spec, session, ctx, "Wrong PIN.") };
    const data = def.save && def.save !== "pin" ? { ...session.data, [def.save]: value } : session.data;
    const next = enter(spec, def.next, data, ctx);
    return finish(spec, next, ctx);
  }

  if (def.type === "menu") {
    const opt = optionsOf(def, ctx).find((o) => o.key === value);
    if (!opt) return { session, screen: render(spec, session, ctx, "Invalid choice.") };
    const data = def.save ? { ...session.data, [def.save]: opt.label } : session.data;
    const next = enter(spec, opt.next || def.next || "", data, ctx);
    return finish(spec, next, ctx);
  }

  return { session, screen: render(spec, session, ctx) };
}

function finish(spec: UssdSpec, session: UssdSession, ctx: UssdContext): UssdResult {
  const def = spec.screens[session.screen]!;
  return { session, screen: render(spec, session, ctx), emit: emitFor(def, session.data, ctx) };
}
