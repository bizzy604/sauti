import { beforeEach, describe, expect, it } from "vitest";
import { activateWorkspace, getState, resetStore, setState } from "./store";
import { seedWorkspace } from "./workspace-seed";
import { WORKSPACES, type Workspace } from "./fixtures";

const ws = (slug: string) => WORKSPACES.find((w) => w.slug === slug)!;

describe("workspace isolation (D-03, 03 §6.3)", () => {
  beforeEach(() => resetStore());

  it("starts on the design dataset", () => {
    expect(getState().activeSlug).toBe("ekusi-senate-2027");
    expect(getState().contacts).toHaveLength(8);
    expect(getState().profile.supporters.total).toBe(12_400);
  });

  it("each fixture workspace has its own data", () => {
    activateWorkspace("nasike-kalokol-mca");
    const s = getState();
    expect(s.contacts.every((c) => c.ward === "Kalokol")).toBe(true);
    expect(s.profile.supporters.total).toBe(2_180);
    expect(s.profile.wardOptedIn).toEqual({ Kalokol: 1_904 });
    expect(s.members.find((m) => m.id === "usr_akiru")!.role).toBe("MANAGER");
    activateWorkspace("office-ekusi-lore");
    expect(getState().issues.length).toBeGreaterThan(0);
    expect(getState().contacts).toHaveLength(0);
    expect(getState().donations).toHaveLength(0);
  });

  it("a write in one workspace never shows in another, and survives switching back", () => {
    setState((s) => ({ contacts: [...s.contacts, { ...s.contacts[0]!, id: "ctc_new", first: "Only", last: "Ekusi" }] }));
    activateWorkspace("nasike-kalokol-mca");
    expect(getState().contacts.some((c) => c.id === "ctc_new")).toBe(false);
    setState((s) => ({ walletCents: s.walletCents - 100 }));
    activateWorkspace("ekusi-senate-2027");
    expect(getState().contacts.some((c) => c.id === "ctc_new")).toBe(true);
    activateWorkspace("nasike-kalokol-mca");
    expect(getState().walletCents).toBe(250_000 - 100);
  });

  it("activation is idempotent and ignores unknown slugs", () => {
    expect(activateWorkspace("ekusi-senate-2027")).toBe(false);
    expect(activateWorkspace("does-not-exist")).toBe(false);
    expect(getState().activeSlug).toBe("ekusi-senate-2027");
  });

  it("a new workspace starts empty (onboarding) with zeroed ward metrics", () => {
    const fresh: Workspace = { ...ws("ekusi-senate-2027"), id: "ws_new", slug: "ekusi-governor-2027", name: "Ekusi Lore — Governor 2027", position: "GOVERNOR" };
    setState((s) => ({ workspaces: [...s.workspaces, fresh] }));
    activateWorkspace("ekusi-governor-2027");
    const s = getState();
    expect(s.profile.empty).toBe(true);
    expect([s.contacts, s.agents, s.events, s.donations, s.broadcasts]).toEqual([[], [], [], [], []]);
    expect(s.profile.wards.every((w) => w.contacts === 0 && w.coverage === 0)).toBe(true);
    expect(s.members).toHaveLength(1);
  });

  it("resuming from an archive carries supporters over as PENDING and drops REVOKED", () => {
    const resumed: Workspace = { ...ws("ekusi-senate-2027"), id: "ws_res", slug: "resumed-2027", name: "Resumed 2027", resumedFrom: "turkana-caucus" };
    setState((s) => ({ workspaces: [...s.workspaces, resumed] }));
    activateWorkspace("resumed-2027");
    const archived = seedWorkspace(ws("turkana-caucus"));
    const carried = getState().contacts;
    expect(carried.length).toBe(archived.contacts.filter((c) => c.consent !== "REVOKED").length);
    expect(carried.every((c) => c.consent === "PENDING")).toBe(true);
  });

  it("seeds are deterministic", () => {
    for (const w of WORKSPACES) expect(seedWorkspace(w)).toEqual(seedWorkspace(w));
  });
});
