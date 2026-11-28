# Build status (handoff note)

Updated 2026-11-28 (evening). Read this first in a new session.

## Decisions taken by Amoni
- **D-03 resolved:** each campaign is an isolated workspace.
- **D-14/D-15 resolved: speed first.** In Amoni's words: "we do not have time, if we can do this before next week the better". This puts the project in compressed-delivery mode (06-DECISIONS.md, end of file):
  - typed in-process mocks instead of OpenAPI/Orval/MSW for now;
  - no variant tournaments;
  - unit tests, typecheck and the build are kept.
- Still open, defaults in use: D-01, D-02, D-04, D-05, D-07, D-09, D-12, D-13, D-16, D-17, D-18.

## Done
- Docs `01`–`06`: five critic rounds. Round 5 majors were fixed but not re-verified by a fresh critic.
- Monorepo: pnpm workspaces (`.npmrc` pins `virtual-store-dir=node_modules/.pnpm`; do not remove it, see the warning below).
- `packages/sms-codec`, `phone-ke`, `rbac` + `contracts/rbac/rbac.v1.json` (61 tests).
- `contracts/field/ussd-menu.v1.json`: the USSD menu spec the Field Ops simulator interprets.
- `services/web` (Next.js 16.4.6, React 19.3, Tailwind 4). **Every screen in 03 §9 renders from fixtures with its interactions working:**

| Route | Screen | Code |
|---|---|---|
| `/w/[ws]/overview` | Overview (layer chips drive `?layer=`) | `app/w/[ws]/overview` |
| `/w/[ws]/supporters`, `/w/[ws]/constituents` (office) | Supporters list/detail, add/edit (`PhoneInput`), import wizard, remove + undo, DPA erase, bulk bar, tag, export | `features/supporters` |
| `/w/[ws]/messages`, `/messages/[id]`, `/messages/templates` | Composer (`analyzeMessage`/`estimate`), AI assist variants, review, schedule, delivery report with live progress, history for read-only roles, WA templates | `features/messages` |
| `/w/[ws]/geo` | SVG hex cartogram (county → constituency → ward drill, keyboard nav, table view), 4-band legend, ward panel; office workspace gets the issues layer | `features/geo` |
| `/w/[ws]/field-ops` | USSD + WhatsApp simulators (spec-driven), live feed, incidents escalate/ack/close | `features/fieldops` |
| `/w/[ws]/events` | Computed calendar, drawer (RSVP invite, logistics, attendance), plan modal | `features/events` |
| `/w/[ws]/agents` | Roster, coverage gaps → Assign, drawer with reassignment, register modal | `features/agents` |
| `/w/[ws]/donors` | Ledger, M-Pesa verify (8 states), reconciliation, donor drawer, MANAGER log-only view | `app/w/[ws]/donors`, `features/donors` |
| `/w/office-ekusi-lore/crm` | Board (drag + keyboard move), list, analytics, drawer edits, resolve & notify | `app/w/[ws]/crm`, `features/crm` |
| `/w/[ws]/settings[/section]` | Team & roles + matrix from rbac, campaigns + create wizard, messaging, compliance (locked legal toggles), field, escalation, templates | `features/settings` |
| `/m/[ws]`, `/m/[ws]/briefing` | Candidate mobile | `features/mobile` |
| `/login`, `/login/2fa`, `/forgot`, `/reset/[token]`, `/invite/[token]`, `/start`, `/account/security`, `/join/[ws]` | Auth, onboarding, public opt-in | `features/auth` |
| `src/proxy.ts` | Redirects `/w`, `/m`, `/account` to `/login?next=` without the `sauti_session` cookie | |

- Role gating verified in the browser via the dev "Preview as role" menu (rail avatar): COORDINATOR sees masked phones and no write controls; VIEWER gets the 403 card on Supporters; FINANCE sees Overview, Events, Geo, Donors.
- Checks (2026-11-28): `pnpm build` passes (27 routes + proxy); `pnpm test` passes 229 tests (61 packages + 168 web); `tsc --noEmit` and `eslint src` clean.

## How to run
- `pnpm dev` from the repo root (port 3000), then sign in at `/login` with any email and password (mock). An email containing `2fa` goes through the 2FA screen.
- Dev role preview: rail avatar → "Preview as role (dev)".
- Mock state is per tab and resets on reload (`src/mocks/store.ts`).

## Known gaps (mock-mode, none block the demo)
- Several headline numbers are fixed fixture values rather than derived (stat bands on Supporters/Agents/Donors/Field Ops, donor timeline bars, CRM SLA 82%). Counts that the mock store owns (chips, feeds, open incidents, ledger rows) are live.
- Geo date-range control changes only its own display.
- A workspace created by the wizard opens Overview with the Ekusi fixture data (fixtures are not per-workspace yet).
- Some feature state lives in feature-level stores, not `src/mocks/store.ts`: incident timelines, RSVP invites, attendance notes, CRM-added agencies, submitted WA templates.
- Escalation routes have no separate phone field (store type), phones sit in the description.
- No E2E (Playwright), no visual parity harness, no MSW: all deferred by compressed-delivery mode.

## Next, in order
1. Amoni review pass on the running app; collect screen-level corrections.
2. Per-workspace fixtures so new/other workspaces show their own data.
3. Backend: start `services/api` per 04 + `packages/contracts-ts` so the mock layer (`src/mocks/store.ts` + `features/*/actions.ts`) swaps to real calls.

## Warning
The user-level pnpm config sets `virtual-store-dir` to `C:\Users\Admin\Desktop\PataSpace\node_modules\.pnpm`. Without Sauti's `.npmrc` override, a Sauti install prunes PataSpace's packages. This happened once on 2026-11-28 and was repaired with `pnpm install --frozen-lockfile` in PataSpace.
