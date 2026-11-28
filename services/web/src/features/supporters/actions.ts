"use client";
/**
 * Mutations for Supporters (campaign, store.contacts) and Constituents (office casework list).
 * Function boundaries mirror 04 §5 (`POST /contacts`, `PATCH /contacts/{id}`, `DELETE`, `/restore`,
 * `/erase`, `/contacts/bulk`, imports) so the swap to the real client stays mechanical.
 */
import { useSyncExternalStore } from "react";
import { ISSUES, MOCK_NOW, type Activity, type Consent, type Contact } from "@/mocks/fixtures";
import { getState, setState, uid, useStore } from "@/mocks/store";
import type { ImportRow } from "./importer";

export type Mode = "supporters" | "constituents";

/** A list of contacts plus how to read/write it. */
export interface ContactSource {
  get: () => Contact[];
  set: (fn: (cs: Contact[]) => Contact[]) => void;
  use: () => Contact[];
}

const supporterSource: ContactSource = {
  get: () => getState().contacts,
  set: (fn) => setState((s) => ({ contacts: fn(s.contacts) })),
  use: () => useStore((s) => s.contacts),
};

/* Office casework constituents: derived once from CRM issue reporters (casework consent is its own purpose, 02 §6.4). */
let constituents: Contact[] = (() => {
  const byPhone = new Map<string, Contact>();
  for (const i of ISSUES) {
    const prior = byPhone.get(i.reporterPhone);
    const act: Activity = { dot: i.status === "RESOLVED" ? "#0E5A3B" : "#2A6F9E", text: `Reported #${i.id} · ${i.title}`, when: i.logged };
    if (prior) { prior.activity.push(act); continue; }
    const [first = "", ...rest] = i.reporter.split(" ");
    byPhone.set(i.reporterPhone, {
      id: "cst_" + i.id, first, last: rest.join(" "), phone: i.reporterPhone, ward: i.ward, consent: i.consent,
      channel: "IN_PERSON", date: i.logged, source: "CRM", tags: [i.cat.toLowerCase()], tagline: `casework · ${i.cat.toLowerCase()}`, activity: [act],
    });
  }
  return [...byPhone.values()];
})();
const cListeners = new Set<() => void>();
const constituentSource: ContactSource = {
  get: () => constituents,
  set: (fn) => { constituents = fn(constituents); cListeners.forEach((l) => l()); },
  use: () => useSyncExternalStore((cb) => { cListeners.add(cb); return () => cListeners.delete(cb); }, () => constituents, () => constituents),
};

export const sourceFor = (mode: Mode) => (mode === "constituents" ? constituentSource : supporterSource);

const nowIso = () => MOCK_NOW.toISOString();
const today = () => nowIso().slice(0, 10);
const act = (dot: string, text: string): Activity => ({ dot, text, when: "just now" });

export interface ContactDraft { first: string; last: string; phone: string; ward: string; consent: Consent; evidence: string }

export function createContact(src: ContactSource, d: ContactDraft, mode: Mode): Contact {
  const c: Contact = {
    id: uid(mode === "constituents" ? "cst" : "ctc"), first: d.first.trim(), last: d.last.trim(), phone: d.phone, ward: d.ward, consent: d.consent,
    channel: d.consent === "OPTED_IN" ? "IN_PERSON" : "SMS", date: today(), source: mode === "constituents" ? "CRM" : "MANUAL",
    tags: ["new"], tagline: mode === "constituents" ? "new constituent" : "new contact",
    activity: [
      ...(d.consent === "OPTED_IN" ? [act("#0E5A3B", `Consent recorded in person · "${d.evidence.trim()}"`)] : []),
      ...(d.consent === "PENDING" && mode === "supporters" ? [act("#C98A2E", "Double opt-in SMS queued · awaiting YES")] : []),
      act("#857C6B", "Contact added manually"),
    ],
  };
  src.set((cs) => [c, ...cs]);
  return c;
}

export function updateContact(src: ContactSource, id: string, d: ContactDraft) {
  src.set((cs) => cs.map((c) => {
    if (c.id !== id) return c;
    const consentChanged = c.consent !== d.consent;
    const extra: Activity[] = [];
    if (consentChanged) {
      const ev = d.evidence.trim() ? ` · "${d.evidence.trim()}"` : "";
      extra.push(d.consent === "REVOKED" ? act("#A23A2E", `Withdrawal recorded by staff${ev}`) : d.consent === "OPTED_IN" ? act("#0E5A3B", `Consent recorded in person${ev}`) : act("#857C6B", `Consent set to ${d.consent.replace("_", " ").toLowerCase()}`));
    }
    return {
      ...c, first: d.first.trim(), last: d.last.trim(), phone: d.phone, ward: d.ward, consent: d.consent,
      ...(consentChanged ? { channel: d.consent === "OPTED_IN" ? "IN_PERSON" : c.channel, date: today() } : {}),
      activity: [...extra, act("#857C6B", "Details edited"), ...c.activity],
    };
  }));
}

export function removeContacts(src: ContactSource, ids: string[]) {
  const set = new Set(ids);
  src.set((cs) => cs.map((c) => (set.has(c.id) ? { ...c, deletedAt: nowIso() } : c)));
}

export function restoreContacts(src: ContactSource, ids: string[]) {
  const set = new Set(ids);
  src.set((cs) => cs.map((c) => (set.has(c.id) ? { ...c, deletedAt: undefined, activity: [act("#0E5A3B", "Restored from recently removed"), ...c.activity] } : c)));
}

/** DPA erasure request (D-02): the record leaves the list now; the erasure job completes within 24 h. */
export function eraseContacts(src: ContactSource, ids: string[]) {
  const set = new Set(ids);
  const gone = src.get().filter((c) => set.has(c.id));
  src.set((cs) => cs.filter((c) => !set.has(c.id)));
  setState((s) => ({
    erasureRequests: [
      ...gone.map((c) => ({ id: uid("er"), requester: `${c.first} ${c.last}`.trim(), phone: c.phone, receivedAt: nowIso(), status: "PENDING" as const })),
      ...s.erasureRequests,
    ],
  }));
}

export function tagContacts(src: ContactSource, ids: string[], tag: string) {
  const set = new Set(ids);
  src.set((cs) => cs.map((c) => (set.has(c.id) && !c.tags.includes(tag) ? { ...c, tags: [...c.tags, tag], activity: [act("#C98A2E", `Added to segment: ${tag}`), ...c.activity] } : c)));
}

export function untagContact(src: ContactSource, id: string, tag: string) {
  src.set((cs) => cs.map((c) => (c.id === id ? { ...c, tags: c.tags.filter((t) => t !== tag) } : c)));
}

/** Imported contacts always start PENDING (R-1); campaign imports queue one double-opt-in SMS. */
export function importContacts(src: ContactSource, rows: ImportRow[], mode: Mode, fileName: string): number {
  const added: Contact[] = rows.map((r) => ({
    id: uid(mode === "constituents" ? "cst" : "ctc"), first: r.first || "Unknown", last: r.last, phone: r.phone, ward: r.ward, consent: "PENDING",
    channel: "SMS", date: today(), source: "IMPORT", tags: r.tags.length ? r.tags : ["imported"], tagline: r.tags.join(" · ") || "imported",
    activity: [
      ...(mode === "supporters" ? [act("#C98A2E", "Double opt-in SMS queued · awaiting YES")] : []),
      act("#857C6B", `Imported from ${fileName}`),
    ],
  }));
  src.set((cs) => [...added, ...cs]);
  return added.length;
}
