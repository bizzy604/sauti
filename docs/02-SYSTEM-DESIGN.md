# Sauti — System Design v1.0

> How the whole system fits together. Read [01-PRD.md](01-PRD.md) first for the *what*. Per-service build detail lives in [03-FRONTEND.md](03-FRONTEND.md) and [04-BACKEND.md](04-BACKEND.md).
> Status: DRAFT for Amoni's review · 2026-11-28

---

## 1. Design principles

1. **Contract first, frontend first.** Every boundary is a versioned contract in `contracts/`. The web app is built against those contracts using mocks generated from them; backend services implement the same contracts later. A contract change is a reviewed, versioned event, never a drive-by edit.
2. **Services-first, parallel-safe.** One concern per directory under `services/`, each with its own code, tests, evals, README and deploy unit. Two Claude sessions in two services never collide.
3. **Deterministic where possible.** SMS segmenting, phone normalisation, RBAC, cost estimation, USSD menus and map colour thresholds are pure, shared, tested code. Model calls are reserved for genuinely open-ended work (drafting, briefings).
4. **Consent is a database invariant.** R-1 is enforced by Postgres, not by remembering to add a `WHERE`.
5. **Tenant isolation in depth.** App RBAC → tenant-scoped repositories → Postgres RLS → per-tenant cache keys → per-tenant queue partitions.
6. **Boring infrastructure.** Postgres, Redis, Node. No exotic stores until a measured need exists.
7. **Every change leaves a trace.** Metrics, structured logs with `ws` + `trace_id`, audit rows.

---

## 2. Context diagram

```mermaid
flowchart LR
  subgraph Users
    M[Campaign staff<br/>desktop browser]
    C[Candidate<br/>phone browser /m]
    A[Field agent<br/>feature phone / WhatsApp]
    S[Supporter / constituent<br/>SMS · WhatsApp]
  end

  subgraph Sauti
    WEB[services/web<br/>Next.js]
    API[services/api<br/>NestJS core]
    MSG[services/messaging]
    FLD[services/field]
    GEO[services/geo]
    PAY[services/payments]
    LLM[services/llm]
    ANA[services/analytics]
  end

  subgraph External
    AT[Africa's Talking<br/>SMS + USSD]
    TW[Twilio SMS]
    WA[WhatsApp Cloud API]
    MP[M-Pesa Daraja]
    CL[Claude]
  end

  M --> WEB
  C --> WEB
  WEB --> API
  API --> GEO
  API --> MSG
  API --> LLM
  A -- USSD --> AT --> FLD
  A -- chat --> WA --> FLD
  MSG --> AT
  MSG --> TW
  MSG --> WA
  AT -- DLR / inbound STOP --> MSG
  WA -- status webhooks --> MSG
  S <-- messages --> AT
  MP -- C2B confirmations --> PAY
  LLM --> CL
  ANA -. reads replica .-> API
```

---

## 3. Repository layout (monorepo)

pnpm workspaces + Turborepo. Each `services/*` and `packages/*` is an independent workspace package with its own `package.json`, test command and CI job filtered by path.

```
sauti/
├── contracts/                     # THE boundaries. Versioned. Reviewed.
│   ├── openapi/sauti-api.v1.yaml  # Public HTTP API (web ↔ api)
│   ├── events/                    # JSON Schema for async events (queue/bus payloads)
│   │   ├── field-log.created.v1.json
│   │   ├── delivery.status-changed.v1.json
│   │   ├── consent.changed.v1.json
│   │   └── ...
│   ├── sse/                       # Browser stream event payloads (JSON Schema)
│   ├── rbac/rbac.v1.json          # Capability matrix (PRD §4.3)
│   ├── field/ussd-menu.v1.json    # USSD + WhatsApp bot menu spec
│   ├── geo/layers.v1.json         # Map layer definitions + colour thresholds
│   └── internal/                  # Service-to-service HTTP contracts (geo, llm, payments)
├── packages/                      # Pure, shared, deterministic libraries (no I/O)
│   ├── contracts-ts/              # Generated TS types + zod from contracts/ (never hand-edited)
│   ├── sms-codec/                 # GSM-7/UCS-2 detection, segment count, cost estimate
│   ├── phone-ke/                  # Kenyan phone parse/normalise/mask (wraps libphonenumber-js)
│   ├── rbac/                      # can(role, capability), redact(field, role)
│   └── design-tokens/             # Tokens as TS + CSS variables (source: 03 §3)
├── services/
│   ├── web/                       # Next.js app (BUILT FIRST)
│   ├── api/                       # NestJS: workspaces, auth, contacts, events, agents, crm, donors API, audit
│   ├── messaging/                 # Broadcast dispatch workers, gateway adapters, DLR + inbound webhooks
│   ├── field/                     # USSD + WhatsApp bot session handlers, simulator sandbox
│   ├── geo/                       # IEBC geodata read service, point-in-polygon, cartogram layouts, seed pipeline
│   ├── payments/                  # M-Pesa Daraja C2B ingest, reconciliation matching
│   ├── analytics/                 # Aggregations, materialised views, geo layer metrics, briefing inputs
│   └── llm/                       # LLM contract + provider adapters (drafts, briefings), evals
├── design/                        # Design handoff (reference for parity tests), explorations, source PRD
├── docs/                          # This documentation set
├── infra/                         # Terraform (GCP), k8s manifests/Helm, Cloudflare
└── scripts/                       # Glue only: codegen, seed, local orchestration
```

**Rule:** a service may import from `packages/*` and generated contract types. It may never import another service's code or read another service's tables directly (see §6.2 for the two sanctioned DB-function contracts).

---

## 4. Services

