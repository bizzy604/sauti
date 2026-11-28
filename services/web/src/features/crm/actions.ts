"use client";
/** CRM mutations (`POST /issues`, `PATCH /issues/{id}`, `POST /issues/{id}/resolve`, `POST /agencies`) on the mock store. */
import { useSyncExternalStore } from "react";
import { AGENCIES, CAT_META, MOCK_NOW, type Consent, type IssueCat, type IssueStatus } from "@/mocks/fixtures";
import { getState, setState } from "@/mocks/store";
import { nextIssueId, statusLabel, type CrmIssue } from "./model";

type Entry = CrmIssue["timeline"][number];
const entry = (dot: string, title: string, detail: string): Entry => ({ dot, title, detail, when: "just now" });

function patch(id: string, fn: (i: CrmIssue) => Partial<CrmIssue>, e?: Entry) {
  setState((s) => ({
    issues: (s.issues as CrmIssue[]).map((i) => (i.id === id ? { ...i, ...fn(i), timeline: e ? [e, ...i.timeline] : i.timeline } : i)),
  }));
}

export function moveIssue(id: string, status: Exclude<IssueStatus, "RESOLVED">) {
  const cur = getState().issues.find((i) => i.id === id);
  if (!cur || cur.status === status) return;
  patch(id, () => ({ status }), entry("#C98A2E", `Moved to ${statusLabel(status).toLowerCase()}`, `From ${statusLabel(cur.status).toLowerCase()}.`));
}

export function assignIssue(id: string, assignee: string) {
  patch(id, () => ({ assignee }), entry("#2A6F9E", `Assigned to ${assignee}`, assignee === "Unassigned" ? "Assignment cleared." : "Action team is handling the request."));
}

export function setPriority(id: string, priority: CrmIssue["priority"]) {
  patch(id, () => ({ priority }), entry("#857C6B", `Priority set to ${priority.toLowerCase()}`, ""));
}

/** Resolve; `notify` only when the constituent is OPTED_IN and the caller holds crm.resolve_notify (UI enforces both). */
export function resolveIssue(id: string, notify: boolean) {
  const cur = getState().issues.find((i) => i.id === id);
  if (!cur) return;
  const sent = notify && cur.consent === "OPTED_IN";
  patch(id, () => ({ status: "RESOLVED", age: "closed", notified: sent }),
    sent ? entry("#0E5A3B", "Resolved, SMS sent", "Resolution SMS sent to the opted-in constituent.")
      : entry("#0E5A3B", cur.consent === "OPTED_IN" ? "Resolved, no SMS" : "Resolved, no SMS (not opted in)", cur.consent === "OPTED_IN" ? "Closed without a resolution SMS." : "Constituent has not agreed to SMS, so none was sent."));
}

export interface NewIssue { cat: IssueCat; title: string; reporter: string; phone: string | null; ward: string; priority: CrmIssue["priority"]; consent: Consent; status: Exclude<IssueStatus, "RESOLVED"> }

export function logIssue(f: NewIssue): CrmIssue {
  const issues = getState().issues as CrmIssue[];
  const issue: CrmIssue = {
    id: nextIssueId(issues), cat: f.cat, title: f.title.trim(), ward: f.ward, status: f.status, priority: f.priority,
    assignee: "Unassigned", reporter: f.reporter.trim(), reporterPhone: f.phone ?? "", consent: f.consent,
    logged: MOCK_NOW.toISOString().slice(0, 10), openFor: "0 days", age: "just now",
    timeline: [entry("#857C6B", "Issue logged", `"${f.title.trim()}" · ${CAT_META[f.cat].label}${f.consent === "OPTED_IN" ? " · agreed to SMS updates" : " · no SMS consent"}`)],
  };
  setState((s) => ({ issues: [issue, ...s.issues] }));
  return issue;
}

/* Agencies (GET/POST /agencies) — not in the shared store, so a tiny feature-local store. */
let agencies = [...AGENCIES];
const subs = new Set<() => void>();
export function addAgency(name: string) {
  const n = name.trim();
  if (!n || agencies.includes(n)) return;
  agencies = [...agencies, n];
  subs.forEach((f) => f());
}
export function useAgencies() {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => agencies, () => agencies);
}
