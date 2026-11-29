/**
 * Notifications centre (F-21, 03 §10 gap; analog: Live Field Feed rows). Items are DERIVED from the active
 * workspace's data and the role, so they can never show another tenant's events or something the role
 * may not see. In production the api pushes these (SSE `notifications`); the shape here is the contract.
 */
import type { Capability } from "@sauti/rbac";
import type { State } from "@/mocks/store";

export type NotifKind = "incident" | "broadcast" | "payment" | "erasure" | "import" | "issue" | "balance";

export interface Notif {
  /** stable per event AND state, so a state change (e.g. incident escalated) notifies again */
  id: string;
  kind: NotifKind;
  dot: string;
  title: string;
  detail: string;
  at: string;
  /** path relative to /w/{ws} */
  href: string;
}

export interface NotifContext {
  can: (cap: Capability) => boolean;
  /** account role holds billing.manage (top-up path) */
  canBilling: boolean;
  office: boolean;
  now: Date;
}

type Source = Pick<State, "incidents" | "broadcasts" | "unmatched" | "erasureRequests" | "contacts" | "issues" | "walletCents">;

const DAY = 86_400_000;
const kes = (cents: number) => "KES " + Math.round(cents / 100).toLocaleString("en-KE");

/** "19h 00m left" / "overdue 2h 10m" on a 24 h erasure deadline (R-6). */
export function deadlineLabel(receivedAt: string, now: Date): string {
  const left = Date.parse(receivedAt) + DAY - now.getTime();
  const a = Math.abs(left);
  const t = `${Math.floor(a / 3_600_000)}h ${String(Math.floor((a % 3_600_000) / 60_000)).padStart(2, "0")}m`;
  return left >= 0 ? `${t} left` : `overdue ${t}`;
}

/** SMS spend of the last 30 days from the broadcasts the store holds (the api returns this from billing). */
export function spend30d(broadcasts: Source["broadcasts"], now: Date): number {
  return broadcasts.filter((b) => b.status !== "CANCELLED" && b.status !== "SCHEDULED" && now.getTime() - Date.parse(b.at) <= 30 * DAY).reduce((t, b) => t + b.costCents, 0);
}

export function deriveNotifications(s: Source, ctx: NotifContext): Notif[] {
  const out: Notif[] = [];
  const nowIso = ctx.now.toISOString();

  if (ctx.can("fieldops.read")) {
    for (const i of s.incidents) {
      if (i.status === "CLOSED") continue;
      out.push({
        id: `incident:${i.id}:${i.status}`, kind: "incident", dot: i.status === "OPEN" ? "#A23A2E" : "#C98A2E",
        title: `${i.status === "OPEN" ? "New incident" : i.status === "ESCALATED" ? "Incident escalated" : "Incident acknowledged"}: ${i.title}`,
        detail: `${i.agent} · ${i.ward} · ${i.severity.toLowerCase()} severity`, at: i.at, href: `/field-ops?incident=${i.id}`,
      });
    }
  }

  if (ctx.can("messages.read")) {
    for (const b of s.broadcasts) {
      const status = b.status ?? "SENT";
      if (status === "SCHEDULED") {
        out.push({ id: `broadcast:${b.id}:SCHEDULED`, kind: "broadcast", dot: "#C98A2E", title: `Broadcast scheduled: ${b.title}`, detail: `${b.sent.toLocaleString("en-KE")} recipients${b.scheduledFor ? ` · ${new Date(b.scheduledFor).toLocaleString("en-KE", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })} EAT` : ""}`, at: b.at, href: `/messages/${b.id}` });
      } else if (status === "SENT" && ctx.now.getTime() - Date.parse(b.at) <= 3 * DAY) {
        out.push({ id: `broadcast:${b.id}:SENT`, kind: "broadcast", dot: "#0E5A3B", title: `Broadcast delivered: ${b.title}`, detail: `${b.sent.toLocaleString("en-KE")} sent · ${b.rate} delivered`, at: b.at, href: `/messages/${b.id}` });
      }
    }
  }

  if (ctx.can("donors.reconcile") && s.unmatched.length) {
    const total = s.unmatched.reduce((t, p) => t + p.amountCents, 0);
    out.push({ id: `payment:unmatched:${s.unmatched.map((p) => p.id).join(",")}`, kind: "payment", dot: "#6B4FA0", title: `${s.unmatched.length} unmatched M-Pesa payment${s.unmatched.length === 1 ? "" : "s"}`, detail: `${kes(total)} waiting to be matched to donors`, at: nowIso, href: "/donors" });
  }

  if (ctx.can("compliance.erasure_queue")) {
    for (const r of s.erasureRequests) {
      if (r.status !== "PENDING") continue;
      out.push({ id: `erasure:${r.id}`, kind: "erasure", dot: "#A23A2E", title: `Erasure request: ${r.requester}`, detail: `Due within 24 h · ${deadlineLabel(r.receivedAt, ctx.now)}`, at: r.receivedAt, href: "/settings/compliance" });
    }
  }

  if (!ctx.office && ctx.can("supporters.read")) {
    const today = nowIso.slice(0, 10);
    const imported = s.contacts.filter((c) => !c.deletedAt && c.source === "IMPORT" && c.consent === "PENDING" && c.date === today);
    if (imported.length) {
      out.push({ id: `import:${today}:${imported.length}`, kind: "import", dot: "#C98A2E", title: `${imported.length} imported contact${imported.length === 1 ? "" : "s"} awaiting opt-in`, detail: "Double opt-in SMS queued · they become messageable after replying YES", at: nowIso, href: "/supporters?consent=PENDING" });
    }
  }

  if (ctx.office && ctx.can("crm.read")) {
    for (const i of s.issues) {
      if (i.status !== "NEW") continue;
      out.push({ id: `issue:${i.id}:NEW`, kind: "issue", dot: "#2A6F9E", title: `New issue #${i.id}: ${i.title}`, detail: `${i.ward} · ${i.priority.toLowerCase()} priority · unassigned`, at: `${i.logged}T09:00:00+03:00`, href: `/crm?issue=${i.id}` });
    }
  }

  if (ctx.canBilling || ctx.can("messages.send")) {
    const used = spend30d(s.broadcasts, ctx.now);
    const low = s.walletCents === 0 || (used > 0 && s.walletCents < used * 0.1);
    if (low) {
      out.push({ id: `balance:${s.walletCents === 0 ? "empty" : "low"}`, kind: "balance", dot: s.walletCents === 0 ? "#A23A2E" : "#C98A2E", title: s.walletCents === 0 ? "SMS balance is empty" : "SMS balance is low", detail: `${kes(s.walletCents)} left${used ? ` · ${kes(used)} used in the last 30 days` : ""}${ctx.canBilling ? " · top up via M-Pesa" : " · ask the account owner to top up"}`, at: nowIso, href: "/settings/messaging" });
    }
  }

  return out.sort((a, b) => b.at.localeCompare(a.at));
}