| Service | Runtime | Owns (data) | Exposes | Consumes | Scales on |
|---|---|---|---|---|---|
| **web** | Next.js (App Router), Node runtime for BFF routes | Nothing persistent | UI; BFF auth routes (`/api/auth/*`). Does **not** proxy SSE or API data | `api` (OpenAPI), called directly from the browser | Requests |
| **api** | NestJS (HTTP) + NestJS worker process (imports, resume-copy, exports, erasure) | `core` schema: accounts, workspaces, users, memberships, invites, contacts, consent ledger, suppressions, tags, segments, agents, events, issues, donors, donations | `contracts/openapi/sauti-api.v1.yaml`; SSE stream; events | geo, messaging (request broadcasts), llm, payments (verify), analytics (read models) | Requests; import queue depth |
| **messaging** | Node workers (BullMQ) + small HTTP app for webhooks | `messaging` schema: broadcasts, deliveries, transactional messages, templates, sender IDs, gateway health, billing ledger (suppressions live in `core.suppressions`, read through `core.is_messageable`) | Webhooks (AT DLR, AT inbound SMS, WA status); internal `POST /broadcasts/:id/dispatch` | `core.messageable_contacts()` DB function; gateways | Queue depth, msgs/s |
| **field** | Node HTTP (stateless) + Redis sessions | `field` schema: agent credentials (PIN hashes), field logs, incidents, escalations | AT USSD callback, WA bot webhook, simulator sandbox endpoint | geo (resolve point), api (agent roster via event-synced projection) | Concurrent sessions |
| **geo** | Node HTTP, read-only | `geo` schema: counties, constituencies, wards, polling stations, cartogram layouts (all versioned by `boundary_year`) | `contracts/internal/geo.v1.yaml`: hierarchy, scope units, resolve point, layouts | — | Read QPS (heavily cached) |
| **payments** | Node HTTP + worker | `payments` schema: C2B confirmations, match records | Daraja C2B validation/confirmation URLs; internal verify/match API | api (donation ↔ payment link events) | Webhook rate (low) |
| **analytics** | Node workers + SQL materialised views on read replica | `analytics` schema: ward_daily_metrics, campaign_kpis, briefing_facts | Internal read API used by api | Replica of all schemas (read-only role) | Refresh cadence |
| **llm** | Node HTTP | `llm` schema: prompt versions, request log (no PII beyond what the prompt needs), eval results | `contracts/internal/llm.v1.yaml`: `draftMessage`, `dailyBriefing`, `explainBriefing` | Provider adapter (D-04) | Requests (low volume) |

Why this split and not a monolith or finer microservices:
- **messaging** is isolated because its load profile (bursty, gateway-bound), failure modes (gateway outages, retries) and compliance weight (R-1, R-5) differ from CRUD. A bug in contact editing must not be able to send an SMS.
- **field** is isolated because AT gives it a 5-second budget per USSD hop and it faces the public internet from telco callbacks. It must stay up when the main API is degraded.
- **geo** is a read-only cornered resource with a seed pipeline and its own data lifecycle.
- **payments** isolates financial webhook surfaces and secrets.
- The remaining CRUD domains live in **api** as NestJS modules with enforced module boundaries (eslint `boundaries` rules). Splitting contacts/events/agents/crm into separate deployables now would add network hops and distributed transactions with no independent scaling need. Each module still has its own folder, tests and fixtures, so a later extraction is mechanical.

---

## 5. Contracts

### 5.1 HTTP (web ↔ api)
- OpenAPI 3.1, `contracts/openapi/sauti-api.v1.yaml`, path prefix `/v1`.
- Resource style: `/v1/workspaces/{ws}/contacts`, `/v1/workspaces/{ws}/broadcasts`, etc. A workspace *is* a campaign (or an office), so there is no campaign segment in paths. `{ws}` is the public workspace id (`ws_…`); the human-readable slug is used only in web URLs and resolved by `GET /v1/me`. The workspace in the path is checked against the token's `ws` claim (mismatch → 404).
- JSON field names are camelCase everywhere (`maxParts`, `costCents`); money is `…Cents` integers in KES.
- Cursor pagination (`?cursor=&limit=`), filtering via explicit query params, `ETag` + `If-Match` on mutable resources for optimistic concurrency.
- Errors: RFC 9457 `application/problem+json` with stable `type` URIs (`/errors/consent-required`, `/errors/scope-violation`, ...) that the UI maps to copy.
- Codegen: `packages/contracts-ts` generates TS types + zod schemas; `services/web` generates its typed client and TanStack Query hooks from the same file. MSW handlers are hand-written against those types and validated by the zod schemas in tests (03 §6.1).

### 5.2 Events (async)
JSON Schema per event, versioned in the filename. Envelope:

```json
{
  "id": "evt_01J...",            // ULID
  "type": "field-log.created",
  "version": 1,
  "occurred_at": "2026-07-09T11:32:04Z",
  "workspace_id": "ws_...",
  "account_id": "acc_...",
  "trace_id": "...",
  "data": { }
}
```

Transport: Redis Streams (one stream per event type, consumer groups per subscriber) via a transactional outbox in each producer's schema, so an event is published if and only if its DB transaction committed. Events are at-least-once; consumers are idempotent on `id`.

Browser fan-out uses a second, **per-workspace stream** `ws:{id}:live`: the api's stream module consumes the type streams and appends the browser-relevant events for each workspace to that workspace's stream (trimmed to 24 h with `XTRIM … MINID`; `MAXLEN` counts entries, not time). One stream per workspace gives one monotonic id, so a single `Last-Event-ID` resumes everything (§8.3). High-volume per-recipient delivery events never go on `ws:{id}:live`: they stay in messaging's internal per-broadcast stream `ws:{id}:brd:{broadcastId}` (never exposed to browsers), while `ws:{id}:live` carries at most one coalesced counter event per broadcast per second (§8.3). A 500k blast therefore cannot flood other topics or force them into `resync`. Browser payloads are defined in `contracts/sse/*.v1.json`.

| Event | Producer | Consumers | Purpose |
|---|---|---|---|
| `consent.changed` | `core.revoke` / `core.confirm_reoptin` / consent service (written to the core outbox) | api (cache, notifications), analytics | Consent projections and dashboards stay current (suppression itself is synchronous in `core.suppressions`) |
| `membership.changed` | api (role change, removal) | api stream module (closes affected SSE connections) | Revoke live streams immediately |
| `contact.erased` | api | messaging, field, analytics, llm | Cascade DSR erasure |
| `broadcast.requested` | api | messaging | Start dispatch |
| `delivery.status-changed` | messaging | api (SSE fan-out), analytics | Live report |
| `field-log.created` | field | api (SSE), analytics | Live feed, map |
| `incident.created` / `incident.escalated` | field / api | api (notifications), messaging (route SMS) | Escalation |
| `agent.upserted` | api | field | Roster projection for PIN auth |
| `attendance.reported` | field (WhatsApp organiser flow) | api (writes `core.events.actual_attendance` via its own module, respecting the 48 h window) | Attendance from the bot |
| `agent.locked` | field (3 wrong PINs) | api (notifications to COORDINATOR/MANAGER members) | PIN lockout alert |
| `payment.received` / `payment.matched` | payments | api, analytics | Reconciliation |
| `workspace.archived` | api | analytics, field, messaging | Freeze writes, final snapshot, deactivate agent credentials |

### 5.3 Shared deterministic specs
`rbac.v1.json`, `ussd-menu.v1.json`, `layers.v1.json` are data, consumed by code on both sides, validated by JSON Schema in CI, and covered by property tests (e.g. every USSD screen ≤ 182 chars; every capability referenced in code exists in the matrix).

