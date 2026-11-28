/**
 * @sauti/rbac — reads contracts/rbac/rbac.v1.json. Used by the web (nav/action/field gating)
 * and the api (guards + serialisers). Never copy the matrix by hand.
 */
import matrix from "../../../contracts/rbac/rbac.v1.json";

export type Role = "OWNER" | "MANAGER" | "FINANCE" | "COORDINATOR" | "VIEWER";
export type AccountRole = "ACCOUNT_OWNER" | "ACCOUNT_ADMIN";
export type Access = "full" | "redacted" | "aggregate";
export type Capability = keyof typeof matrix.capabilities;
export type AccountCapability = keyof typeof matrix.accountCapabilities;

const caps = matrix.capabilities as Record<string, Partial<Record<Role, Access>>>;
const accountCaps = matrix.accountCapabilities as Record<string, AccountRole[]>;

export const ROLES = matrix.roles as Role[];
export const CAPABILITIES = Object.keys(caps) as Capability[];

/** Access level for a role, or null when denied. */
export function access(role: Role | null | undefined, cap: Capability): Access | null {
  if (!role) return null;
  return caps[cap]?.[role] ?? null;
}

export function can(role: Role | null | undefined, cap: Capability): boolean {
  return access(role, cap) !== null;
}

export function canAccount(accountRole: AccountRole | null | undefined, cap: AccountCapability): boolean {
  return !!accountRole && (accountCaps[cap] ?? []).includes(accountRole);
}

export function label(cap: Capability): string {
  return (matrix.labels as Record<string, string>)[cap] ?? cap;
}

interface Redaction {
  resource: string;
  field: string;
  mode: "mask" | "omit";
  roles?: Role[];
  rolesWithout?: Capability;
  exceptOwn?: string;
}
const REDACTIONS = matrix.redactions as Redaction[];

/** Whether a field of a resource must be redacted for this role (and record). */
export function redactionFor(
  role: Role,
  resource: string,
  field: string,
  record?: Record<string, unknown>,
  callerId?: string,
): "mask" | "omit" | null {
  for (const r of REDACTIONS) {
    if (r.resource !== resource || r.field !== field) continue;
    const applies = r.roles ? r.roles.includes(role) : r.rolesWithout ? !can(role, r.rolesWithout) : false;
    if (!applies) continue;
    if (r.exceptOwn && record && callerId && record[r.exceptOwn] === callerId) continue;
    return r.mode;
  }
  return null;
}

/** Roles holding a capability, e.g. for the Donors header badge ("OWNER & FINANCE ONLY"). */
export function rolesWith(cap: Capability): Role[] {
  return ROLES.filter((r) => can(r, cap));
}
