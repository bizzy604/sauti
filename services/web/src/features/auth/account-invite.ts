"use client";
/**
 * Accepting an ACCOUNT invite sent by Sauti staff from the admin console (F-20). Mirrors
 * `POST /v1/invites/{token}/accept` (02 §7.3): the invitee becomes ACCOUNT_OWNER of the provisioned account,
 * which starts with zero workspaces and the opening SMS credit staff loaded (06: wallet per account).
 */
import { decodeInvite, type AccountInvite, type InviteCheck } from "@sauti/provisioning";
import type { Account } from "@/mocks/fixtures";
import { getState, setAccountWallet, setState } from "@/mocks/store";
import { now } from "@/lib/format";

/** Account invites start with "sv1."; anything else is a workspace-member invite. */
export const isAccountInviteToken = (token: string) => token.startsWith("sv1.");

/** In mock mode the web app cannot see the console's revocations (separate apps, no backend). */
export function checkAccountInvite(token: string): InviteCheck {
  return decodeInvite(token, now());
}

/** Idempotent: accepting twice (double click, back button) never creates two accounts or re-credits. */
export function acceptAccountInvite(invite: AccountInvite): Account {
  const existing = getState().accounts.find((a) => a.id === invite.accountId);
  if (existing) return existing;
  const account: Account = { id: invite.accountId, name: invite.accountName, accountRole: "ACCOUNT_OWNER", plan: invite.plan, kind: invite.kind };
  setState((s) => ({ accounts: [...s.accounts, account] }));
  setAccountWallet(account.id, invite.openingCreditCents);
  return account;
}