`rbac.v1.json` shape (written in Sprint 1; the PRD §4.3 table is its human view):
```json
{
  "version": 1,
  "roles": ["OWNER", "MANAGER", "FINANCE", "COORDINATOR", "VIEWER"],
  "capabilities": {
    "fieldops.read":   { "OWNER": "full", "MANAGER": "full", "COORDINATOR": "full", "VIEWER": "redacted" },
    "supporters.read": { "OWNER": "full", "MANAGER": "full", "COORDINATOR": "redacted" },
    "messages.read":   { "OWNER": "full", "MANAGER": "full", "COORDINATOR": "full", "VIEWER": "aggregate" },
    "crm.read":        { "OWNER": "full", "MANAGER": "full", "COORDINATOR": "redacted", "VIEWER": "aggregate" },
    "messages.send":   { "OWNER": "full", "MANAGER": "full" }
  },
  "redactions": [
    { "resource": "Contact",      "field": "phone",       "roles": ["COORDINATOR"], "mode": "mask" },
    { "resource": "Constituent",  "field": "phone",       "roles": ["COORDINATOR"], "mode": "mask" },
    { "resource": "Agent",        "field": "phone",       "roles": ["VIEWER"],      "mode": "mask" },
    { "resource": "Payment",      "field": "payer",       "roles": ["*"],           "mode": "asReceived" },
    { "resource": "Donation",     "field": "amountCents", "rolesWithout": "donors.ledger.read", "mode": "omit",
      "exceptOwn": "createdBy" },
    { "resource": "OverviewKpis", "field": "raisedCents", "rolesWithout": "donors.ledger.read", "mode": "omit" }
  ],
  "masks": { "phone": "keep the +254 prefix and first national digit, then '•• •••', then the last 3 digits" },
  "aggregateViews": {
    "messages.read": "BroadcastAggregate",
    "crm.read": "IssueAggregate"
  }
}
```
Account-level capabilities live in a separate `accountCapabilities` map keyed by account role: `campaign.create` and `campaign.archive` → ACCOUNT_OWNER, ACCOUNT_ADMIN; `billing.manage` and `account.members.manage` → ACCOUNT_OWNER only. They are checked on `/v1/accounts/*` routes. A role missing from a capability is denied. `full | redacted | aggregate` is the access level. `redactions` are per resource × field × role (`roles` lists roles explicitly; `rolesWithout` targets every role lacking a capability); `exceptOwn` names the field that, when it equals the caller, lifts the rule (a MANAGER sees amounts on donations they logged). `aggregateViews` names the OpenAPI response schema returned at `aggregate` level, so the different shape is part of the contract. The api serialiser and the web `redact()` helper both read these rules; a test asserts every `resource` named here exists in the OpenAPI components.

---

## 6. Data architecture

### 6.1 One cluster, one schema per owner
Cloud SQL PostgreSQL 16 + PostGIS 3.4, primary + HA standby + one read replica. Schemas: `core`, `messaging`, `field`, `geo`, `payments`, `analytics`, `llm`, `audit`. Each service connects with its own DB role that has privileges only on its schema (plus `SELECT` on `geo` for anyone who needs it). Tables, columns and DDL: 04 §3.

### 6.2 Sanctioned cross-schema contracts (DB functions)
Some flows need cross-schema work with transactional guarantees. They are exposed as `SECURITY DEFINER` functions, versioned like APIs, granted to exactly one caller role, and are the **only** cross-schema access. The CI grant check (04 §3.1) fails on anything else.

| Function | Caller | Purpose |
|---|---|---|
| `core.messageable_contacts(ws, audience jsonb)` | messaging | Returns only `OPTED_IN`, non-deleted, non-suppressed contacts for an audience |
| `core.is_messageable(ws, contact_id)` | messaging (trigger + dispatch) | Point check right before insert and right before gateway handoff |
| `core.record_stop(ws, phone_hash, inbound_id)` (→ `core.revoke`) · `core.confirm_optin(ws, phone_hash, inbound_id)` (YES to a double opt-in) · `core.record_optout(ws, phone_hash, inbound_id)` (NO/LA) · `core.confirm_reoptin(ws, phone_hash, inbound_id)` · `core.join_request(ws_keyword, phone_hash, phone_e164, inbound_id)` (JOIN keyword) · `core.telco_block(account, phone_hash, reason)` | messaging (inbound handler, DLR handler) | Every consent change arriving by SMS, all owned by `svc_consent_definer` (BYPASSRLS) |
| `field.ack_incident(ws, incident_id, actor)` | messaging (`ACK {code}` reply) and api | Route-contact acknowledgement |
| `messaging.request_broadcast(ws, broadcast jsonb, idempotency_key)` | api | Creates the broadcast and materialises its deliveries from `core.messageable_contacts` in one transaction |
| `messaging.request_transactional(ws, kind, to jsonb, body, ref)` | api | One-off non-broadcast SMS (opt-in requests, agent invites, escalations, CRM resolutions), rules per kind (04 §6.2) |
| `field.escalate_incident(ws, incident_id, routes uuid[], actor)` · `field.ack_incident(ws, incident_id, actor)` · `field.close_incident(ws, incident_id, note, actor)` | api | Incident lifecycle state changes + outbox events |
| `field.reset_pin(ws, agent_id, actor)` | api | Clears the PIN, issues a one-time setup code (hash stored in field), returns the code to api, which sends it by `AGENT_INVITE` SMS |
| `payments.verify(ws, trans_id, amount_cents)` / `payments.match(ws, payment_id, donation_id)` | api | M-Pesa verification and linking |

R-1 for broadcasts holds at three points: audience materialisation, delivery insert (trigger raises `consent_required`), and the moment of dispatch. Transactional messages have their own table and per-kind rules, so the broadcast trigger never has to make exceptions.

### 6.3 Tenancy and RLS
Every tenant-scoped table has `workspace_id uuid not null` and:

```sql
alter table core.contacts enable row level security;
alter table core.contacts force row level security;
create policy tenant_isolation on core.contacts
  using (workspace_id = nullif(current_setting('app.current_workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.current_workspace_id', true), '')::uuid);
```

