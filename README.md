# Sauti

**A campaign and constituent operating system for Kenyan political organizations.**

Sauti gives candidates, campaign teams, field agents, and constituent offices a single system for:

- consent-tracked supporter management;
- SMS and WhatsApp broadcasting;
- USSD and WhatsApp field reporting;
- ward and polling-station geo-intelligence;
- agents, events, donors, M-Pesa reconciliation, and casework;
- account provisioning and platform administration.

This repository contains the product specification, design handoff, frontend applications, shared deterministic packages, and the contracts that the future backend services will implement.

> [!IMPORTANT]
> **Current implementation status: frontend and mock-mode prototype.** The workspace app and platform console are runnable, interactive Next.js applications backed by in-memory fixtures. Live APIs, databases, messaging gateways, M-Pesa, authentication, and backend services are planned but not yet part of this repository. Do not use the current mock flows to process real personal data or send production messages.

## Repository status

| Area | Status |
|---|---|
| Product requirements and system design | Defined |
| Frontend workspace app | Implemented against typed in-memory mocks |
| Platform admin console | Implemented against typed in-memory mocks |
| Shared RBAC, SMS, phone, and provisioning packages | Implemented |
| Contract and USSD specifications | Initial versions present |
| Backend services | Not implemented |
| Live SMS, WhatsApp, USSD, M-Pesa, and geo integrations | Not implemented |
| Production authentication and persistence | Not implemented |

The latest repository-wide validation, run on 2026-11-29, passed:

- **323 unit tests**
- workspace-wide TypeScript type checks
- production builds for both Next.js applications

Mock state resets on reload. There is no database, and the candidate application and platform console do not share live state.

## Applications

### Candidate and campaign workspace

The primary application is `@sauti/web`, served on port 3000.

It includes campaign overview, supporters, messaging, field operations, events, agents, geo-intelligence, donors, Constituent CRM, settings, auth/onboarding, public opt-in, and candidate mobile routes.

Start it from the repository root:

```powershell
pnpm dev
```

Open `http://localhost:3000`.

For development sign-in, enter any email and password. An email containing `2fa` follows the two-factor challenge flow. Use the rail avatar menu to preview role-based navigation and field redaction.

### Platform admin console

The internal console is `@sauti/admin`, served on port 3001.

It includes account provisioning, owner invites, plan and limit management, wallet adjustments, sender-ID registry, data requests, break-glass access, billing, gateway health, and staff audit log screens.

Start it from the repository root:

```powershell
pnpm dev:admin
```

Open `http://localhost:3001`.

For mock sign-in, use an `@sauti.co.ke` email, any password, and any six-digit code. `000000` represents the scripted incorrect code in flows that test 2FA failure.

Set `NEXT_PUBLIC_CANDIDATE_APP_URL` in the admin app environment if the candidate application is not available at `http://localhost:3000`.

## Core capabilities

### Campaign workspace

- Workspace switcher for isolated campaign and office workspaces
- Supporter CRUD, CSV import, bulk operations, restore, and DPA erasure flows
- SMS composer, encoding and cost estimation, scheduling, delivery history, and reporting
- USSD and WhatsApp field-operation simulators
- Incident escalation, acknowledgement, and closure
- Event planning, RSVP, logistics, and attendance
- Agent roster and ward assignment
- SVG hex cartogram with county, constituency, and ward drill-down
- Donor ledger and M-Pesa reconciliation flows
- Constituent CRM board, list, analytics, assignment, resolution, and notification flows
- Candidate mobile PWA routes
- Public opt-in route
- Role preview and capability-gated navigation

### Platform console

- Provision accounts and invite account owners
- Configure plans and account limits
- Manage account-level SMS wallet adjustments
- Resend or revoke owner invites
- Register sender-ID decisions
- Review 24-hour data-request queues
- Request, approve, and revoke break-glass tenant access
- Generate and send monthly invoices
- Suspend or reactivate accounts
- Review immutable staff actions

## Architecture

```mermaid
flowchart LR
  Candidate[Candidate<br/>phone browser]
  Staff[Campaign staff<br/>desktop browser]
  Field[Field agent<br/>USSD / WhatsApp]
  Admin[Platform staff<br/>admin console]

  Candidate --> Web[services/web<br/>Next.js]
  Staff --> Web
  Admin --> Console[services/admin<br/>Next.js]

  Web -. mock state .-> Fixture[(In-memory fixtures)]
  Console -. mock state .-> Fixture

  subgraph Planned
    API[api<br/>workspace CRUD]
    Messaging[messaging<br/>SMS / WhatsApp]
    FieldSvc[field<br/>USSD / bot]
    Geo[geo<br/>boundaries]
    Payments[payments<br/>M-Pesa]
    Analytics[analytics]
    LLM[llm]
  end

  Web -. contract migration .-> API
  API -. planned .-> Messaging
  API -. planned .-> Geo
  API -. planned .-> Payments
  API -. planned .-> Analytics
  API -. planned .-> LLM
  Field -. planned .-> FieldSvc
```

