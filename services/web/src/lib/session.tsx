"use client";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { access, can, canAccount, type AccountCapability, type Capability, type Role } from "@sauti/rbac";
import { ACCOUNTS, CURRENT_USER, WORKSPACES, type Workspace } from "@/mocks/fixtures";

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
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [previewRole, setPreviewRole] = useState<Role | null>(null);
  const value = useMemo<Session>(() => {
    const workspace = WORKSPACES.find((w) => w.slug === slug) ?? WORKSPACES[0]!;
    const role = previewRole ?? workspace.role;
    const accountRole = ACCOUNTS.find((a) => a.id === workspace.accountId)?.accountRole ?? null;
    return {
      user: CURRENT_USER, workspace, role, accountRole,
      readOnly: workspace.status === "ARCHIVED",
      can: (c) => can(role, c) && !(workspace.status === "ARCHIVED" && /write|send|log|erase|escalate|reconcile|manage|resolve/.test(c)),
      access: (c) => access(role, c),
      canAccount: (c) => canAccount(accountRole, c),
      setPreviewRole, previewRole,
    };
  }, [slug, previewRole]);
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