- **Setting the context.** The api decodes the public id (`ws_…` → uuid) from the verified token *before* opening the transaction, then runs `select set_config('app.current_workspace_id', $1, true), set_config('app.current_user_id', $2, true)` as the first statement. (`SET LOCAL` cannot take a bind parameter; `set_config(..., true)` is the parameterised, transaction-local equivalent.)
- **Pooled connections.** On a fresh connection the unset setting reads as NULL; on a pooled connection that previously set it, it reads as `''`, and `''::uuid` would throw. `nullif(…, '')` maps both to NULL, so every policy evaluates false and the query returns zero rows instead of a 500 (PRD F-01 AC-4). The isolation suite tests both cases (04 §12.3).
- **Identity tables are user-scoped, not workspace-scoped.** `memberships`, `account_members`, `users` (own row), sessions and invites addressed to the user use `user_id = nullif(current_setting('app.current_user_id', true), '')::uuid` policies, so `/v1/me` and the refresh-time membership check work with a user-scoped token. Workspace-side reads of `memberships` (the Team page) use the tenant policy as a second, OR-ed policy.
- Workers set the context per job from the job's `workspace_id`. Cross-tenant work (platform admin, analytics refresh, `core.record_stop`) runs as distinct roles with `BYPASSRLS`, audited, never used by request paths.

### 6.4 Accounts, workspaces and consent across cycles (D-03)
```
account (Ekusi Lore)                     ← account members (ACCOUNT_OWNER, ACCOUNT_ADMIN), billing,
│                                          campaign suppression list (revoked phone hashes)
├── workspace CAMPAIGN "Senate 2027"     ← tenant / RLS boundary: everything campaign-related
├── workspace CAMPAIGN "Senate 2032"     ← created by "resume": copies OPTED_IN contacts + agents
└── workspace OFFICE   "Office of …"     ← constituents + issues (casework consent only)
```
- **Account members.** Provisioning creates the account and an **account-scoped invite** for the first ACCOUNT_OWNER. Account owners can create and archive workspaces in that account (`campaign.create`, `campaign.archive` are checked against the account role) and are automatically OWNER of every workspace they create. A brand-new account owner therefore has an account and zero workspaces, which is exactly the `/start` state.
- Every tenant table carries `workspace_id`; RLS isolates workspaces even inside one account (matches the design: "Each campaign is an isolated workspace … data never crosses between them").
- **Suppression scope.** `core.suppressions` is keyed by `account_id` and applies to every **CAMPAIGN** workspace of the account, so a STOP received by the 2027 workspace still blocks the 2032 workspace (R-2) without copying consent rows that could drift. It does **not** apply to the OFFICE workspace: casework updates are a different purpose with their own consent (DPA purpose limitation). A constituent who wants no casework SMS replies STOP to a casework message, which suppresses within the office workspace.
- Resume is a one-time copy job in api-worker (contacts still `OPTED_IN` at copy time, their consent-ledger evidence pointers, agents as inactive). The source stays read-only.
- Party accounts (F-13) sit above accounts and only ever read aggregates.

### 6.5 Caching
Redis, keys always prefixed `ws:{id}:`. Geo hierarchy and layouts cached globally (immutable per `boundary_year`). Dashboard read models cached 15–60 s, invalidated by events. No cache entry without a workspace prefix may hold tenant data (lint rule on the cache wrapper).

### 6.6 Volume estimates
| Data | Year-1 rows | Note |
|---|---|---|
| contacts | ~5M | 1,000 tenants peak, ≤ 500k per Governor tenant |
| deliveries | ~10M (PRD target) | ~200 B/row → ~2 GB; partition monthly |
| field_logs | ~3M | 45 agents × ~70 logs × 1,000 tenants |
| audit | ~50M | Partition monthly, cold-store after 13 months |
Postgres handles this comfortably; partitioning on `deliveries` and `audit` from day one avoids a migration under election load.

---

## 7. Identity, auth and authorisation