The target design uses a contract-first, services-oriented architecture. The workspace application was built first against typed fixtures so the UI and interaction model can be delivered before live infrastructure exists.

| Directory | Responsibility |
|---|---|
| `services/web` | Candidate and campaign workspace application |
| `services/admin` | Sauti platform administration console |
| `packages/rbac` | Shared role and capability policy |
| `packages/sms-codec` | SMS encoding, segmentation, merge tags, and cost estimation |
| `packages/phone-ke` | Kenyan phone parsing, E.164 formatting, and masking |
| `packages/provisioning` | Plans, account invites, wallet rules, and provisioning contracts |
| `packages/ui` | Shared React primitives |
| `packages/design-tokens` | Shared CSS design tokens |
| `contracts/rbac` | Canonical role and capability matrix |
| `contracts/field` | USSD menu specification |
| `docs` | Product, architecture, frontend, backend, and delivery documentation |
| `design/reference` | High-fidelity HTML design reference |

## Product invariants

The following rules are permanent product requirements, not implementation preferences:

| ID | Invariant |
|---|---|
| R-1 | Consent is enforced as a database invariant for messageable contacts |
| R-2 | STOP and suppression behavior is final and auditable |
| R-3 | Imported and form contacts begin in PENDING and require double opt-in |
| R-4 | Workspace boundaries and tenant isolation must hold for every query and export |
| R-5 | Broadcast estimates must be honest upper bounds and never understate the bill |
| R-6 | Mutations are audit logged with actor, resource, before/after state, IP, and time |
| R-7 | IEBC geography is versioned and immutable at runtime |
| R-8 | Geographic scope follows the campaign position |

The canonical definitions and acceptance criteria are in [Product Requirements](/docs/01-PRD.md).

## Repository layout

```text
sauti/
├── contracts/
│   ├── field/
│   └── rbac/
├── design/
│   ├── reference/
│   ├── explorations/
│   └── source-prd/
├── docs/
├── packages/
│   ├── design-tokens/
│   ├── phone-ke/
│   ├── provisioning/
│   ├── rbac/
│   ├── sms-codec/
│   └── ui/
└── services/
    ├── admin/
    └── web/
```

## Getting started

### Prerequisites

- Node.js 20 LTS or newer
- pnpm 9.15.4
- Chrome or Chromium for Playwright tests
- Python 3 only if you want to serve the design prototypes directly

Enable the pinned package manager:

```powershell
corepack enable
```

Install dependencies:

```powershell
pnpm install --frozen-lockfile
```

The repository includes a local `.npmrc` that pins the pnpm virtual store under `node_modules/.pnpm`. Do not remove this override because a shared user-level pnpm configuration may otherwise point into a different project.

### Run locally

Run the candidate workspace:

```powershell
pnpm dev
```

Run the platform console in a second terminal:

```powershell
pnpm dev:admin
```

Useful routes:

| Route | Purpose |
|---|---|
| `/login` | Workspace sign-in |
| `/start` | Create-campaign onboarding |
| `/w/ekusi-senate-2027/overview` | Reference campaign workspace |
| `/w/office-ekusi-lore/crm` | Constituent CRM office workspace |
| `/m/ekusi-senate-2027` | Candidate mobile view |
| `/join/ekusi-senate-2027` | Public opt-in flow |
| `http://localhost:3001/accounts` | Platform account management |

## Shared packages

### RBAC

The role and capability matrix is canonical in [contracts/rbac/rbac.v1.json](/contracts/rbac/rbac.v1.json). `@sauti/rbac` provides capability checks, account-role checks, redaction decisions, and role labels.

Workspace roles:

- OWNER
- MANAGER
- FINANCE
- COORDINATOR
- VIEWER

Account roles:

- ACCOUNT_OWNER
- ACCOUNT_ADMIN

UI gating is only a convenience. The API contract and backend guards must independently enforce the same policy.

### SMS codec

`@sauti/sms-codec` is the shared source of truth for GSM-7 versus UCS-2 encoding, SMS segment counts, merge-tag expansion, opt-out suffixes, and upper-bound cost estimates.

### Kenyan phone handling

`@sauti/phone-ke` normalizes Kenyan mobile numbers to E.164 and applies the contract's redaction mask.

Examples:

- `0712004118` normalizes to `+254712004118`
- Redacted output is `+254 7•• ••• 118`

### Provisioning

