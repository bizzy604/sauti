import { describe, expect, it } from "vitest";
import { can, type Capability, type Role } from "@sauti/rbac";
import { MOCK_NOW, WORKSPACES } from "@/mocks/fixtures";
import { seedWorkspace } from "@/mocks/workspace-seed";
import { deadlineLabel, deriveNotifications, spend30d, type NotifContext } from "./notifications";

const ws = (slug: string) => seedWorkspace(WORKSPACES.find((w) => w.slug === slug)!);
const ekusi = ws("ekusi-senate-2027");
const ctx = (role: Role, extra: Partial<NotifContext> = {}): NotifContext => ({ can: (c: Capability) => can(role, c), canBilling: role === "OWNER", office: false, now: MOCK_NOW, ...extra });
const kinds = (role: Role, s = ekusi, extra: Partial<NotifContext> = {}) => deriveNotifications(s, ctx(role, extra)).map((n) => n.kind);

describe("deriveNotifications (F-21)", () => {
  it("OWNER on the design dataset: incident, recent broadcast, payments, erasure; newest first", () => {
    const n = deriveNotifications(ekusi, ctx("OWNER"));
    expect(new Set(n.map((x) => x.kind))).toEqual(new Set(["incident", "broadcast", "payment", "erasure"]));
    for (let i = 1; i < n.length; i++) expect(n[i - 1]!.at >= n[i]!.at).toBe(true);
    expect(n.find((x) => x.kind === "incident")!.href).toBe("/field-ops?incident=inc1");
  });
  it("role scoping", () => {
    expect(kinds("VIEWER")).toEqual(expect.not.arrayContaining(["payment", "erasure"]));
    expect(kinds("VIEWER")).toContain("incident");
    expect(kinds("FINANCE")).toEqual(["payment"]);
    expect(kinds("COORDINATOR")).toEqual(expect.not.arrayContaining(["payment", "erasure", "balance"]));
    expect(kinds("MANAGER")).toContain("erasure");
  });
  it("closed incidents and old sent broadcasts are not notified", () => {
    const s = { ...ekusi, incidents: ekusi.incidents.map((i) => ({ ...i, status: "CLOSED" as const })) };
    expect(kinds("OWNER", s)).not.toContain("incident");
    expect(deriveNotifications(ekusi, ctx("OWNER")).filter((n) => n.kind === "broadcast")).toHaveLength(1); // 2d ago yes, 6d and 9d no
  });
  it("a state change gives a new id (re-notifies)", () => {
    const esc = { ...ekusi, incidents: ekusi.incidents.map((i) => ({ ...i, status: "ESCALATED" as const })) };
    const a = deriveNotifications(ekusi, ctx("OWNER")).find((n) => n.kind === "incident")!.id;
    const b = deriveNotifications(esc, ctx("OWNER")).find((n) => n.kind === "incident")!.id;
    expect(a).not.toBe(b);
  });
  it("scheduled broadcasts are listed", () => {
    const s = { ...ekusi, broadcasts: [{ id: "b9", title: "Rally reminder", at: MOCK_NOW.toISOString(), sent: 551, rate: "—", channel: "SMS", costCents: 22100, status: "SCHEDULED" as const, scheduledFor: "2026-07-02T07:00:00.000Z" }] };
    expect(deriveNotifications(s, ctx("OWNER"))[0]!.title).toBe("Broadcast scheduled: Rally reminder");
  });
  it("today's imports awaiting opt-in are grouped into one item", () => {
    const today = MOCK_NOW.toISOString().slice(0, 10);
    const imported = [1, 2, 3].map((i) => ({ ...ekusi.contacts[0]!, id: `imp${i}`, source: "IMPORT", consent: "PENDING" as const, date: today }));
    const n = deriveNotifications({ ...ekusi, contacts: [...imported, ...ekusi.contacts] }, ctx("OWNER")).find((x) => x.kind === "import")!;
    expect(n.title).toBe("3 imported contacts awaiting opt-in");
  });
  it("office: NEW issues for crm.read, no campaign items", () => {
    const office = ws("office-ekusi-lore");
    const n = deriveNotifications(office, ctx("OWNER", { office: true }));
    expect(n.filter((x) => x.kind === "issue").map((x) => x.href)).toEqual(expect.arrayContaining(["/crm?issue=1051", "/crm?issue=1050"]));
    expect(n.some((x) => x.kind === "import")).toBe(false);
  });
  it("low or empty SMS balance for billing/sending roles only", () => {
    const empty = { ...ekusi, walletCents: 0 };
    expect(deriveNotifications(empty, ctx("OWNER")).find((n) => n.kind === "balance")!.title).toBe("SMS balance is empty");
    expect(kinds("COORDINATOR", empty)).not.toContain("balance");
    const low = { ...ekusi, walletCents: Math.floor(spend30d(ekusi.broadcasts, MOCK_NOW) * 0.05) };
    expect(deriveNotifications(low, ctx("OWNER")).find((n) => n.kind === "balance")!.title).toBe("SMS balance is low");
    expect(kinds("OWNER")).not.toContain("balance");
  });
  it("erasure deadline label", () => {
    expect(deadlineLabel(new Date(MOCK_NOW.getTime() - 5 * 3_600_000).toISOString(), MOCK_NOW)).toBe("19h 00m left");
    expect(deadlineLabel(new Date(MOCK_NOW.getTime() - 25.5 * 3_600_000).toISOString(), MOCK_NOW)).toBe("overdue 1h 30m");
  });
});