### 7.1 Token types
| Token | Claims | Accepted on | Issued when |
|---|---|---|---|
| **MFA challenge** | `sub`, `typ=mfa`, `exp` 5 min | `POST /v1/auth/2fa/verify` only | Password correct and the user has 2FA |
| **Enrolment** | `sub`, `typ=enrol`, `exp` 15 min | `/v1/me/2fa/*` only | Password correct, the user holds a role from the 2FA list in §7.3 and has not enrolled |
| **User access** | `sub`, `typ=user`, `amr`, `exp` 15 min | user-scoped routes: `/v1/me*`, `/v1/accounts/{acc}/*` (authorised by account role or membership in one of the account's workspaces), `/v1/geo/*`, `/v1/invites/*` | Refresh without `ws` |
| **Workspace access** | `sub`, `typ=ws`, `ws`, `role`, `cap_ver`, `amr`, `exp` 15 min | everything a user token accepts **plus** `/v1/workspaces/{ws}/*` where `{ws}` equals the claim | Refresh with a `ws` the user is a member of |
| **Refresh** | opaque, 7 days, rotating, bound to the user (not a workspace), family id | `/v1/auth/refresh` only (via BFF cookie) | Login |

**Each tab holds exactly one access token.** A workspace token is a superset of a user token, so a workspace page calls `/v1/me`, the switcher, `/v1/accounts/{acc}/workspaces` and `/v1/geo/units` with the same token it uses for workspace data. Account-level writes (`campaign.create`, `campaign.archive`, top-up) are authorised by a DB lookup of the caller's account role at request time, never by the token's workspace role. `/v1/me` returns `{user, accounts: [{id, name, accountRole?, workspaces: [{id, slug, name, kind, status, role}]}]}`. A step-up token (below) is the one exception: it is requested for a single sensitive action, used once, and discarded; the tab keeps its normal token.

### 7.2 Login state machine
```mermaid
sequenceDiagram
  participant B as Browser
  participant W as web (BFF)
  participant A as api
  B->>W: POST /api/auth/login (email, password)
  W->>A: POST /v1/auth/login (X-Client-IP signed)
  alt 2FA enrolled
    A-->>W: 200 {mfaRequired:true, challenge}
    B->>W: POST /api/auth/2fa (challenge, code)
    W->>A: POST /v1/auth/2fa/verify
  else 2FA required, not enrolled
    A-->>W: 200 {enrolmentRequired:true, enrolToken}
    Note over B,A: /onboarding/2fa → BFF /api/auth/2fa/enrol → /v1/me/2fa/enrol (QR) → BFF /api/auth/2fa/enrol-confirm → /v1/me/2fa/confirm returns tokens to the BFF only
  end
  A-->>W: user access JWT + refresh
  W-->>B: Set-Cookie refresh (httpOnly, Secure, SameSite=Lax, Path=/api/auth)<br/>Set-Cookie sauti_csrf (readable, Path=/)<br/>Set-Cookie sauti_session=1 (hint only, Path=/)<br/>body: user access token (memory only)
  B->>W: POST /api/auth/refresh {ws} + X-Sauti-CSRF
  W->>A: POST /v1/auth/refresh {ws}
  A-->>W: workspace access JWT (+ rotated refresh)
  B->>A: GET /v1/workspaces/{ws}/contacts (Bearer)
  A->>A: verify sig/exp/typ, ws claim == path, role → capability, set_config(...)
  A-->>B: 200
```

### 7.3 Rules
- **Which workspace a tab uses.** Workspace pages read the slug from their URL (`/w/{slug}`); the candidate PWA uses `/m/{slug}` (the bare `/m` redirects to the last-used workspace stored in `localStorage`, or to a picker). The tab passes that **slug** on every refresh (`refresh {ws: slug}`; api resolves slug → id during the membership check, so no prior `/v1/me` call is needed), and two tabs on two workspaces never steal each other's context. Pages without a workspace (`/start`, `/account/*`) refresh with `ws` omitted and get a user token.
- **Token-issuing routes all go through the BFF**, so the refresh token never reaches JS: `login`, `2fa` (challenge verify), `2fa/enrol` + `2fa/enrol-confirm` (forced enrolment; `/v1/me/2fa/confirm` returns tokens only when called with an enrol token, and `204` with no tokens when a signed-in user enrols voluntarily), `invite-accept` and `password-reset` (both sign the user in, so both return tokens to the BFF), `refresh`, `logout`.
- **Refresh races.** Access tokens live in memory, so new tabs, reloads and expiries all refresh, and tabs share one cookie. Two defences: (1) **single-flight across tabs, keyed by the requested slug** (or `user` for workspace-less pages): the client takes a Web Locks lock named `sauti-refresh` (one refresh at a time reaches the BFF, because each rotates the shared cookie) and publishes the result on a `BroadcastChannel` tagged with its slug; tabs waiting for the same slug reuse it, tabs on other workspaces run their own refresh next, in turn. Tests: 5 tabs on one workspace → 1 refresh; 5 tabs across 3 workspaces → 3 serialised refreshes, each tab with its own workspace's token; (2) **server grace window**: a refresh token presented again within 30 s of its rotation returns the same successor instead of triggering reuse detection. Presentation after 30 s revokes the whole family (stolen-token defence). The MSW auth mock enforces both, so frontend tests fail if the client races.
- **CSRF.** All BFF auth routes check `Origin` against the web origin. Routes that act on an existing session (`refresh`, `logout`) also require the `X-Sauti-CSRF` header to equal the readable `sauti_csrf` cookie (double submit); `login` and `2fa` are exempt from the double submit (no session exists yet) and rely on the Origin check. `GET /login` sets `sauti_csrf` so it exists before the first session. API calls use bearer tokens, not cookies, so they are not CSRF-exposed.
- **Client IP.** Login and refresh reach api from BFF egress IPs, so api never rate-limits on the TCP peer for these routes. The BFF forwards the browser's IP in `X-Client-IP` with an HMAC signature (`X-Client-IP-Sig`, shared secret). Api trusts only signed values. Rate limits (identical in 01 §9.4, 04 §2 and D-13): **login** 10/min per (client IP, email) and 20/hour per account; **2FA verify** 5 per challenge; **refresh** 30/min per refresh family (never per IP, so a campaign office behind one carrier-NAT address is never throttled as a group).
- **Rendering model.** The refresh cookie is scoped to `/api/auth`, so page requests carry no credentials and workspace pages render client-side after the tab obtains a token. Server components serve the static shell, public pages (`/login`, `/join/:ws`) and fonts/CSS; all tenant data is fetched client-side. LCP is protected by a static shell with skeletons, parallel data requests and per-route code splitting (budget proven in Sprint 2 with the Lighthouse CI job, 03 §13).
- **2FA.** Required for anyone who holds, in any workspace or account, one of: OWNER, FINANCE, ACCOUNT_OWNER, ACCOUNT_ADMIN, PARTY_ADMIN, PLATFORM_ADMIN (the single list; 01 and 03 refer here). SMS OTP is a fallback. Enrolment issues 8 one-time recovery codes. If a user gains such a role mid-session, the next refresh returns `enrolmentRequired` and the app routes to `/onboarding/2fa`. **Step-up** (ownership transfer, member removal, export of the full contact list, platform-admin actions): the client calls `POST /v1/auth/step-up {code}` and receives a 5-minute `amr=stepup` access token for that action.
- **Refresh token storage.** Authoritative in Postgres `core.sessions(id, user_id, family_id, token_hash, successor_id, rotated_at, revoked_at, device, ip, last_seen_at)`, cached in Redis. The 30 s grace returns `successor_id`'s token, which is stored encrypted until the grace expires.
- **Pre-auth and cross-workspace lookups** (owned by a dedicated `svc_auth_definer` role with `BYPASSRLS`, because SECURITY DEFINER alone does not bypass FORCE RLS; same applies to Settings → Campaigns counts and account-level archive) (user by email or phone at login, invite by token, workspace by slug for `/join`, session by refresh-token hash, workspace slug → id + membership check during refresh) run through SECURITY DEFINER functions (`core.auth_lookup_user`, `core.invite_by_token`, `core.public_workspace_by_slug`, `core.session_by_token_hash`, `core.refresh_target(user_id, slug)`) returning only the fields needed, because FORCE RLS blocks them otherwise.
- **Sessions.** Each refresh family is a session (device, IP, last seen). Users list and revoke their own sessions from the account menu (03 §4).
- **Authorisation.** A NestJS guard reads the route's required capability (decorator) and calls `packages/rbac.access(role, cap)`; response serialisers apply the redaction rules (02 §5.3). The same package drives UI gating.
- **Field agents.** No JWT. The `field` service authenticates by `(phone_e164 from telco, PIN)` against its projection of agents; WhatsApp by verified sender number. Agent sessions are scoped to their assigned workspaces.

---

## 8. Core flows

### 8.1 Broadcast (SMS) end to end

```mermaid
sequenceDiagram
  participant W as web
  participant A as api
  participant DB as Postgres
  participant Q as Redis/BullMQ
  participant M as messaging worker
  participant G as Africa's Talking
  W->>A: POST /broadcasts/estimate {body, channel, audience}
  A->>DB: count via core.messageable_contacts()
  A-->>W: {estimateId, recipients, maxParts, costCents, gateway, expiresAt}
  W->>A: POST /broadcasts {.., estimateId, idempotency-key}
  A->>A: recompute; if recipients or cost exceed the reviewed estimate → 409 estimate-stale (UI re-reviews)
  A->>DB: messaging.request_broadcast(): broadcast + deliveries (QUEUED, capped at the reviewed recipient set)<br/>from messageable_contacts(); trigger re-checks is_messageable; wallet RESERVE = reviewed estimate
  A->>DB: outbox: broadcast.requested
  A-->>W: 202 {broadcast_id}
  DB-->>Q: outbox relay → enqueue dispatch batches (100/batch)
  M->>Q: take batch (per-tenant fair share, per-second gateway rate limit)
  M->>DB: is_messageable() per recipient, render merge tags, append STOP
  M->>G: send batch
  G-->>M: accepted ids
  G-->>M: DLR webhook (DELIVERED/FAILED)
  M->>DB: update delivery, outbox delivery.status-changed
  A-->>W: SSE: progress counters
```

Key properties: idempotency key on create (double-click safe); deliveries materialised once at send time (audit truth); rendering and segment counting use `packages/sms-codec` so billed parts equal estimated parts unless merge values changed in between (the reconciliation job alerts on any variance, R-5).

**Gateway failover:** a circuit breaker per gateway tracks error rate and latency over a 30 s window. Open circuit on AT → new batches route to Twilio; half-open probes every 15 s; the broadcast records per-delivery `gateway`.

**Failover never raises the tenant's bill (R-5).** The tenant is billed at the rate quoted in the estimate (the primary gateway's rate at send time). If failover routes part of a broadcast through a costlier gateway, Sauti absorbs the difference: the billing ledger records the tenant debit at the quoted rate and the provider cost separately, and the margin report shows the loss. If an estimate is made *while* the primary circuit is already open, it is quoted at the failover rate, and the composer says so ("Sending via Twilio at KES 0.95/part"). Invariant test: for any mix of gateways, tenant-billed ≤ estimate.

