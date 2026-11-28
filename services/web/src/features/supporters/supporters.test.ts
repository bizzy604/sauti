import { describe, expect, it } from "vitest";
import { CONTACTS, MOCK_NOW, WARDS, type Contact } from "@/mocks/fixtures";
import { detectDelimiter, parseCsv, toCsv } from "./csv";
import { autoMap, dryRun, guessField, matchWard, SAMPLE_CSV, snakeTag } from "./importer";
import { consentCounts, filterContacts, needsEvidence, restorable, staffConsentOptions, type Filters } from "./model";

const WARD_NAMES = WARDS.map((w) => w.name);
const F0: Filters = { consent: "all", q: "", tag: "", ward: "", removed: false };

describe("csv parser", () => {
  it("detects comma, semicolon and tab", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\tc")).toBe("\t");
    expect(detectDelimiter("single")).toBe(",");
  });
  it("ignores delimiters inside quotes when detecting", () => {
    expect(detectDelimiter('"Name, full";Phone;Ward')).toBe(";");
  });
  it("parses quoted fields, doubled quotes, embedded newlines, CRLF and BOM", () => {
    const p = parseCsv('﻿Name,Notes\r\n"Lokol, Akiru","said ""yes""\nat baraza"\r\n\r\nEkal,x');
    expect(p.headers).toEqual(["Name", "Notes"]);
    expect(p.rows).toEqual([["Lokol, Akiru", 'said "yes"\nat baraza'], ["Ekal", "x"]]);
  });
  it("round-trips through toCsv", () => {
    const rows = [["a,b", 'q"t'], ["plain", ""]];
    expect(parseCsv(toCsv(["h1", "h2"], rows)).rows).toEqual(rows);
  });
});

describe("import mapping", () => {
  it("guesses the prototype's columns", () => {
    expect(autoMap(["Full Name", "Mobile", "Location", "Notes"])).toEqual(["full_name", "phone", "ward", "tags"]);
    expect(guessField("Surname")).toBe("last_name");
    expect(guessField("Favourite colour")).toBe("ignore");
  });
  it("fuzzy-matches wards to IEBC units", () => {
    expect(matchWard("Kalokol Central", WARD_NAMES)).toBe("Kalokol");
    expect(matchWard("kangatotha", WARD_NAMES)).toBe("Kang'atotha");
    expect(matchWard("Lodwar", WARD_NAMES)).toBe("Lodwar Township");
    expect(matchWard("Turkwell", WARD_NAMES)).toBe("Turkwel");
    expect(matchWard("Nairobi West", WARD_NAMES)).toBeNull();
    expect(matchWard("", WARD_NAMES)).toBeNull();
  });
  it("snake-cases tags", () => {
    expect(snakeTag(" Women Leader ")).toBe("women_leader");
    expect(snakeTag("Élder!!")).toBe("elder");
    expect(snakeTag("!!!")).toBe("");
  });
});

describe("dry run on the sample file", () => {
  const p = parseCsv(SAMPLE_CSV);
  const r = dryRun(p.rows, autoMap(p.headers), CONTACTS, WARD_NAMES);
  it("splits valid / duplicate / invalid", () => {
    expect(p.rows).toHaveLength(14);
    expect(r.valid).toHaveLength(10);
    expect(r.duplicates.map((d) => d.reason).sort()).toEqual(["duplicate_existing", "duplicate_in_file"]);
    expect(r.invalid.map((d) => d.reason).sort()).toEqual(["invalid_phone", "previously_revoked"]);
  });
  it("normalises phones to E.164 and splits names", () => {
    expect(r.valid[0]).toMatchObject({ first: "Lokiru", last: "Ekal", phone: "+254712887220", ward: "Kalokol", tags: ["youth", "activist"] });
  });
  it("lists unmatched wards and applies overrides", () => {
    expect(r.unmatchedWards).toEqual({ "Nairobi West": 1 });
    const r2 = dryRun(p.rows, autoMap(p.headers), CONTACTS, WARD_NAMES, { "Nairobi West": "Kakuma" });
    expect(r2.valid.find((v) => v.first === "Aule")!.ward).toBe("Kakuma");
  });
  it("rejects every row when no column is mapped to phone", () => {
    const r3 = dryRun(p.rows, p.headers.map(() => "ignore" as const), CONTACTS, WARD_NAMES);
    expect(r3.valid).toHaveLength(0);
    expect(r3.invalid).toHaveLength(14);
  });
});

describe("list model", () => {
  it("filters by consent, tag, ward and search (name or local phone)", () => {
    expect(filterContacts(CONTACTS, { ...F0, consent: "PENDING" }).map((c) => c.first)).toEqual(["Nakwawi", "Grace"]);
    expect(filterContacts(CONTACTS, { ...F0, tag: "youth" })).toHaveLength(2);
    expect(filterContacts(CONTACTS, { ...F0, ward: "Kalokol" })).toHaveLength(2);
    expect(filterContacts(CONTACTS, { ...F0, q: "ekom" })[0]!.first).toBe("Mary");
    expect(filterContacts(CONTACTS, { ...F0, q: "0712 004" })[0]!.first).toBe("Akiru");
  });
  it("separates removed contacts", () => {
    const list: Contact[] = CONTACTS.map((c, i) => (i === 0 ? { ...c, deletedAt: MOCK_NOW.toISOString() } : c));
    expect(filterContacts(list, F0)).toHaveLength(7);
    expect(filterContacts(list, { ...F0, removed: true })).toHaveLength(1);
  });
  it("chip counts sum to the active total", () => {
    const c = consentCounts(CONTACTS, F0);
    expect(c).toEqual({ all: 8, OPTED_IN: 5, PENDING: 2, OPTED_OUT: 0, REVOKED: 1 });
  });
  it("restore window is 30 days", () => {
    const at = (d: number) => ({ ...CONTACTS[0]!, deletedAt: new Date(MOCK_NOW.getTime() - d * 86_400_000).toISOString() });
    expect(restorable(at(29), MOCK_NOW)).toBe(true);
    expect(restorable(at(31), MOCK_NOW)).toBe(false);
  });
});

describe("staff consent transitions (04 §3.2)", () => {
  it("create offers in-person opt-in or opt-in SMS", () => expect(staffConsentOptions(null)).toEqual(["OPTED_IN", "PENDING"]));
  it("never lets staff move a contact out of REVOKED", () => expect(staffConsentOptions("REVOKED")).toEqual([]));
  it("never re-asks an opted-out contact (no PENDING)", () => expect(staffConsentOptions("OPTED_OUT")).not.toContain("PENDING"));
  it("opted-in can only be withdrawn as REVOKED", () => expect(staffConsentOptions("OPTED_IN")).toEqual(["OPTED_IN", "REVOKED"]));
  it("evidence is required to opt in or record withdrawal", () => {
    expect(needsEvidence(null, "OPTED_IN")).toBe(true);
    expect(needsEvidence("OPTED_IN", "REVOKED")).toBe(true);
    expect(needsEvidence(null, "PENDING")).toBe(false);
    expect(needsEvidence("OPTED_IN", "OPTED_IN")).toBe(false);
  });
});
