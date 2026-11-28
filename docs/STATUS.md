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
- **Per-workspace data (D-03 isolation).** `src/mocks/workspace-seed.ts` seeds each workspace with its own contacts, agents, events, ledger, broadcasts, settings and headline aggregates (`profile`); `src/mocks/store.ts` keeps only the active workspace's data at the top level and `activateWorkspace(slug)` (called by `SessionProvider`) parks/loads on every switch, so no screen can read another tenant's rows.
  - `ekusi-senate-2027`: the design dataset. `nasike-kalokol-mca`: its own Kalokol-only campaign (MCA hero shows the ward's polling stations). `office-ekusi-lore`: casework only. `turkana-caucus`: archived 2022 history.
  - A workspace created by the wizard starts empty and Overview shows the 4-step onboarding checklist; "Resume from an archived campaign" carries the archive's supporters over as PENDING (REVOKED dropped).
- Browser pass (2026-11-28 evening): every flow clicked through (import wizard, add/edit, remove + undo, erase, bulk Message hand-off, AI assist + undo, UCS-2 replace, schedule → scheduled report → cancel, incident escalate/ack/close, WhatsApp bot, RSVP invite, logistics, plan event, M-Pesa verify states, reconciliation, MANAGER log-only, CRM drag/keyboard move/resolve/log issue, agents assign/register/reassign, geo drill/keyboard/table, create-campaign wizard incl. 409, mobile sheets, compliance erasure). Fixed what it found (geo overlap < 1100 px, wizard name, Agents `?ward=`, erasure confirmation, CRM border warning, compliance key warning).
- **Platform admin console (D-19, F-20): `services/admin`, port 3001** (README there). Staff sign-in + 2FA, accounts, provision account → owner invite, per-account invites/plan & limits/wallet/sender IDs/audit/suspend, sender-ID registry, data-request queue, health, audit log. Shared packages: `@sauti/provisioning` (plans, invite contract), `@sauti/ui` (components moved out of `services/web`), `packages/design-tokens/sauti.css` (tokens moved out of `services/web`).
  - Candidate side: `/invite/[token]` accepts a console invite → `/onboarding/2fa` (QR + recovery codes) → `/start?account=` runs the wizard for that account. The SMS wallet is now account-level (D-16 default): an account's workspaces share one balance.
  - Verified in the browser end to end: provision "Wanjiru Lokiru" (MP, KES 5,000) → open invite → password → 2FA → wizard → workspace shows 12,500 SMS units and the onboarding checklist; the switcher lists her account. Edited/truncated invite links are refused.
- Checks: `pnpm build` passes (web 29 routes, console 9 routes, both with proxy); `pnpm test` passes 271 tests (packages 71: rbac 21, sms-codec 24, phone-ke 16, provisioning 10; web 188; console 12); `tsc --noEmit` and `eslint src` clean in both apps.

## How to run
- `pnpm dev` from the repo root (port 3000), then sign in at `/login` with any email and password (mock). An email containing `2fa` goes through the 2FA screen.
- `pnpm dev:admin` (port 3001): staff console. Any `@sauti.co.ke` email, any password, any 6-digit code.
- Dev role preview: rail avatar → "Preview as role (dev)".
- Mock state is per tab and resets on reload (`src/mocks/store.ts`).

## Known gaps (mock-mode, none block the demo)
- Headline aggregates are per-workspace fixture values (`profile`, standing in for server aggregates) moved by in-session changes; they are not recomputed from the 8-row contact lists. CRM SLA 82% is still a constant.
- Geo date-range control changes only its own display. Ward-level map data exists for Turkana only; a campaign created for another county gets an empty Turkana-shaped map until the national geo fixture lands.
- Some feature state lives in feature-level module stores and is not workspace-scoped: incident timelines, RSVP invites, attendance notes, CRM-added agencies, submitted WA templates, office constituents list (keys are unique per workspace in practice).
- Mock state resets on full page reload (per-tab, in memory); client-side navigation keeps it.
- Escalation routes have no separate phone field (store type), phones sit in the description.
- No E2E (Playwright), no visual parity harness, no MSW: all deferred by compressed-delivery mode.
- Console ↔ candidate app share no backend in mock mode: invites travel by link; acceptance, revocation and console wallet changes do not flow back (the api closes the loop).

## Frontend still open (what "done" is missing)
1. **Responsive layouts** (03 §4): only desktop (≥ 1280) is built. Missing: 1024–1279 collapse, 768–1023 drawers, < 768 bottom nav + full-screen sheets.
2. **Global search** (header search on Overview is inert; `Ctrl K` popover with role-scoped groups) and the **notifications centre** (03 §10).
3. **PWA** for `/m`: manifest, service worker, offline "Updated 06:00 · offline" state (03 §9.11).
4. **`/account/profile`** (name, phone, language); `/account/security` exists.
5. **Loading / error / stale states** driven by the api (problem+json copy, 409 stale, 402 top-up path): need the real client to be meaningful.
6. **Kiswahili** copy keys (i18n) and an **axe** accessibility pass.
7. **Playwright E2E** for the browser-pass flows, **visual parity** against `design/reference`.
8. Console: support **break-glass** access to tenant data, invoicing view (billing is manual at MVP).

## Next, in order
1. Amoni review pass on both apps; collect screen-level corrections. Then the "Frontend still open" items 1–4 (no backend needed).
2. Backend: start `services/api` per 04 + `packages/contracts-ts` so the mock layer (`src/mocks/store.ts` + `features/*/actions.ts`) swaps to real calls; `profile` maps to the aggregate endpoints (`/contacts/stats`, `/donations/summary`, `/field-stats`, `/agents/stats`).
3. Playwright E2E for the flows listed in the browser pass above.

## Warning
The user-level pnpm config sets `virtual-store-dir` to `C:\Users\Admin\Desktop\PataSpace\node_modules\.pnpm`. Without Sauti's `.npmrc` override, a Sauti install prunes PataSpace's packages. This happened once on 2026-11-28 and was repaired with `pnpm install --frozen-lockfile` in PataSpace.