**Throughput (to be confirmed with AT before BE-1).** AT's bulk endpoint takes many recipients per call only when they receive the **same text**. Personalised bodies (`{first_name}`) need one request per recipient (or per group of recipients with identical rendered text).

| Message type | Calls needed for 50,000 msgs/h | At 200 calls/min (PRD v1.0 figure) |
|---|---|---|
| Identical body, 100 recipients/call | 500/h ≈ 9/min | ~1.2M msgs/h platform-wide |
| `{ward}` only (grouped by ward) | ≈ wards × batches, small | close to bulk |
| `{first_name}` (per recipient) | 50,000/h ≈ 834/min | **~12,000 msgs/h platform-wide** |

So the 50k/h per-tenant NFR holds for identical or ward-grouped messages, and for personalised messages only if AT grants ≥ ~1,000 calls/min. Actions: negotiate the enterprise call rate with this table in hand (long-lead item, 05); the dispatcher groups recipients by identical rendered text automatically; the composer shows "Personalised: estimated finish in N min" for large audiences. If AT cannot reach the rate, the PRD default template drops `{first_name}` for large broadcasts (product decision at that point).

**Fair share:** dispatch workers pull round-robin across workspaces with active broadcasts, so one Governor's 500k blast cannot starve an MCA's 800-recipient rally reminder. ETAs in the delivery report are computed from the current share, not promised.

### 8.2 USSD field log

```mermaid
sequenceDiagram
  participant P as Agent phone
  participant AT as Africa's Talking
  participant F as field service
  participant R as Redis
  participant DB as Postgres
  P->>AT: *384#
  AT->>F: POST /ussd {sessionId, phoneNumber, text=""}
  F->>R: create session (TTL 180s)
  F-->>AT: "CON Sauti Campaign Tools.\nEnter your 6-digit PIN:"
  P->>AT: 482913
  AT->>F: text="482913"
  F->>DB: verify PIN hash (argon2id) for phone
  F-->>AT: "CON Select Campaign:\n1. Ekusi Lore Senate 2027"
  Note over P,F: log type → contacts → sentiment (menu from ussd-menu.v1.json)
  F->>DB: insert field_log (+ outbox field-log.created)
  F-->>AT: "END Logged! Canvassing: 47 contacts, Positive. Ward: Kalokol Central."
```

The handler is a pure state machine interpreting `contracts/field/ussd-menu.v1.json`: `(state, input) → (nextState, screenText, effects)`. The web simulator (F-05 AC-6) runs the same spec through the `field` sandbox endpoint, so training reflects production exactly. Ward comes from the agent's assignment for USSD, from location share for WhatsApp.

### 8.3 Real-time updates to the browser
- api exposes `GET /v1/workspaces/{ws}/stream` (Server-Sent Events). The browser uses a **fetch-based SSE client** (`fetch` + `eventsource-parser`, 03 §2) rather than native `EventSource`, because it can send `Authorization: Bearer …` and control reconnection: on every reconnect it uses the current (refreshed) access token and sends `Last-Event-ID`; api replays missed events from the Redis Stream since that id (streams retain 24 h). Nothing secret ever goes in a URL, and reconnects never reuse a spent credential.
- **Broadcast topic contract (choice b):** `broadcast:{id}` on the main connection carries only coalesced counters (`queued, sent, delivered, failed, read`, ≤ 1/s), resumable like every other topic. The delivery report refetches the visible page of `GET /broadcasts/{id}/deliveries` on each counter event (debounced to 2 s) and on `resync`. Per-recipient events stay internal to messaging (`ws:{id}:brd:{id}` is not exposed to browsers). Payload schemas: `contracts/sse/broadcast-progress.v1.json`.
- Subscription: `GET /stream?topics=field-logs,incidents,broadcast:brd_123,imports,notifications`. Topics are filtered server-side by capability, and user-addressed events (`notifications`) carry `recipientUserId` and are delivered only to that user's connections (payload-free "refetch" pings otherwise) (e.g. `incidents` needs `fieldops.read`). Events come from the workspace's `ws:{id}:live` stream; the SSE `id` is the Redis stream id, so `Last-Event-ID` resumes every topic at once. If the id is older than the 24 h retention, the server sends a `resync` event and the client refetches its queries.
- Lifetime: the server closes the stream at the access token's `exp`, and immediately when the member's `cap_ver` changes or the membership is removed (it subscribes to `membership.changed`). The client reconnects with a fresh token, which re-runs authorisation.
- api instances subscribe to the relevant Redis Streams and fan out only events whose `workspace_id` matches the connection's token.
- SSE over HTTP/2 through Cloudflare; heartbeats every 15 s; client reconnects with `Last-Event-ID`. Fallback: TanStack Query polling at 15 s when SSE fails twice.
- Why SSE, not WebSockets: one-directional server → client, plain HTTP auth, no sticky sessions needed, works on flaky mobile networks with automatic resume.

### 8.4 Import
web uploads the CSV directly to a signed GCS URL → `POST /imports` with the object key, column mapping and attestation → api worker streams the file (no full load in memory), validates rows with `packages/phone-ke`, dedupes against existing phones (including REVOKED), writes in batches of 1,000, emits progress over SSE, produces a downloadable rejected-rows CSV, and calls `messaging.request_transactional(kind = OPTIN_REQUEST)` for each new PENDING contact: the only message kind allowed to PENDING contacts, at most once per contact per 30 days, never to REVOKED or OPTED_OUT or account-suppressed phones.

