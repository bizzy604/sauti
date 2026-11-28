/**
 * WhatsApp field-bot flow (03 §9.4, 01 F-05): list message for log type, typed number for contacts
 * reached (no bucket buttons), sentiment buttons, share location (sandbox: the agent's ward centroid),
 * optional note, confirmation. Pure reducer; the chat transcript is derived from state.
 */
export type WaLogType = "Canvassing" | "Rally" | "Incident" | "Other";
export const WA_LOG_TYPES: WaLogType[] = ["Canvassing", "Rally", "Incident", "Other"];
export const WA_INCIDENT_KINDS = ["Violence", "Access blocked", "Supplies", "Other"] as const;
export const WA_SENTIMENTS = ["Positive", "Neutral", "Negative"] as const;

export type WaStep = "type" | "count" | "sentiment" | "kind" | "location" | "note" | "done";
export interface WaState {
  step: WaStep;
  type?: WaLogType; count?: number; sentiment?: string; incidentKind?: string; ward?: string; note?: string;
  /** last validation message from the bot (bad number) */
  error?: string;
}
export const WA_INITIAL: WaState = { step: "type" };

export type WaAction = { kind: "reply"; value: string } | { kind: "text"; value: string } | { kind: "reset" };
export interface WaCtx { ward: string }

export function waReduce(s: WaState, a: WaAction, ctx: WaCtx): WaState {
  if (a.kind === "reset") return WA_INITIAL;
  const v = a.value.trim();
  switch (s.step) {
    case "type": {
      const t = WA_LOG_TYPES.find((x) => x.toLowerCase() === v.toLowerCase());
      if (!t) return { ...s, error: "Please pick one of the options." };
      if (t === "Incident") return { step: "kind", type: t };
      if (t === "Other") return { step: "location", type: t };
      return { step: "count", type: t };
    }
    case "count": {
      if (!/^\d{1,6}$/.test(v)) return { ...s, error: "Please type a number, e.g. 42." };
      return { ...s, step: "sentiment", count: Number(v), error: undefined };
    }
    case "sentiment": {
      const m = WA_SENTIMENTS.find((x) => v.toLowerCase().includes(x.toLowerCase()));
      if (!m) return { ...s, error: "Please tap a mood button." };
      return { ...s, step: "location", sentiment: m, error: undefined };
    }
    case "kind": {
      const k = WA_INCIDENT_KINDS.find((x) => x.toLowerCase() === v.toLowerCase());
      if (!k) return { ...s, error: "Please pick the incident type." };
      return { ...s, step: "location", incidentKind: k, error: undefined };
    }
    case "location": {
      if (a.kind !== "reply" || v !== "location") return { ...s, error: "Tap 📍 Share location so we can set your ward." };
      return { ...s, step: "note", ward: ctx.ward, error: undefined };
    }
    case "note":
      return { ...s, step: "done", note: v.toLowerCase() === "skip" ? undefined : v, error: undefined };
    case "done":
      return WA_INITIAL;
  }
}

export interface WaBubble { from: "bot" | "me"; text: string }

export function waTranscript(s: WaState): WaBubble[] {
  const out: WaBubble[] = [{ from: "bot", text: "Habari! I'm the Sauti field bot. What are you logging today?" }];
  if (!s.type) return withError(out, s);
  out.push({ from: "me", text: s.type });
  if (s.type === "Canvassing" || s.type === "Rally") {
    out.push({ from: "bot", text: s.type === "Rally" ? "Got it. What was the headcount? Type a number." : "Got it. How many people did you reach? Type a number." });
    if (s.count === undefined) return withError(out, s);
    out.push({ from: "me", text: String(s.count) });
    out.push({ from: "bot", text: "And the mood on the ground?" });
    if (!s.sentiment) return withError(out, s);
    out.push({ from: "me", text: s.sentiment });
  }
  if (s.type === "Incident") {
    out.push({ from: "bot", text: "Sorry to hear that. What kind of incident?" });
    if (!s.incidentKind) return withError(out, s);
    out.push({ from: "me", text: s.incidentKind });
  }
  out.push({ from: "bot", text: "Please share your location so I can set the ward." });
  if (!s.ward) return withError(out, s);
  out.push({ from: "me", text: `📍 Location shared · ${s.ward} ward` });
  out.push({ from: "bot", text: "Add a short note? Type it, or tap Skip." });
  if (s.step === "note") return withError(out, s);
  out.push({ from: "me", text: s.note ?? "Skip" });
  out.push({ from: "bot", text: confirmation(s) });
  return out;
}

function withError(out: WaBubble[], s: WaState) {
  if (s.error) out.push({ from: "bot", text: s.error });
  return out;
}

export function confirmation(s: WaState): string {
  const what = s.type === "Incident" ? `Incident (${s.incidentKind}) reported` : s.type === "Other" ? "Other report logged" : `Logged: ${s.type}, ${s.count} ${s.type === "Rally" ? "attended" : "reached"}, ${s.sentiment}`;
  return `✓ ${what}. Ward auto-set to ${s.ward} from your GPS. Asante!`;
}

export function waReplies(s: WaState): { label: string; value: string }[] {
  switch (s.step) {
    case "type": return [{ label: "📋 Canvassing", value: "Canvassing" }, { label: "🎤 Rally", value: "Rally" }, { label: "⚠ Incident", value: "Incident" }, { label: "📝 Other", value: "Other" }];
    case "sentiment": return [{ label: "😀 Positive", value: "Positive" }, { label: "😐 Neutral", value: "Neutral" }, { label: "☹ Negative", value: "Negative" }];
    case "kind": return WA_INCIDENT_KINDS.map((k) => ({ label: k, value: k }));
    case "location": return [{ label: "📍 Share location", value: "location" }];
    case "note": return [{ label: "Skip", value: "skip" }];
    case "done": return [{ label: "Log another", value: "reset" }];
    default: return [];
  }
}

/** Whether the composer accepts typed text on this step. */
export const waExpectsText = (s: WaState) => s.step === "count" || s.step === "note";
