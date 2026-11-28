"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { access, can, canAccount, type AccountCapability, type Capability, type Role } from "@sauti/rbac";
import { maskPhone, formatDisplay } from "@sauti/phone-ke";
import { redactionFor } from "@sauti/rbac";
import { CURRENT_USER, type Workspace } from "@/mocks/fixtures";
import { activateWorkspace, notifyStore, useStore } from "@/mocks/store";

interface Session {
  user: typeof CURRENT_USER;
  workspace: Workspace;
  role: Role;
  accountRole: "ACCOUNT_OWNER" | "ACCOUNT_ADMIN" | null;
  readOnly: boolean;
  can: (cap: Capability) => boolean;
  access: (cap: Capability) => ReturnType<typeof access>;
  canAccount: (cap: AccountCapability) => boolean;
  /** dev-only role preview (replaces the prototype's "Demo as" switcher) */
  setPreviewRole: (r: Role | null) => void;
  previewRole: Role | null;
  /** Display a phone for a resource per the rbac redaction rules (the real API masks server-side). */
  phone: (e164: string, resource?: "Contact" | "Constituent" | "Agent") => string;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [previewRole, setPreviewRole] = useState<Role | null>(null);
  const workspaces = useStore((st) => st.workspaces);
  const accounts = useStore((st) => st.accounts);
  // Workspace isolation: load this workspace's data before any child reads the store (silent, idempotent),
  // then let every subscriber re-read after commit. A switch never shows the previous tenant's rows.
  activateWorkspace(slug, { silent: true });
  useEffect(() => { notifyStore(); }, [slug]);
  const value = useMemo<Session>(() => {
    const workspace = workspaces.find((w) => w.slug === slug) ?? workspaces[0]!;
    const role = previewRole ?? workspace.role;
    const accountRole = accounts.find((a) => a.id === workspace.accountId)?.accountRole ?? null;
    return {
      user: CURRENT_USER, workspace, role, accountRole,
      readOnly: workspace.status === "ARCHIVED",
      can: (c) => can(role, c) && !(workspace.status === "ARCHIVED" && /write|send|log|erase|escalate|reconcile|manage|resolve/.test(c)),
      access: (c) => access(role, c),
      canAccount: (c) => canAccount(accountRole, c),
      setPreviewRole, previewRole,
      phone: (e164, resource = "Contact") => (redactionFor(role, resource, "phone") === "mask" ? maskPhone(e164) : formatDisplay(e164)),
    };
  }, [slug, previewRole, workspaces, accounts]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside SessionProvider");
  return s;
}

export function Gate({ cap, children }: { cap: Capability; children: ReactNode }) {
  return useSession().can(cap) ? <>{children}</> : null;
}