### 8.5 STOP / opt-out (two-way path)
**Reply path.** Broadcasts go out from a CA-approved **alphanumeric sender ID** (e.g. `EKUSI2027`), which recipients cannot reply to. So opt-out and double-opt-in replies use a **two-way shortcode** that Sauti procures through AT (shared across tenants, long-lead item in 05). The opt-out line is a workspace template rendered with that shortcode, default ` STOP? SMS STOP to {shortcode}` (length depends on the shortcode, so `sms-codec` takes the rendered suffix as a parameter, never a hard-coded 23-char string). Double opt-in reads "Reply YES to {shortcode} to get updates from {campaign}". The design's ` Reply STOP to opt out.` is a copy delta. Attribution of an inbound STOP/YES to a workspace is by the phone's most recent outbound message (04 §6.4).

**Telco blocks.** AT delivery statuses that mean the subscriber has blocked promotional SMS at the network (do-not-disturb / blacklist statuses) mark the delivery FAILED with reason `TELCO_DND` and add a `CAMPAIGNS`-scope suppression with reason `TELCO_DND`, so the platform stops paying to send to them; the contact's consent status is left unchanged (it is not their withdrawal through Sauti) and the Supporters detail shows "Blocked at network". Imports report such phones as `telco-blocked` (kept, not rejected), never as `previously-revoked`. A `TELCO_DND` suppression expires after 90 days (the next send re-tests it) or is removed immediately when the person completes a data-subject opt-in.

AT inbound SMS webhook (shortcode) → messaging normalises keyword (`STOP`, `STOP ALL`, `UNSUBSCRIBE`, `ACHA`, `SITAKI` and configured variants) → immediately calls `core.record_stop()` (a wrapper over `core.revoke`, which is the single writer of REVOKED for every actor, 04 §3.2): in one transaction (as a `BYPASSRLS` definer role) it adds `(account, phone_hash)` to the suppression list (campaign workspaces of that account) or, for a reply to a casework message, an office-workspace suppression; sets matching contacts to REVOKED with a consent-ledger row citing the inbound message; writes `consent.changed` to the outbox → api only reacts (cache invalidation, notifications) → `STOP_CONFIRMATION` SMS ("You will receive no further messages from {campaign}.").

### 8.6 M-Pesa verification
payments receives Daraja C2B confirmation callbacks (validated by source IP allowlist + shared secret path), stores `(trans_id, amount, msisdn as received, time, bill_ref)`. Safaricom has masked or hashed the MSISDN in C2B callbacks in recent API versions, so **matching is by transaction id + amount only**; the phone (if usable) is just a hint for suggesting a donor. Verify this against the current Daraja docs at integration. Donation logging calls `payments.verify(trans_id, amount)` → `matched | pending | not_found | amount_mismatch | already_linked` (`pending` = no confirmation yet; becomes `not_found` after 10 min). Missed callbacks are recovered with Daraja's **Transaction Status API**, which is asynchronous: payments submits the query (initiator credentials from Secret Manager) and receives the answer on its `ResultURL` callback, usually within seconds; `verify` returns `pending` until then. C2B external validation must be activated by Safaricom for each paybill (onboarding step in 05). Unmatched payments older than 1 h surface in the Reconciliation modal.

---

## 9. Geo-intelligence

- **Source data:** IEBC boundaries (shapefiles) for counties/constituencies/wards, polling station list with codes and registered voters. Seeded by a versioned pipeline in `services/geo/seed/` that validates counts and topology and writes a new `boundary_year`.
- **Point resolution:** `ST_Contains` on ward polygons with GiST index; p95 < 200 ms.
- **Cartogram layouts:** the design's hex map is a cartogram, not a geographic map. Layouts are precomputed per parent unit (county → its constituencies, constituency → its wards, ward → its polling stations) by a deterministic algorithm (column per constituency, wards stacked, odd columns offset half a hex, ordering by centroid west→east and north→south). Stored as `(unit_id, q, r)` hex coordinates; the web renders SVG hexes. Variable counts (Nairobi: 17 constituencies, 85 wards) are handled by the same algorithm; tests assert no overlaps and stable output.
- **Layer metrics:** analytics computes `ward_daily_metrics(ws, ward, date, contacts, opted_in, sms_sent, sms_delivered, field_logs, active_agents, events, attendance_rate, coverage)`. The map endpoint returns per-unit aggregates for the requested level, layer and date range in one call. Colour thresholds come from `contracts/geo/layers.v1.json`.
- **Coverage definition (deterministic, documented):** `coverage = sum(field_logs.contacts_reached where log_type = CANVASSING, in window) / registered_voters(unit)`, capped at 100%. Agents report counts, not identities, so this is **not deduplicated** (two visits to the same household count twice). The tooltip says exactly that, so the number is defensible and nobody mistakes it for unique reach. Identity capture is out of scope at MVP.
- **Boundary view (later, D-08):** MapLibre GL with PostGIS vector tiles (`ST_AsMVT`) as an alternative "real map" view, Phase 3.

---

## 10. LLM usage

All model calls go through `services/llm` (contract `contracts/internal/llm.v1.yaml`). No other service talks to a model provider.

| Use | Endpoint | Input | Output | Guardrails |
|---|---|---|---|---|
| Draft / rewrite message (F-15) | `draftMessage` | draft text, audience summary (counts only), language, tone | 1–3 variants + segment counts | No PII in prompt; output passed through `sms-codec`; banned-content filter (hate speech, incitement, false electoral info) |
| Daily briefing (F-17) | `dailyBriefing` | aggregated metrics from `analytics.briefing_facts` (no names except agent first names and ward names) | recommendation, wins, momentum | Every numeric claim must match a fact ID; a deterministic validator rejects outputs citing numbers not in the input |
| Ask why | `explainBriefing` | briefing + facts | short explanation with fact references | Same validator |

Provider adapter is pluggable. Per Amoni's standing rule, the default adapter shells out to local Claude Code during development; the production adapter (hosted API vs other) is open decision **D-04**. Default model: best available Claude model at build time, no silent downgrades. Evals live in `services/llm/evals/` with pass thresholds (04 §10).

---

## 11. Deployment topology

