# services/admin: Sauti Platform Console (F-20)

Internal console for **Sauti staff** (`PLATFORM_ADMIN`). This is how candidates get onto Sauti: there is no public sign-up. Decision: D-19 (`docs/06-DECISIONS.md`); spec: `docs/03-FRONTEND.md` §9.12.

## Run

```
pnpm dev:admin          # from the repo root → http://localhost:3001
pnpm dev                # the candidate app → http://localhost:3000 (invite links open there)
```

Sign in with any `@sauti.co.ke` address, any password and any 6-digit code (`000000` is the scripted wrong code). Set `NEXT_PUBLIC_CANDIDATE_APP_URL` if the candidate app is not on `http://localhost:3000`.

## Onboard a candidate (end to end)

1. **Accounts → ＋ Provision account.** Name, kind, the seat they contest (suggests the plan), the owner's name and email or +254 mobile, opening SMS credit.
2. The success panel shows the **invite link** (sent by email or SMS in production). *Open invite as owner* opens it in the candidate app.
3. The owner sets a password, enrols 2FA (QR + recovery codes), and lands on `/start` for **their** account.
4. They run the Create Campaign wizard; the new workspace opens with the opening credit as SMS units and the onboarding checklist.
5. Back in the console, *Invites → Mark accepted* stands in for the api webhook and turns the account `ACTIVE`.

## What's here

| Area | Path | Notes |
|---|---|---|
| Accounts | `/accounts` | stat band, filters, search, provisioning wizard |
| Account detail | `/accounts/[id]` | overview (metadata + usage vs plan), invites, plan & limits, wallet, sender IDs, audit, suspend |
| Sender IDs | `/sender-ids` | cross-account registry, record CA decisions with the CA reference |
| Data requests | `/requests` | cross-tenant erasure queue, 24 h deadline |
| Access requests | `/access` | break-glass support access: read-only, time-boxed (30 min / 1 h / 4 h), ticket + reason, **four-eyes** (a second staff member approves; the requester can't), owner emailed on approval, live countdown, revoke early, auto-expiry. Request it from an account's header; per-account list in its *Support access* tab |
| Billing | `/billing` | manual monthly invoices: generate the month's drafts (idempotent, deterministic numbering), send (14-day terms), record payment (M-Pesa / EFT / cheque ref), overdue flag with a *Suspend* shortcut; per-account list in its *Billing* tab |
| Health | `/health` | gateways and queues |
| Audit log | `/audit` | every staff action, newest first |

## Code

- `src/lib/actions.ts`: every console mutation, each writes an audit entry. Stands in for `/v1/admin/...`. Tests: `src/lib/actions.test.ts`.
- `src/lib/access.ts` (break-glass rules) and `src/lib/billing.ts` (invoice rules): pure, tested in `access.test.ts` / `billing.test.ts`; `src/lib/support.ts` applies them to the store with audit entries.
- Dev-only **Acting as** switcher (sidebar footer) swaps between two staff identities so one reviewer can demo the four-eyes approval. Production uses the signed-in staff member.
- `src/mocks/`: fixtures (same frozen clock as the candidate app) and the in-process store.
- Shared with `services/web`: `@sauti/provisioning` (plans, invite contract), `@sauti/ui` (components), `packages/design-tokens/sauti.css` (tokens).

## Mock-mode limits

- The console and the candidate app share no backend: an invite reaches the candidate app through its link (the mock token carries the invite), but acceptance, revocation and wallet changes do not flow back automatically. The api closes this loop.
- State is in memory per tab and resets on reload.