`@sauti/provisioning` defines the plan catalogue, invite format and validation, account kind, wallet adjustment rules, and the Sauti staff provisioning contract.

## Testing

Run the complete unit-test lane:

```powershell
pnpm test
```

Run every workspace type check:

```powershell
pnpm typecheck
```

Build both applications and all buildable workspaces:

```powershell
pnpm build
```

Lint each application:

```powershell
pnpm --filter @sauti/web lint
pnpm --filter @sauti/admin lint
```

Run Playwright end-to-end tests for the workspace app:

```powershell
pnpm --filter @sauti/web e2e
```

Run workspace accessibility tests:

```powershell
pnpm --filter @sauti/web e2e:a11y
```

Run visual parity tests:

```powershell
pnpm --filter @sauti/web parity
```

The repository Playwright configuration reuses a server on port 3000 and uses the installed Chrome/Chromium channel. Tests use a frozen application clock unless `E2E_REAL_CLOCK` is set.

## Design reference

The design source of truth is `design/reference/*.dc.html`.

Serve it locally:

```powershell
cd design\reference
python -m http.server 4321
```

Open `http://localhost:4321/Sauti%20Dashboard.dc.html`.

The supporting [design reference guide](/design/reference/README.md) documents the handoff structure.

## Documentation

| Document | Purpose |
|---|---|
| [Product requirements](/docs/01-PRD.md) | Scope, personas, acceptance criteria, and product invariants |
| [System design](/docs/02-SYSTEM-DESIGN.md) | Target services, data, contracts, isolation, and integrations |
| [Frontend specification](/docs/03-FRONTEND.md) | Screens, design system, UI behavior, and frontend tests |
| [Backend specification](/docs/04-BACKEND.md) | Target schemas, APIs, workers, integrations, and test strategy |
| [Delivery plan](/docs/05-DELIVERY-PLAN.md) | Frontend-first implementation sequence and exit criteria |
| [Decision log](/docs/06-DECISIONS.md) | Resolved decisions and open product or engineering choices |
| [Current status](/docs/STATUS.md) | Latest implementation handoff and remaining frontend work |
| [Workspace app README](/services/web/README.md) | Workspace-specific development and mock-mode notes |
| [Admin console README](/services/admin/README.md) | Console-specific workflows and mock-mode notes |

## Security and compliance

Sauti processes sensitive supporter and constituent data. Development code must follow these boundaries:

- never commit real personal data, secrets, credentials, or `.env` values;
- never send real campaign or constituent messages from mock mode;
- require consent checks at every backend send boundary;
- maintain tenant isolation with application checks, database RLS, and isolated caches and queues;
- mask or aggregate fields according to the canonical RBAC matrix;
- log mutations through an append-only audit trail;
- keep STOP suppression data independent of normal contact deletion;
- preserve immutable IEBC boundary versions;
- run security and legal review before deploying real user data.

The repository ignores local environment files and `.env` variants. A production deployment must source secrets through its hosting secret manager.

Open compliance and infrastructure decisions are recorded in [docs/06-DECISIONS.md](/docs/06-DECISIONS.md). In particular, hosting and data residency, production LLM usage, WhatsApp-specific consent, donor visibility, and tenant offboarding remain unresolved.

## Mock-mode limitations

The current implementation is intentionally not a production system:

- no persistent database;
- no live login or refresh-token system;
- no live API client;
- no real SMS or WhatsApp delivery;
- no real USSD channel;
- no live M-Pesa callbacks;
- no real IEBC boundary service;
- no cross-service state between applications;
- no Playwright server in every development environment;
- no production-grade secret or deployment configuration.

Mock state is stored in the browser or in-process and is reset on reload. The UI is designed to make this migration mechanical, but live contracts and backend services must still be implemented and tested.

## Development workflow

1. Start with the product requirement and target contract.
2. Keep one concern in one workspace package or service.
3. Change shared behavior in `contracts/` or `packages/`, not in copied screen code.
4. Add gate tests for deterministic behavior.
5. Run the narrow test target first, then workspace-wide type checks and builds.
6. Update [the delivery plan](/docs/05-DELIVERY-PLAN.md) and [current status](/docs/STATUS.md) when implementation milestones change.
7. Do not mark a planned frontend or backend phase complete without its validation evidence.

## Contributing

Before opening a change:

1. Read [CLAUDE.md](/CLAUDE.md) for repository engineering rules.
2. Use the existing workspace conventions and package boundaries.
3. Keep changes narrow and surgical.
4. Add focused tests for behavior changes and edge cases.
5. Run affected tests, type checks, lint, and builds.
6. Do not add production secrets or real personal data.

If a change introduces an open product decision, record it in [docs/06-DECISIONS.md](/docs/06-DECISIONS.md) instead of resolving it silently.