```mermaid
flowchart TB
  CF[Cloudflare<br/>DNS · TLS 1.3 · WAF · DDoS]
  subgraph Vercel or GKE, see D-05
    WEB[web]
  end
  subgraph GCP region per D-05
    LB[HTTPS LB]
    subgraph GKE
      API[api ×3-10 HPA]
      APIW[api-worker ×2-6]
      MSG[messaging-workers ×2-20 HPA on queue depth]
      MSGH[messaging-webhooks ×2]
      FLD[field ×2-6]
      GEO[geo ×2]
      PAY[payments ×2]
      ANA[analytics ×1-2]
      LLM[llm ×1-2]
    end
    SQL[(Cloud SQL PG16+PostGIS<br/>primary + HA + read replica)]
    RED[(Memorystore Redis HA)]
    GCS[(GCS: imports, exports, archive PDFs)]
    SM[Secret Manager]
  end
  CF --> WEB
  CF --> LB
  WEB --> LB
  LB --> API
  LB --> FLD
  LB --> MSGH
  LB --> PAY
  API --> SQL
  API --> RED
  MSG --> RED
  FLD --> RED
  ANA --> SQL
```

- Environments: `local` (docker compose: Postgres+PostGIS, Redis, MailHog, AT sandbox), `staging` (full stack, AT/Twilio/WA sandboxes, Daraja sandbox), `production`.
- Deploys: each service builds its own image on path-filtered CI; Helm per service; progressive rollout (10% → 100%) with automatic rollback on error-rate SLO breach.
- Migrations: owned per schema, run by the owning service's migration job before rollout; expand → migrate → contract, never destructive in one release.
- **Election freeze:** no deploys from T−72 h to T+48 h around election day except approved hotfixes.

---

## 12. Observability

- **Logs:** structured JSON; every line carries `ws`, `account`, `trace_id`, `service`. Phone numbers logged only as salted hashes.
- **Traces:** OpenTelemetry from web BFF through api, queues (trace context in job data) and gateways.
- **Metrics (Prometheus/Grafana):** API latency histograms per route; queue depth and age per queue; msgs/s per gateway; DLR lag; USSD hop latency; SSE connection count; estimate-vs-billed variance; consent-gate rejections (must be zero from audience path, non-zero only from the dispatch-time recheck).
- **SLOs + alerts:** API read p95 < 200 ms; USSD hop p95 < 800 ms; DLR lag < 30 s; field log → stream < 5 s; any `consent_required` exception from the trigger pages on-call (it means an upstream check failed).
- **Synthetic probes:** every 5 min in production: a test workspace runs a USSD session against the AT sandbox, sends a 1-recipient broadcast to an internal number, and measures end-to-end latencies.

---

## 13. Security

| Threat | Control |
|---|---|
| Cross-tenant read | Token `ws` vs path check → 404; RLS; cache key prefix lint; isolation test suite runs every endpoint as a foreign tenant (04 §12) |
| Consent bypass | DB trigger + dispatch-time recheck; no API to set REVOKED → OPTED_IN without data-subject evidence |
| Stolen session | Short access TTL, rotating refresh with reuse detection (30 s grace for tab races), 2FA for sensitive roles, session list with revoke in the account menu |
| Webhook spoofing | AT: IP allowlist + signed callback path token; WA: `X-Hub-Signature-256` HMAC; Daraja: IP allowlist + secret path |
| USSD PIN brute force | argon2id hashes; 3 failures → 15-min lock + coordinator alert; per-phone and per-IP rate limits |
| Data exfiltration by insiders | Exports capability-gated, audit-logged, watermarked with user + timestamp; bulk export alerts to OWNER |
| Injection / XSS | Parameterised queries only (Kysely/pg); React escaping; strict CSP; no `dangerouslySetInnerHTML` outside the sanitised template preview |
| Prompt injection via contact data | Prompts receive aggregates, not free text, except the user's own draft; outputs validated |
| Secrets | GCP Secret Manager via workload identity; nothing in env files committed; gitleaks in pre-commit and CI |
| DPA erasure | `contact.erased` event cascades to all schemas; the erasure job proves completion by querying each schema for the contact ID and phone hash and writes a receipt. **Exemption:** if the person had opted out, the keyed-hash row in `core.suppressions` is kept (and excluded from the proof), because honouring the opt-out requires remembering it; it holds no name or number, only an HMAC. The receipt states this, and it is in the D-05 legal-review scope. Without it, an erased person could be re-imported and messaged (R-2) |

---

## 14. Failure modes and degradation

| Failure | Effect | Behaviour |
|---|---|---|
| AT outage | SMS + USSD | SMS fails over to Twilio in ≤ 30 s. USSD has no failover (telco-bound): WhatsApp bot remains; banner on Field Ops; agents notified by SMS via Twilio to use WhatsApp |
| WhatsApp API outage | WA broadcasts, bot | WA deliveries retry with backoff for 6 h then FAIL; composer warns; Both-channel sends continue on SMS |
| Redis down | Queues, sessions, SSE, rate limits | API serves reads; writes needing queues return 503 with retry-after; USSD replies "Service busy, try again in 5 min" (END); no message is ever sent twice (idempotent deliveries) |
| Read replica down | Dashboards | analytics serves last cached read models with staleness badge |
| Primary DB failover | All writes, ~1–5 min | Requests retry with jitter; UI shows reconnecting state; outbox guarantees no lost events |
| geo down | Pickers, map, WA location resolve | api uses cached hierarchy (immutable); WA logs fall back to agent's assigned ward |
| llm down/slow | AI rewrite, briefing | Buttons show "AI unavailable"; yesterday's briefing shown with date; core flows unaffected |
| Gateway accepted but no DLR | Deliveries stuck SENDING | After 24 h mark `UNKNOWN`, excluded from delivery-rate denominator, shown separately |

---

## 15. Environments, tooling, conventions

- Node LTS, TypeScript strict everywhere, pnpm, Turborepo remote cache.
- DB access: Kysely (typed SQL) with plain SQL migrations (node-pg-migrate) per schema. Rationale: RLS `SET LOCAL` per transaction, partitioned tables and PostGIS functions are first-class in SQL; heavy ORMs fight all three.
- IDs: ULIDs with type prefixes in the API (`ctc_`, `brd_`, `ws_`), UUID storage.
- Time: `timestamptz` everywhere, UTC in storage, Africa/Nairobi in presentation.
- Money: integer cents (`amount_cents bigint`, currency `KES`); never floats.
- Phones: stored E.164; logs and analytics use salted SHA-256 hashes.
- Pre-commit: lint, typecheck (affected), gate tests (< 2 s per affected package), gitleaks, contract validation.

---

## 16. Open architecture decisions
Tracked in [06-DECISIONS.md](06-DECISIONS.md): D-03 tenancy model (default set), D-04 LLM provider in production, D-05 hosting and data residency, D-13 rate limits.
