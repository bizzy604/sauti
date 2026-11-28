# Sauti — Backend Design & Build Document v1.0

> Every backend service: data, APIs, jobs, integrations, tests. The backend implements the contracts the frontend was built against (frontend-first, see [05-DELIVERY-PLAN.md](05-DELIVERY-PLAN.md)). Architecture context: [02-SYSTEM-DESIGN.md](02-SYSTEM-DESIGN.md).
> Status: DRAFT for Amoni's review · 2026-11-28

---

## 1. Conventions (all services)

| Concern | Standard |
|---|---|
| Language/runtime | TypeScript strict, Node LTS |
| HTTP framework | NestJS with the Fastify adapter (PRD stack); workers are NestJS standalone apps consuming BullMQ |
| DB access | Kysely (typed SQL builder) + plain SQL migrations per schema (`node-pg-migrate`) |
| Validation | zod schemas generated from `contracts/` into `packages/contracts-ts`; request bodies validated at the edge |
| Queues | BullMQ on Redis; one queue per job type; job data always includes `workspaceId`, `traceId` |
| Events | Transactional outbox table per schema → relay → Redis Streams (02 §5.2) |
| IDs | UUID v7 in DB; prefixed ULID-style public IDs in API (`ctc_…`) via a codec |
| Money | `bigint` cents, `currency char(3) default 'KES'` |
| Time | `timestamptz`, UTC stored; EAT only at presentation |
| Phones | `phone_e164 text` + `phone_hash bytea` (HMAC-SHA256 with per-environment key) for logs/analytics/suppression |
| Errors | RFC 9457 problem+json, stable `type` URIs |
| Logging | pino JSON, `ws`, `account`, `trace_id`, never raw phones/PINs/tokens |
| Config | env vars injected from Secret Manager; `config.schema.ts` validated at boot (fail fast) |

Service skeleton (every service):
```
services/<name>/
├── src/{main.ts, modules/<domain>/{*.controller.ts,*.service.ts,*.repo.ts,*.spec.ts}, workers/, db/}
├── migrations/            # only this service's schema
├── test/{integration/, contract/, fixtures/}
├── evals/                 # services with model calls only
├── Dockerfile · README.md · package.json · config.schema.ts
```

---

## 2. Request lifecycle (api)

1. Fastify receives request → `trace_id` assigned/propagated.
2. **AuthGuard**: verify RS256 JWT (`kid` → JWKS cached), `exp`, `ws` claim equals `:ws` path param (mismatch → **404**), `cap_ver` current (else 401 `token-stale` → client refreshes).
3. **CapabilityGuard**: route decorator `@Requires('supporters.write')` → `rbac.can(role, cap)`; denied → 403 (the user is a member, so existence is not secret).
4. **RateLimitGuard**: Redis sliding windows per user and per workspace (reads 300/min per user, 1,200/min per workspace; writes 60/min per user, 300/min per workspace). Auth routes: login 10/min per (signed client IP, email) and 20/hour per account; 2FA verify 5 per challenge; refresh 30/min per refresh family (never per IP). Public `/v1/join`: per-workspace opt-in SMS caps (01 F-19). D-13; single source 02 §7.3.
5. **TenantTx interceptor**: decodes the public ids (`ws_…`, `usr_…`) to uuids from the verified token, opens a transaction and runs `select set_config('app.current_workspace_id', $1, true), set_config('app.current_user_id', $2, true)` first (`SET LOCAL` cannot take bind parameters). User-scoped routes (`/v1/me*`, `/v1/accounts/*`) set only the user id. Every repo call runs in this transaction.
6. Handler → repo (Kysely) → RLS applies.
7. **Redaction serializer**: response DTO fields annotated `@Redact('contact.phone')` masked per role.
8. **AuditInterceptor**: for mutating routes, writes `audit.events` row (before/after JSON diff, IP, UA) in the same transaction.
9. Outbox rows written in the same transaction for any emitted events.

---

## 3. Database

### 3.1 Schemas and roles
| Schema | Owner role | Other grants |
|---|---|---|
| `core` | `svc_api` | `svc_messaging`: EXECUTE on `core.messageable_contacts`, `core.is_messageable`, `core.record_stop`, `core.confirm_optin`, `core.record_optout`, `core.confirm_reoptin`, `core.join_request`, `core.telco_block` only (all owned by `svc_consent_definer`). Auth and cross-workspace lookups are owned by `svc_auth_definer` (BYPASSRLS), 02 §7.3 |
| `messaging` | `svc_messaging` | `svc_api`: SELECT on broadcast/delivery read views and `messaging.wallet_balance`; EXECUTE on `messaging.request_broadcast`, `messaging.request_transactional`, `messaging.stop_broadcast` |
| `field` | `svc_field` | `svc_api`: SELECT on read views (logs, incidents); EXECUTE `field.escalate_incident`, `field.ack_incident`, `field.close_incident`, `field.reset_pin`; `svc_messaging`: EXECUTE `field.ack_incident` (ACK replies). Field → api writes (attendance, lockout alerts) go through events `attendance.reported`, `agent.locked` (02 §5.2), never grants |
| `geo` | `svc_geo` (migration only) | SELECT to all service roles; **no** INSERT/UPDATE/DELETE for any runtime role |
| `payments` | `svc_payments` | `svc_api`: EXECUTE `payments.verify`, `payments.match` |
| `analytics` | `svc_analytics` | `svc_api`: SELECT |
| `llm` | `svc_llm` | — |
| `audit` | `svc_audit_writer` (INSERT only, used by all) | `svc_api`: SELECT for export; nobody has UPDATE/DELETE |

All tenant-scoped tables: `workspace_id uuid not null`, RLS enabled + forced, policy `tenant_isolation` (02 §6.3). Cross-schema reads happen only through the listed functions/views; a CI check queries `information_schema.role_table_grants` and fails on any grant not in this table.

### 3.2 `core` (api)

```sql
create type core.role as enum ('OWNER','MANAGER','FINANCE','COORDINATOR','VIEWER');
create type core.consent_status as enum ('OPTED_IN','PENDING','OPTED_OUT','REVOKED');
create type core.channel as enum ('SMS','WHATSAPP');   -- defined in core so core functions do not depend on messaging migrations; messaging reuses it
create type core.consent_channel as enum ('SMS','FORM','IN_PERSON','WHATSAPP','USSD');
create type core.contact_source as enum ('IMPORT','MANUAL','FORM','USSD','WHATSAPP','RESUME','CRM');
create type core.position as enum ('GOVERNOR','SENATOR','WOMAN_REP','MP','MCA');
create type core.scope_level as enum ('COUNTY','CONSTITUENCY','WARD');
create type core.workspace_kind as enum ('CAMPAIGN','OFFICE');
create type core.workspace_status as enum ('ACTIVE','ARCHIVED');

-- Principal (candidate / organisation). Groups workspaces, billing and the suppression list. Not a data boundary.
create table core.accounts (
  id uuid primary key, name text not null, party_org_id uuid,          -- F-13
  plan text not null default 'standard', created_at timestamptz not null default now()
);

-- THE tenant and RLS boundary. CAMPAIGN = one seat in one cycle; OFFICE = casework.
create table core.workspaces (
  id uuid primary key, account_id uuid not null references core.accounts,
  slug text unique not null, name text not null,
  kind core.workspace_kind not null, status core.workspace_status not null default 'ACTIVE',
  position core.position,              -- CAMPAIGN only
  scope_level core.scope_level,        -- CAMPAIGN only
  scope_unit_id uuid not null,         -- geo county/constituency/ward id (OFFICE: the official's area)
  boundary_year int not null,
  election_date date,                  -- days to poll; default 2nd Tuesday of August of the election year
  office_title text, candidate_name text,   -- templates, greetings
  resumed_from uuid references core.workspaces,
  settings jsonb not null default '{}',     -- compliance thresholds, fundraising goal, USSD code, AI on/off
  archived_at timestamptz, created_at timestamptz not null default now()
);
-- one ACTIVE workspace per seat per account (01 F-01 AC-6)
create unique index one_active_seat on core.workspaces(account_id, kind, coalesce(position::text,''), scope_unit_id) where status = 'ACTIVE';

create table core.users (
  id uuid primary key, email citext unique, phone_e164 text unique, name text,
  password_hash text not null,        -- argon2id
  totp_secret_enc bytea, totp_enrolled_at timestamptz, recovery_codes_hash text[],
  created_at timestamptz not null default now()
);

create table core.memberships (
  workspace_id uuid references core.workspaces, user_id uuid references core.users,
  role core.role not null, cap_ver int not null default 1,
  status text not null default 'ACTIVE', invited_by uuid, last_active_at timestamptz,
  primary key (workspace_id, user_id)
);

create table core.contacts (
  id uuid primary key, workspace_id uuid not null,
  first_name varchar(100) not null, last_name varchar(100), email varchar(255),
  phone_e164 text not null, phone_hash bytea not null,
  ward_id uuid, polling_station_id uuid,
  tags text[] not null default '{}',
  consent_status core.consent_status not null default 'PENDING',
  consent_at timestamptz, consent_channel core.consent_channel, consent_evidence_id uuid,
  source core.contact_source not null,
  whatsapp_opt_in_at timestamptz, whatsapp_opt_in_evidence jsonb,   -- WhatsApp-specific opt-in (D-17)
  reoptin_requested_at timestamptz,                                -- data-subject re-opt-in window
  telco_blocked_at timestamptz,                                    -- "Blocked at network" display
  search tsvector generated always as (to_tsvector('simple', coalesce(first_name,'')||' '||coalesce(last_name,'')||' '||phone_e164)) stored,
  deleted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index contacts_phone_uniq on core.contacts(workspace_id, phone_e164);  -- includes soft-deleted: re-adding offers restore
create index contacts_ws_consent on core.contacts(workspace_id, consent_status) where deleted_at is null;
create index contacts_ws_ward on core.contacts(workspace_id, ward_id) where deleted_at is null;
create index contacts_tags on core.contacts using gin(tags);
create index contacts_search on core.contacts using gin(search);

-- Append-only consent history; contacts.consent_status is a projection of the latest row.
create table core.consent_ledger (
  id uuid primary key, workspace_id uuid not null, contact_id uuid not null,
  from_status core.consent_status, to_status core.consent_status not null,
  channel core.consent_channel not null, evidence jsonb not null,   -- inbound msg id, form submission id, attestation, staff note
  actor text not null,   -- user:<id> | system:stop | system:double-optin | system:import | system:resume
  at timestamptz not null default now()
);

-- Account members: who may create/archive workspaces in an account (the first one is invited by provisioning).
create type core.account_role as enum ('ACCOUNT_OWNER','ACCOUNT_ADMIN');
create table core.account_members (
  account_id uuid references core.accounts, user_id uuid references core.users,
  role core.account_role not null, created_at timestamptz not null default now(),
  primary key (account_id, user_id)
);

-- Suppression. scope CAMPAIGNS = all CAMPAIGN workspaces of the account (R-2);
-- scope WORKSPACE = one workspace only (a STOP replying to casework SMS in an OFFICE workspace).
create table core.suppressions (
  account_id uuid not null, phone_hash bytea not null,
  scope text not null check (scope in ('CAMPAIGNS','WORKSPACE')), workspace_id uuid,  -- set when scope = WORKSPACE
  reason text not null check (reason in ('STOP','STAFF_WITHDRAWAL','WA_OPTOUT','TELCO_DND')),
  source_workspace_id uuid not null, inbound_id uuid, expires_at timestamptz,   -- expires_at set only for TELCO_DND (90 days)
  at timestamptz not null default now(),
  unique nulls not distinct (account_id, phone_hash, scope, workspace_id, reason)   -- PG15+; a TELCO_DND row and a STOP row coexist
  -- precedence: any non-TELCO_DND row makes the phone `previously-revoked`; a TELCO_DND-only phone is `telco-blocked`;
  -- the expiry job deletes only TELCO_DND rows past expires_at, never STOP/withdrawal rows
);
```
`core.suppressions` is not workspace-scoped. It is never exposed through the API and is read only by SECURITY DEFINER functions (`is_messageable`, create/import checks); request roles have no privileges on it.

**Consent transitions** (trigger `core.enforce_consent_transition`). Every allowed change writes a ledger row in the same transaction; anything not listed is rejected with `consent-transition-forbidden`. "DS-initiated" means the data subject started it (public opt-in form or SMS keyword) and confirmed with YES; evidence must reference that inbound message.

| From \ To | `OPTED_IN` | `PENDING` | `OPTED_OUT` | `REVOKED` |
|---|---|---|---|---|
| *(create)* | staff with `IN_PERSON` evidence note | import, manual "send opt-in", form, USSD/WA, CRM intake without consent | staff records a refusal | staff import/create of an account-suppressed phone is rejected `previously-revoked`; a **data-subject** form or keyword from a suppressed phone creates the contact as `REVOKED` with `reoptin_requested_at` set (re-opt-in path below) |
| `OPTED_IN` | no-op | forbidden | forbidden (withdrawal after opting in is REVOKED) | STOP, or staff records withdrawal with evidence |
| `PENDING` | YES reply (`system:double-optin`), or staff `IN_PERSON` evidence | no-op | NO/LA reply, or staff records refusal | STOP |
| `OPTED_OUT` | DS-initiated, or staff `IN_PERSON` evidence | forbidden (no re-asking) | no-op | STOP |
| `REVOKED` | DS-initiated only: YES to a `REOPTIN_REQUEST` (also deletes the suppression row) | forbidden | forbidden | no-op |

Gate tests cover all 20 cells (4 create rows + 16 pairs), for allowed and rejected actors.

**Every move to REVOKED goes through one function**, `core.revoke(ws, contact_or_phone_hash, actor, evidence)` (owner `svc_consent_definer`, `BYPASSRLS`): STOP replies, staff-recorded withdrawals and WhatsApp opt-out keywords all call it, and it always writes the suppression row (scope by workspace kind) plus the ledger rows. `core.record_stop` is a thin wrapper that calls it with the inbound message as evidence. A direct `UPDATE … SET consent_status = 'REVOKED'` by any other role is rejected by the transition trigger. Test: staff-revoke in workspace A → resume to B → re-import the phone into B → `previously-revoked`.

**Data-subject re-opt-in** (the only way out of REVOKED, and the DS path out of OPTED_OUT; R-2):
1. The person submits the public form (`POST /v1/join/{slug}`) or texts the opt-in keyword (`JOIN {KEYWORD}`, e.g. `JOIN LORE`, configured per workspace, printed on the form and campaign materials) to the shortcode.
2. That submission/inbound message is stored as evidence. The contact (existing, or created as REVOKED for a suppressed phone) gets `reoptin_requested_at = now()`; its status does not change yet.
3. messaging sends a `REOPTIN_REQUEST` ("You asked to get updates from {campaign}. Reply YES to {shortcode} to confirm."). This kind is allowed to suppressed phones, but **only** within 15 minutes of that evidence, at most once per 24 h per phone.
4. A YES within 48 h calls `core.confirm_reoptin(ws, phone_hash, inbound_id)`: REVOKED/OPTED_OUT → OPTED_IN (actor `system:double-optin`, evidence = both messages) and the suppression row is deleted. No reply: nothing changes.
The consent suite covers both the form and keyword paths, the 15-minute window, and a YES with no pending request (ignored).

**WhatsApp opt-in** is tracked separately: `contacts.whatsapp_opt_in_at` + `whatsapp_opt_in_evidence jsonb`, set only with evidence naming WhatsApp (inbound WhatsApp message, public-form WhatsApp checkbox, staff in-person note naming WhatsApp); cleared by REVOKED. `messageable_contacts` and `is_messageable` take a `channel` argument; for `WHATSAPP` they additionally require `whatsapp_opt_in_at is not null`.

**Messageability functions (the R-1 contract):**
```sql
create function core.is_messageable(p_ws uuid, p_contact uuid, p_channel core.channel default 'SMS') returns boolean
language sql stable security definer set search_path = core as $$
  select exists (
    select 1 from core.contacts c join core.workspaces w on w.id = c.workspace_id
    where c.workspace_id = p_ws and c.id = p_contact
      and c.consent_status = 'OPTED_IN' and c.deleted_at is null and w.status = 'ACTIVE'
      and (p_channel = 'SMS' or c.whatsapp_opt_in_at is not null)
      and not exists (select 1 from core.suppressions s
                      where s.account_id = w.account_id and s.phone_hash = c.phone_hash
                        and ((s.scope = 'CAMPAIGNS' and w.kind = 'CAMPAIGN')
                          or (s.scope = 'WORKSPACE' and s.workspace_id = w.id)))
  ) $$;

create function core.messageable_contacts(p_ws uuid, p_audience jsonb, p_channel core.channel default 'SMS')
returns table(contact_id uuid, phone_e164 text, first_name text, ward_name text)
language sql stable security definer set search_path = core as $$ ... $$;
-- audience = {all:true} | {wards:[uuid], tags:[text], tagsMode:'any'|'all'} | {segmentId} | {contactIds:[uuid]} | {selectionToken}
-- always ANDs the is_messageable conditions; wards limited to the workspace's scope units
```
`core.record_stop(ws, phone_hash, inbound_id)` (wrapper over `core.revoke`, which is the single writer of REVOKED for every actor) It is owned by `svc_consent_definer`, a role with `BYPASSRLS` (it must update contacts in several workspaces; under FORCE RLS a normal definer would see only one). It inserts the suppression row (scope `CAMPAIGNS` if `ws` is a campaign workspace, `WORKSPACE` if it is an office workspace), moves every matching contact in the covered workspaces to REVOKED with a ledger row (actor `system:stop`, evidence = the inbound message), and writes `consent.changed` to the outbox, all in one transaction. The function body is reviewed like a migration and covered by the consent suite.

Other `core` tables (columns abbreviated; all with `workspace_id` + RLS):
- `invites(id, account_id, workspace_id?, email|phone, account_role?, role?, token_hash, expires_at, accepted_at, revoked_at)`: account invites (first owner, account admins) have `workspace_id` null; workspace invites set `role`. RLS: tenant policy for workspace invites, account-member policy for account invites.
- `tags(workspace_id, name)`; `segments(id, name, audience jsonb, created_by)`; `selections(token, audience jsonb, count, expires_at)`
- `imports(id, object_key, mapping jsonb, attested_by, attested_at, status, totals jsonb, rejected_object_key)`
- `agents(id, contact_id?, name, phone_e164, role enum(CANVASSER,ORGANISER,FIELD_COORDINATOR,DRIVER), ward_id, status enum(INVITED,ACTIVE,INACTIVE), onboarding jsonb, invited_at)`
- `ward_targets(workspace_id, ward_id, target_agents)` (overrides of the default formula)
- `events(id, type enum(RALLY,BARAZA,DOOR_TO_DOOR,FUNDRAISER,PRESS), title, starts_at, ward_id, expected int, organiser_agent_id, rsvp_count int, actual_attendance int?, attendance_logged_at, candidate_confirmed_at)`; `event_logistics(id, event_id, label, owner, done, position)`
- `issues(id, number int, category enum(ROAD,WATER,SCHOOL,HEALTH,SECURITY,BURSARY,OTHER), title, ward_id, contact_id, status enum(NEW,TRIAGED,IN_PROGRESS,RESOLVED), priority enum(HIGH,MEDIUM,LOW), assignee_agency_id?, assignee_user_id?, logged_at, resolved_at, resolution_message_id?)`; `issue_events(id, issue_id, kind, detail jsonb, actor, at)`; `agencies(id, name)`. Issues exist only in `OFFICE` workspaces (trigger check).
- `donors(id, kind enum(PERSON,ORGANISATION), display_name, contact_id?, kyc jsonb?, created_at)`
- `donations(id, donor_id?, is_anonymous, amount_cents, currency, source enum(MPESA,CASH,EFT,CHEQUE), mpesa_trans_id?, receipt_ref?, received_on, verification enum(VERIFIED,MANUAL), payment_id?, created_by)`; unique `(workspace_id, mpesa_trans_id)` where not null
- `escalation_routes(id, name, description, phones text[], colour)`
- `notifications(id, workspace_id?, user_id, type, payload, read_at)`: user policy (`user_id = app.current_user_id`) so `/v1/me/notifications` works with any token; workspace filter optional
- `erasure_requests(id, contact_id?, phone_hash, received_at, deadline_at, status, receipt jsonb)`
- `outbox(id, type, payload, created_at, published_at)`

Every tenant table's policy uses `nullif(current_setting('app.current_workspace_id', true), '')::uuid` (02 §6.3). Identity tables (`users`, `memberships`, `account_members`, account invites addressed to the user, refresh sessions) additionally have user policies on `app.current_user_id` so `/v1/me` and refresh work with user-scoped tokens. Writes to an `ARCHIVED` workspace are rejected by a shared trigger (`workspace-archived`), not only by the API, **except** consent writes (`contacts.consent_status`, `consent_ledger`) made by `svc_consent_definer`, so a STOP received later still revokes the person in archived workspaces (01 Flow 6 "11 revoked since"), and erasure jobs. The resume-copy job also excludes any phone hash present in the account suppression list at copy time. Tests cover a STOP for a phone present in an archived workspace.

### 3.3 `messaging`
```sql
-- channel type: core.channel (defined in core, see §3.2)
create type messaging.delivery_status as enum ('QUEUED','SENDING','SENT','DELIVERED','READ','FAILED','UNKNOWN','CANCELLED');

create table messaging.broadcasts (
  id uuid primary key, workspace_id uuid not null,
  title text, body text, wa_template_id uuid, channels core.channel[] not null,
  sender_id text, audience jsonb not null,
  scheduled_for timestamptz, status text not null,      -- SCHEDULED|QUEUEING|SENDING|DONE|CANCELLED
  estimate jsonb not null,                              -- {recipients, maxParts, ucs2Recipients, costCents, gateway, rateCents}
  idempotency_key text not null, created_by uuid not null, created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key)
);

create table messaging.deliveries (
  id uuid not null, workspace_id uuid not null, broadcast_id uuid not null,
  contact_id uuid not null, channel core.channel not null,
  phone_hash bytea not null, ward_id uuid,
  merge_values jsonb not null,         -- snapshot at creation: dispatch renders from this, so a later name edit cannot bill above the estimate (R-5)
  status messaging.delivery_status not null default 'QUEUED',
  gateway text, gateway_message_id text,
  parts smallint,                      -- as returned by the gateway
  tenant_debit_cents int,              -- parts × the broadcast's quoted rateCents: what the tenant pays (R-5 compares this)
  provider_cost_cents int,             -- the gateway's returned cost: Sauti's cost (margin report only)
  failure_reason text, queued_at timestamptz not null default now(),
  sent_at timestamptz, delivered_at timestamptz, read_at timestamptz,
  primary key (id, queued_at)
) partition by range (queued_at);       -- monthly partitions, created 3 months ahead by a job

create function messaging.enforce_consent() returns trigger language plpgsql as $$
begin
  if not core.is_messageable(new.workspace_id, new.contact_id, new.channel) then
    raise exception using errcode = 'P0001', message = 'consent_required';
  end if;
  return new;
end $$;
create trigger deliveries_consent before insert on messaging.deliveries
  for each row execute function messaging.enforce_consent();

-- Single, non-broadcast messages with per-kind rules. Never mixed with broadcasts.
create type messaging.tx_kind as enum ('OPTIN_REQUEST','OPTIN_CONFIRMATION','STOP_CONFIRMATION','AGENT_INVITE',
  'AGENT_NOTICE','ESCALATION','CRM_RESOLUTION','EVENT_BRIEF','ORGANISER_NOTICE','STAFF_OTP',
  'STAFF_INVITE','STAFF_NOTICE','REOPTIN_REQUEST','ESCALATION_ACK_PROMPT');
create table messaging.transactional_messages (
  id uuid primary key, workspace_id uuid, kind messaging.tx_kind not null,   -- workspace_id null only for STAFF_OTP (login has no workspace)
  contact_id uuid, agent_id uuid, to_phone_hash bytea not null, body text not null,
  ref jsonb, status messaging.delivery_status not null default 'QUEUED',   -- body for AGENT_INVITE / STAFF_OTP stores the template with the code redacted (`••••••`); codes exist only as hashes
  gateway text, gateway_message_id text, parts smallint, cost_cents int,
  created_at timestamptz not null default now()
);
```
`messaging.request_transactional()` enforces each kind's rule before inserting (§6.2), and a BEFORE INSERT trigger `transactional_rules` re-checks the rule for every kind addressed to a contact (`OPTIN_REQUEST`, `REOPTIN_REQUEST`, `CRM_RESOLUTION`, `OPTIN_CONFIRMATION`, `STOP_CONFIRMATION`), so even the table owner cannot insert around it (R-1 at the DB level for transactional messages too). `messaging.request_broadcast()` creates the broadcast and inserts its deliveries from `core.messageable_contacts` in one transaction; api never writes messaging tables directly.

Plus: `templates(id, name, language, body, variables, meta_status, meta_id)`, `sender_ids(id, value, ca_status, requested_at, approved_at)`, `gateway_health(gateway, window_start, sent, errors, p95_ms, circuit)`, `billing_ledger(id, account_id, workspace_id?, kind TOPUP|RESERVE|RELEASE|DEBIT|REFUND, tenant_amount_cents, provider_cost_cents?, broadcast_id?, tx_message_id?, at)` (account wallet, D-16; balance = sum of the ledger, never a mutable counter), `inbound_messages(id, workspace_id?, phone_hash, body, keyword, received_at)`, `outbox`.

Note: the trigger calls a per-row function. For 5,000 recipients this adds ~5,000 index lookups in one transaction (< 1 s target in load test); the 10 s queueing AC (F-04 AC-7) is verified by k6 (§12.6). If it becomes the bottleneck, the replacement is a statement-level trigger over a transition table that checks the batch with one join, keeping the guarantee.

### 3.4 `field`
- `agent_credentials(agent_id, workspace_id, phone_e164, phone_hash, pin_hash argon2id, failed_attempts, locked_until, wa_verified_at, active)`; populated from `agent.upserted`; deactivated on `workspace.archived`.
- `field_logs(id, workspace_id, agent_id, channel USSD|WHATSAPP|WEB, log_type CANVASSING|RALLY|INCIDENT|OTHER, contacts_reached int?, sentiment POSITIVE|NEUTRAL|NEGATIVE?, ward_id, polling_station_id?, location geography(Point,4326)?, notes text?, session_ms int, created_at)`, partitioned monthly; `anonymised_at` set by the 12-month job (drops agent link and notes).
- `incidents(id, workspace_id, field_log_id, kind VIOLENCE|ACCESS_BLOCKED|SUPPLIES|OTHER, severity HIGH|MEDIUM|LOW (VIOLENCE and ACCESS_BLOCKED default HIGH), detail text?, status OPEN|ESCALATED|ACKNOWLEDGED|CLOSED, escalated_routes uuid[], escalated_by, escalated_at, acknowledged_by, acknowledged_at, closed_by, closed_at, close_note)`; `incident_events(id, incident_id, kind, actor, at, detail)`.
- `sessions` live in Redis only: `ussd:{sessionId}` → `{state, agentId, workspaceId, draft, startedAt}`, TTL 180 s.

### 3.5 `geo` (read-only at runtime)
```sql
create table geo.counties      (id uuid, boundary_year int, code text, name text, geom geometry(MultiPolygon,4326), primary key(id));
create table geo.constituencies(id uuid, boundary_year int, code text, name text, county_id uuid, geom geometry(MultiPolygon,4326), primary key(id));
create table geo.wards         (id uuid, boundary_year int, code text, name text, constituency_id uuid, geom geometry(MultiPolygon,4326), registered_voters int, primary key(id));
create table geo.polling_stations(id uuid, boundary_year int, code text, name text, ward_id uuid, location geography(Point,4326), registered_voters int, primary key(id));
create table geo.cartogram_layout(parent_kind text, parent_id uuid, unit_kind text, unit_id uuid, q int, r int, boundary_year int, primary key(parent_id, unit_id));
create index wards_geom on geo.wards using gist(geom);
```

### 3.6 `payments`
- `c2b_confirmations(id, trans_id unique, amount_cents, msisdn_hash, msisdn_masked, bill_ref, shortcode, trans_time, raw jsonb, received_at)` (workspace resolved by shortcode/bill_ref mapping table `paybill_accounts(workspace_id, shortcode, account_ref)`).
- `matches(payment_id, workspace_id, donation_id, matched_by, matched_at)`.

### 3.7 `audit`
`audit.events(id, workspace_id, actor, action, resource, resource_id, before jsonb, after jsonb, ip inet, user_agent, trace_id, at)` partitioned monthly; INSERT-only role; nightly hash chain (`prev_hash`, `hash`) over each day's rows so tampering is detectable; exported for OWNER via Settings.

### 3.8 Retention
| Data | Retention |
|---|---|
| Contacts | Until erasure or tenant offboarding (offboarding/account deletion is a logged gap, D-18) |
| Deliveries | 5 years (election cycle) then aggregated; phone hash only |
| Field logs | Full 12 months, then anonymised (default on) |
| Audit | 7 years |
| Inbound messages | 13 months |
| LLM request logs | 30 days, no raw PII |
| Imports (files) | 7 days in GCS, then deleted |

---

## 4. `services/api` modules

| Module | Responsibilities | Notable rules |
|---|---|---|
| `auth` | Login state machine (02 §7.2: `mfaRequired` challenge, `enrolmentRequired` enrol token), 2FA verify, refresh (optional `ws`: user token without it, workspace token with it, after membership check), logout, password reset, invite accept (account or workspace), sessions list/revoke, JWKS | Refresh sessions authoritative in `core.sessions` (02 §7.3), cached in Redis; **30 s grace** returns the stored successor; later reuse revokes the family. Refresh accepts `ws` as slug or id. `POST /v1/auth/step-up`. Rate limits per §2. 10 failed logins/hour per account locks for 15 min |
| `accounts` | Account read, account members, account invites; **provisioning at MVP is a CLI** (`pnpm --filter api provision-account --name … --owner-email …`) run by Sauti staff: creates the account and an account invite for the first ACCOUNT_OWNER. F-20 later replaces it with the admin console | No public signup endpoint. Creating a workspace makes the creator its OWNER |
| `workspaces` | Create (wizard), archive, resume-copy job, settings, scope units (proxy to geo), field settings, ward targets | `one_active_seat` → 409 `seat-already-active`; archive emits `workspace.archived` and the archived-write trigger takes effect; resume copies per 01 F-10 |
| `members` | Members, invites (send, resend, revoke), role change (bumps `cap_ver`), ownership transfer | OWNER cannot demote or remove the last OWNER |
| `contacts` | CRUD, lookup, search, stats, selection tokens, bulk ops, soft delete + restore, erasure requests (single + bulk), export jobs | Phone normalised via `packages/phone-ke`; consent changes only via `ConsentService` (transition table §3.2) |
| `imports` | Upload URLs, dry run, job execution, progress over SSE, rejected CSV | Streams CSV (csv-parse), batches of 1,000; classifies conflicts: duplicate in file, existing contact, removed contact (offer restore), account-suppressed by a STOP/withdrawal (`previously-revoked`), or by a telco block (`telco-blocked`: imported, but unmessageable until the block expires) |
| `broadcasts` | Estimate, create, list, detail (full or aggregate view by role), deliveries, cancel; segments | Calls `messaging.request_broadcast`; estimate uses `sms-codec` with `mergeStats` (max lengths + non-GSM counts) from the audience |
| `templates` | WhatsApp templates (list, submit to Meta via messaging), sender IDs (list, request) | |
| `agents` | CRUD, roster, coverage gaps (targets from `ward_targets` or default 1 per 1,000 registered voters, min 1), leaderboard, ward reassignment, message agent | Emits `agent.upserted`; out-of-scope ward returns a `warnings[]` field, not an error; reassignment and messages use `AGENT_NOTICE` transactional SMS |
| `events` | CRUD, logistics, RSVP invites (a broadcast to the event ward's opted-in contacts), event brief to assigned agents (`EVENT_BRIEF`), attendance (48 h window), candidate confirm (`ORGANISER_NOTICE`) | Attendance after 48 h → 409 `attendance-locked` |
| `crm` | Issues CRUD (OFFICE workspaces only), board moves, assignee/priority, agencies, analytics, resolution preview, resolve (+ `CRM_RESOLUTION` if messageable) | Response states whether an SMS was sent |
| `donations` | Donors (CRUD, search), ledger, summary, timeline, top donors, log, verify M-Pesa (calls payments), unmatched list, match, export | Reads need `donors.ledger.read`; `GET /donations?createdBy=me` allowed with `donors.log` only |
| `incidents` | List, detail, escalate (via `field.escalate_incident`), acknowledge, close, escalation routes CRUD | Escalation sends `ESCALATION` SMS to route phones |
| `overview` / `candidate` | Read models assembled from analytics + live counts, widget-level capability filtering | Cached 30 s per workspace and role |
| `search` | Global search (contacts, wards, agents) | Respects redaction |
| `stream` | SSE fan-out from Redis Streams with `Last-Event-ID` replay | Filters by workspace, topic and capability |
| `notifications` | In-app notifications | |
| `compliance` | Settings (legal toggles locked), audit export, erasure queue + orchestration | Erasure emits `contact.erased`, waits for acks from messaging/field/analytics/llm, writes receipt; alarm at 20 h. The keyed-hash `core.suppressions` row of an opted-out person is retained (opt-out honouring) and excluded from the completion proof (02 §13) |
| `billing` | Account wallet read, top-up requests | A top-up request carries a reference; payments matches the C2B confirmation on Sauti's paybill by that reference and emits `payment.received`; messaging (ledger owner) writes the `TOPUP` ledger row. api reads balances through the `messaging.wallet_balance(account)` view granted to `svc_api` |
| `ai` | Proxy to `services/llm` with capability checks and per-workspace quotas | Disabled while D-04 keeps AI dev-only |

Worker process (`api-worker`): `imports`, `exports`, `erasure`, `optin-requests`, `resume-copy`, `archive-snapshot`, `outbox-relay` (core).

---

## 5. HTTP API catalogue (`/v1`)

Paths are prefixed `/v1/workspaces/{ws}` unless they start with `/v1/`. `{ws}` is the public workspace id. JSON is camelCase. Full schemas live in `contracts/openapi/sauti-api.v1.yaml`; this table is the build checklist, and the frontend (03 §9) uses exactly these paths.

| Method & path | Capability | Notes |
|---|---|---|
| `POST /v1/auth/login {identifier: email \| E.164 phone, password}` → `{mfaRequired, challenge}` \| `{enrolmentRequired, enrolToken}` \| tokens · `POST /v1/auth/2fa/verify {challenge, code}` · `POST /v1/auth/refresh {ws?}` · `/logout` · `/password/forgot {identifier}` (email link or SMS code) · `/password/reset` (returns tokens) | public / challenge / refresh | Called via the web BFF only (signed `X-Client-IP`). Login rate limit keys on (IP, identifier) |
| `GET /v1/accounts/{acc}` · `GET /v1/accounts/{acc}/members` · `POST /v1/accounts/{acc}/invites` · `POST /v1/accounts/{acc}/invites/{id}/resend` · `DELETE /v1/accounts/{acc}/invites/{id}` · `DELETE /v1/accounts/{acc}/members/{userId}` | account member / `account.members.manage` (ACCOUNT_OWNER) | |
| `GET /v1/join/{wsSlug}` · `POST /v1/join/{wsSlug}` `{firstName, phone, wardId, consent:true, whatsapp?:true, turnstileToken?}` | public (per-workspace hourly/daily opt-in caps, Turnstile above 50% of the hourly cap, 1 opt-in SMS per phone per 30 days across workspaces, honeypot) | Public opt-in (F-19): creates or updates a PENDING contact, sends `OPTIN_REQUEST`; YES reply confirms |
| `POST /v1/me/2fa/enrol` · `POST /v1/me/2fa/confirm` · `POST /v1/me/2fa/recovery-codes` | enrol token or session | `confirm` returns tokens (to the BFF) only when called with an enrol token; `204` when a signed-in user enrols voluntarily |
| `GET /v1/me` · `PATCH /v1/me` · `GET /v1/me/sessions` · `DELETE /v1/me/sessions/{id}` | session | `me` returns memberships grouped by account, with slugs |
| `GET /v1/invites/{token}` · `POST /v1/invites/{token}/accept` | public | Account or workspace invite |
| `GET /v1/accounts/{acc}/workspaces` · `POST /v1/accounts/{acc}/workspaces` `{kind, position, scopeUnitId, name, electionDate, resumeFrom?}` | account member / `campaign.create` (ACCOUNT_OWNER or ACCOUNT_ADMIN) | Create wizard; creator becomes OWNER; 409 `seat-already-active` |
| `GET /v1/geo/units?kind=county\|constituency\|ward&parent=&q=` | session | National IEBC list for the wizard |
| `GET /` (workspace) · `GET /settings` · `PATCH /settings` | member / member / `compliance.manage` | Workspace includes kind, status, scope, election date, readOnly |
| `POST /v1/auth/step-up {code}` | session | 5-min `amr=stepup` token for sensitive actions |
| `POST /v1/accounts/{acc}/workspaces/{id}/archive` | `campaign.archive` (account role, DB lookup; user or workspace token) | Archive any workspace of the account from Settings → Campaigns, including ones the caller is not a member of |
| `POST /exports/campaign-report` `{format: csv\|pdf}` | `dashboard.view` | F-10 AC-3; async job, available for active and archived workspaces |
| `GET /scope-units?level=&withOptedInCounts=` | member | Campaign-scope units only |
| `GET/PUT /ward-targets` | `fieldops.read` / `agents.write` | |
| `GET /overview?layer=` | `dashboard.view` | Widget-level filtering |
| `GET /search?q=` | member; each result group needs its own capability | Groups: `contacts` (needs `contacts.lookup`; lookup shape: id, name, masked phone, ward), `agents` (`fieldops.read`, phone redaction per role), `wards` (`geo.read`). Groups the role lacks are omitted (documented per role in the OpenAPI response). VIEWER gets wards + agents only |
| `GET /contacts/lookup?q=` | `contacts.lookup` | id, name, masked phone, ward |
| `GET /contacts?consent=&q=&tag=&ward=&removed=&cursor=` · `GET /contacts/{id}` · `GET /contacts/{id}/activity` · `GET /contacts/stats` | `supporters.read` | |
| `POST /contacts` · `PATCH /contacts/{id}` · `DELETE /contacts/{id}` · `POST /contacts/{id}/restore` | `supporters.write` | DELETE = soft remove |
| `POST /contacts/selection` | `supporters.read` | Selection token for "all matching" |
| `POST /contacts/bulk` `{op: tag\|untag\|remove\|restore, selection}` | `supporters.write` | |
| `POST /contacts/{id}/erase` · `POST /contacts/erase` `{selection, confirmCount}` | `supporters.erase` | Bulk requires the typed count to match |
| `GET /erasure-requests` | `compliance.erasure_queue` | |
| `POST /contacts/export` | `supporters.export` | Async job |
| `POST /imports/upload-url` · `POST /imports` `{dryRun}` · `GET /imports/{id}` · `GET /imports/{id}/rejected` | `supporters.write` | |
| `GET /tags` · `GET /segments` · `POST /segments` | `supporters.read` (also `messages.send` for reads) / `messages.send` | |
| `GET /sender-ids` · `POST /sender-ids` (request) | `messages.read` / `billing.manage` | |
| `GET /wa-templates?status=` · `POST /wa-templates` | `messages.read` / `messages.send` | The composer's read uses `messages.read`, which every `messages.send` role also holds |
| `GET /templates/crm-resolution` · `PUT /templates/crm-resolution` | `crm.read` / `compliance.manage` | CRM resolution SMS template (F-16) |
| `POST /broadcasts/estimate` | `messages.send` | Returns `recipients, maxParts, ucs2Recipients, mergeStats, costCents, gateway, rateCents, etaMinutes` |
| `POST /broadcasts {…, estimateId}` | `messages.send` | `Idempotency-Key` required. Server recomputes; `409 estimate-stale` if recipients or cost exceed the reviewed estimate; deliveries capped at the reviewed recipient set; wallet reserves exactly the reviewed estimate; `402 insufficient-balance`. Estimates expire after 15 min |
| `POST /broadcasts/{id}/stop` | `messages.send` | While SENDING: cancels QUEUED deliveries, releases their reservation |
| `GET /broadcasts` · `GET /broadcasts/{id}` · `GET /broadcasts/{id}/deliveries` | `messages.read` | VIEWER gets `BroadcastAggregate`, deliveries 403 |
| `POST /broadcasts/{id}/cancel` | `messages.send` | 409 `cancel-window-closed` inside 5 min |
| `GET /v1/accounts/{acc}/wallet` · `POST /v1/accounts/{acc}/topup-request` · `GET /billing/sms-balance` (workspace view of the account wallet: KES balance, SMS units = balance ÷ current SMS rate, this workspace's spend) | account member / `billing.manage` (account role) / member | Wallet is account-level (01 F-01) |
| `GET /gateways` | `messages.read` | Live health |
| `GET /field-stats` · `GET /field-logs?type=&channel=&cursor=` | `fieldops.read` | |
| `GET /incidents?status=` · `GET /incidents/{id}` | `fieldops.read` | |
| `POST /incidents/{id}/escalate` · `/ack` · `/close {note}` | `fieldops.escalate` | |
| `GET /escalation-routes` · `POST/PATCH/DELETE /escalation-routes[/{id}]` | `fieldops.read` / `compliance.manage` | |
| `POST /field-sandbox/ussd` · `POST /field-sandbox/whatsapp` | `fieldops.read` | Proxied to field sandbox; never writes logs |
| `GET /agents?role=&status=&q=` · `GET /agents/{id}` · `GET /agents/stats` · `/agents/coverage-gaps` · `/agents/leaderboard?window=` | `fieldops.read` | VIEWER: phones masked |
| `POST /agents` · `PATCH /agents/{id}` · `POST /agents/{id}/message` · `POST /agents/{id}/reset-pin` | `agents.write` | |
| `GET /events?month=` · `GET /events/{id}` | `events.read` | |
| `POST /events` · `PATCH /events/{id}` · `POST /events/{id}/logistics` · `PATCH /events/{id}/logistics/{itemId}` | `events.write` | |
| `POST /events/{id}/rsvp-invite {estimateId}` | `events.write` + `messages.send` | A broadcast (consent gate, estimate binding and wallet rules of `POST /broadcasts`) |
| `POST /events/{id}/brief` · `POST /events/{id}/attendance` | `events.write` | Attendance ≤ 48 h after the event |
| `GET /events/stats?month=` | `events.read` | Header stats: planned, expected RSVPs, wards covered |
| `POST /events/{id}/candidate-confirm` | `events.confirm_attendance` | Candidate mobile |
| `GET /geo/map?level=&parent=&layer=&from=&to=` · `GET /geo/units/{id}/detail?from=&to=` | `geo.read` | |
| `POST /geo/export` | `geo.export` | Sync ≤ 1,450 rows, else async |
| `GET /donors?q=` · `POST /donors` | `donors.log` | |
| `GET /donors/{id}` · `GET /donations` · `/donations/summary` · `/donations/timeline` · `/donations/top` | `donors.ledger.read` | `GET /donations?createdBy=me` with `donors.log` |
| `POST /donations` · `POST /donations/verify-mpesa` | `donors.log` | Verify states per 01 F-11 |
| `GET /payments/unmatched` · `POST /payments/{id}/match` | `donors.reconcile` | |
| `POST /donations/export` | `donors.export` | |
| `POST /donors/{id}/thank` | `donors.log` + `messages.send` + consent gate | Thank-you SMS only if the donor is linked to an `OPTED_IN` supporter (a one-recipient broadcast through `request_broadcast`); otherwise 409 `not-messageable` |
| `GET /issues?status=&cat=` · `GET /issues/{id}` · `GET /issues/stats` · `GET /issues/analytics` | `crm.read` (VIEWER: stats + analytics only) | OFFICE workspaces |
| `POST /issues` · `PATCH /issues/{id}` · `GET/POST /agencies` | `crm.write` | |
| `GET /issues/{id}/resolution-preview` · `POST /issues/{id}/resolve {notify}` | `crm.write`; `notify:true` needs `crm.resolve_notify` | |
| `GET /members` · `POST /invites` · `POST /invites/{id}/resend` · `DELETE /invites/{id}` · `PATCH/DELETE /members/{id}` · `POST /ownership-transfer` · `POST /ownership-transfer/{id}/accept` | member (read) / `team.manage` (accept: the target user) | Transfer expires after 72 h; 2FA step-up to start |
| `GET /compliance` · `PATCH /compliance` · `GET /audit/export?from=&to=` | `compliance.manage` | Locked legal toggles reject PATCH with 422 |
| `GET /v1/me/notifications?ws=` · `POST /v1/me/notifications/read` | session (user or workspace token) | User-scoped so the centre works on `/start` and `/account/*`; optional workspace filter |
| `GET /candidate/home` · `GET /candidate/briefing` · `POST /candidate/briefing/explain` | `dashboard.view` | |
| `POST /ai/draft` | `messages.send` | |
| `GET /stream?topics=` | member (topics filtered by capability) | SSE, bearer auth, `Last-Event-ID` (per-workspace stream id), closes at token `exp` or on membership change; payloads in `contracts/sse/` |

Contract testing: Schemathesis runs property-based requests from the OpenAPI file against the api in CI (staging-like compose), asserting status codes and response schemas; Orval-generated types are compiled against the same file in web.

---

## 6. `services/messaging`

### 6.1 Components
- **dispatcher** (BullMQ worker, queue `dispatch`): consumes batches of ≤ 100 delivery IDs.
- **scheduler**: promotes `SCHEDULED` broadcasts at `scheduled_for` (delayed jobs + a 1-minute sweeper as safety net).
- **webhooks** (HTTP): `POST /hooks/at/dlr`, `POST /hooks/at/inbound`, `POST /hooks/wa` (status + inbound), `GET /hooks/wa` (verify).
- **health**: circuit breakers + `gateway_health` rollups.
- **reconciler** (hourly): compares each broadcast's summed `tenant_debit_cents` with its estimate and **alerts if the tenant debit exceeds the estimate** (R-5 defect; failover never triggers it because the debit uses the quoted rate); a separate margin report compares `provider_cost_cents` (failover losses show here); nightly comparison with AT billing exports.
- **Wallet flow** (account-level, D-16): creating or scheduling a broadcast **reserves** the estimate in the ledger (fails with 402 `insufficient-balance` if the available balance, i.e. balance minus open reservations, is short); dispatch converts reservation to **debit** per delivered batch at the quoted rate; cancel or failed deliveries **release** the unused part. A scheduled send whose reservation was made at schedule time cannot fail for balance at dispatch. Transactional messages debit directly; if the wallet is empty they still send for kinds that are compliance-critical (`STOP_CONFIRMATION`, `OPTIN_CONFIRMATION`, `STAFF_OTP`) and the balance may go briefly negative; all other kinds are refused.

### 6.2 Dispatch algorithm
```
on broadcast.requested(b):
  status = QUEUEING
  page through deliveries(b) in id order, 100 per job → enqueue dispatch jobs with group key = workspace_id
  status = SENDING

dispatch(job):
  rows = load deliveries where id in job.ids and status = QUEUED  (skip others: idempotent)
  for each row:
    if not core.is_messageable(ws, contact) → status CANCELLED, reason consent_changed  (STOP arrived after scheduling)
    text = render(body, row.merge_values) + optOutLine(ws)  -- packages/sms-codec; suffix rendered from the workspace template + shortcode
    parts = sms-codec.analyze(text).parts
  gateway = breaker.pick()                                  -- AT unless open → Twilio
  rateLimiter.acquire(gateway, n)                           -- token bucket per gateway (global) + per workspace fair share
  send batch; mark SENDING with gateway ids; on transport error → retry job (exp backoff, max 5), breaker.recordFailure
```
- **Fair share:** BullMQ group-per-workspace (or a round-robin pull across per-workspace queues) so concurrent broadcasts interleave.
- **Idempotency:** a delivery is sent at most once: status transition `QUEUED → SENDING` is a conditional update (`where status='QUEUED'`); a worker that loses the race skips.
- **Merge rendering:** values HTML/SMS-safe; missing value → fallback (`{first_name}` → "Rafiki"), never the literal tag.
- **Transactional messages** live in `messaging.transactional_messages` (never in `deliveries`, so the broadcast trigger has no exceptions). `request_transactional` checks the rule for each kind:

| Kind | Recipient | Rule |
|---|---|---|
| `OPTIN_REQUEST` | contact | contact `PENDING`, phone not account-suppressed, none sent in the last 30 days |
| `REOPTIN_REQUEST` | phone that just asked to re-join | DS evidence (form submission or `JOIN` keyword) recorded within the last 15 min; ≤ 1 per phone per 24 h; allowed even if suppressed (that is its purpose) |
| `STAFF_INVITE` / `STAFF_NOTICE` | member or invitee phone | invite exists / user is a member of the workspace; notifications per the user's settings |
| `ESCALATION_ACK_PROMPT` | route phone | sent with an escalation; the route contact replies `ACK {code}` to the shortcode (or opens the link in the SMS) to acknowledge |
| `OPTIN_CONFIRMATION` / `STOP_CONFIRMATION` | phone that just replied | only in response to an inbound message within 10 min |
| `CRM_RESOLUTION` | constituent contact | `is_messageable` (casework consent) |
| `AGENT_INVITE` / `AGENT_NOTICE` / `EVENT_BRIEF` | agent phone | agent exists and is not INACTIVE; never a contact phone lookup; **not** subject to supporter suppression (R-1 exception: operational message to the person in their agent role, no campaign content, no STOP suffix; deactivating the agent stops them) |
| `ESCALATION` | route phones | route belongs to the workspace |
| `ORGANISER_NOTICE` | organiser agent phone | event belongs to the workspace |
| `STAFF_OTP` | user phone | auth flow only |

Messages to contacts still append the STOP suffix; every kind is billed and audited.

### 6.3 Gateways (adapters behind one interface)
```ts
interface SmsGateway { send(batch: OutboundSms[]): Promise<GatewayResult[]>; name: 'AT'|'TWILIO'; rateCents(): number; }
interface WaGateway  { sendTemplate(batch: OutboundWa[]): Promise<GatewayResult[]>; submitTemplate(t): Promise<MetaTemplateRef>; }
```
- AT: the dispatcher groups recipients by **identical rendered text** and sends each group through the bulk endpoint (many recipients per call); fully personalised bodies degrade to one call per recipient. Throughput consequences and the AT negotiation are in 02 §8.1. Parts and cost are read from AT's per-recipient response and stored on the delivery (billing truth).
- Twilio: Messaging API, per-recipient.
- WhatsApp Cloud API: template messages only for broadcasts; session messages for the field bot (in `field`).
- Circuit breaker: rolling 30 s window; open if error rate > 20% with ≥ 20 calls, or p95 > 5 s; half-open probe every 15 s. At low traffic the 20-call floor is never reached, so a synthetic probe (one AT status/balance API call every 5 s, plus the 5-minute end-to-end probe in 02 §12) feeds the breaker; three consecutive probe failures also open it. This keeps "failover within 30 s" true at any volume.

### 6.4 DLR and inbound
- AT DLR → map status (`Success`→DELIVERED, `Failed`/`Rejected`→FAILED with reason) → update by `gateway_message_id` → outbox `delivery.status-changed` (coalesced: at most one counter event per broadcast per second; the report refetches its visible page, 02 §8.3).
- Inbound SMS (shortcode) → keyword normaliser (case/diacritics-insensitive):
  - `STOP`, `STOP ALL`, `UNSUBSCRIBE`, `ACHA`, `SITAKI` (+ configured) → `core.record_stop()` → `STOP_CONFIRMATION`.
  - `YES`, `NDIO` → if a `REOPTIN_REQUEST` is open for the phone → `core.confirm_reoptin()`; else if a pending `OPTIN_REQUEST` → PENDING → OPTED_IN; else ignored.
  - `NO`, `LA` → PENDING → OPTED_OUT.
  - `JOIN {KEYWORD}` → re-opt-in / new opt-in request for the workspace owning the keyword (creates a PENDING contact if new, or starts the re-opt-in path).
  - `ACK {code}` → acknowledges the escalated incident the code belongs to (`field.ack_incident`, actor = route contact).
  - Anything else → stored, no reply.
- Workspace resolution for inbound: by sender ID/shortcode + recipient's existing contact rows. Within one account the suppression is account-wide anyway. Across accounts sharing a shortcode, the STOP applies to the account whose message the phone received most recently (tracked in `deliveries`/`transactional_messages`), and the confirmation names that campaign.

---

## 7. `services/field`

### 7.1 Menu specification (shared contract)
`contracts/field/ussd-menu.v1.json` (excerpt):
```json
{
  "version": 1,
  "maxScreenChars": 182,
  "entry": "caller phone → UNKNOWN if no credential (active or awaiting setup) in any workspace; SETUP_CODE if the phone has no active PIN yet; else PIN. After a valid PIN, if any credential for this phone is awaiting setup → NEW_INVITE, else CAMPAIGN",
  "states": {
    "NEW_INVITE":    { "screen": "CON You have a new campaign invite.\nEnter its 6-digit setup code\n(0 = skip):", "input": { "pattern": "^(\\d{6}|0)$" }, "on": { "valid": "INVITE_ACCEPTED", "skip": "CAMPAIGN", "invalid": "NEW_INVITE" } },
    "INVITE_ACCEPTED": { "effect": "applyVerifiedPinToInvite", "screen": "CON Invite accepted.\n1. Continue to log", "on": { "1": "CAMPAIGN" } },
    "UNKNOWN":       { "screen": "END This number is not registered as a Sauti agent. Ask your coordinator to register you." },
    "SETUP_CODE":    { "screen": "CON Welcome to Sauti.\nEnter the 6-digit setup code from your invite SMS:", "input": { "pattern": "^\\d{6}$" }, "on": { "valid": "SET_PIN", "invalid": "SETUP_CODE", "expired": "SETUP_EXPIRED" } },
    "SETUP_EXPIRED": { "screen": "END Setup code expired. Ask your coordinator to resend your invite." },
    "SET_PIN":       { "screen": "CON Choose a 6-digit PIN (not 123456 or your birth year):", "input": { "pattern": "^\\d{6}$", "reject": "weakPins" }, "on": { "valid": "CONFIRM_PIN" } },
    "CONFIRM_PIN":   { "screen": "CON Enter the same PIN again:", "input": { "equals": "SET_PIN" }, "on": { "valid": "PIN_SAVED", "invalid": "SET_PIN" } },
    "PIN_SAVED":     { "effect": "savePin", "screen": "END PIN saved. Dial again any time to log your field work." },
    "PIN":       { "screen": "CON Sauti Campaign Tools.\nEnter your 6-digit PIN:", "input": { "pattern": "^\\d{6}$" }, "on": { "valid": "CAMPAIGN", "invalid": "PIN_RETRY" } },
    "PIN_RETRY": { "screen": "CON Wrong PIN ({attemptsLeft} left).\nEnter your 6-digit PIN:", "input": { "pattern": "^\\d{6}$" }, "on": { "valid": "CAMPAIGN", "invalid": "PIN_RETRY", "locked": "LOCKED" } },
    "LOCKED":    { "screen": "END Too many attempts. Try again in 15 min or call your coordinator." },
    "CAMPAIGN":  { "screen": "CON Select Campaign:\n{campaignList}", "input": { "choice": "campaigns" }, "skipIfSingle": true, "on": { "valid": "TYPE" } },
    "TYPE":      { "screen": "CON Log Type:\n1=Canvassing 2=Rally\n3=Incident 4=Other", "input": { "map": { "1": "CANVASSING", "2": "RALLY", "3": "INCIDENT", "4": "OTHER" } }, "on": { "valid": "COUNT", "INCIDENT": "INCIDENT_KIND" } },
    "INCIDENT_KIND": { "screen": "CON Incident type:\n1=Violence 2=Access blocked\n3=Supplies 4=Other", "input": { "map": { "1": "VIOLENCE", "2": "ACCESS_BLOCKED", "3": "SUPPLIES", "4": "OTHER" } }, "on": { "valid": "SAVE_INCIDENT" } },
    "SAVE_INCIDENT": { "effect": "createIncident", "screen": "END Incident logged: {incidentLabel}, {wardName}. Your coordinator will call you." },
    "COUNT":     { "screen": "CON Contacts reached today?\n(Enter a number)", "input": { "pattern": "^\\d{1,5}$" }, "on": { "valid": "SENTIMENT" } },
    "SENTIMENT": { "screen": "CON Sentiment in the area?\n1=Positive 2=Neutral\n3=Negative", "input": { "map": { "1": "POSITIVE", "2": "NEUTRAL", "3": "NEGATIVE" } }, "on": { "valid": "SAVE" } },
    "SAVE":      { "effect": "createFieldLog", "screen": "END Logged! {typeLabel}: {count} contacts, {sentimentLabel}. Ward: {wardName}." }
  },
  "whatsapp": { "TYPE": "list message, 4 rows", "COUNT": "typed number", "SENTIMENT": "3 buttons", "LOCATION": "optional location request", "NOTE": "optional free text, max 500 chars" }
}
```
- Interpreter (`packages/field-flow`, pure TS): `step(spec, state, input, ctx) → { next, screen, effects[] }`. Used by `field` (production + sandbox) and by web MSW mocks. Tests: every screen rendered with max-length placeholders ≤ 182 chars; every state reachable; every path terminates; invalid input never crashes (re-prompts with the same screen + "Invalid choice").
- Data steps after dialling: canvassing/rally/other = PIN, [CAMPAIGN], TYPE, COUNT, SENTIMENT (4–5); incident = PIN, [CAMPAIGN], TYPE, INCIDENT_KIND (3–4). All within the PRD's 5-step limit. `skipIfSingle` hides CAMPAIGN when the agent has one assignment (deliberate delta from the prototype, listed in 03 §9.4).
- **PIN setup and reset.** The PIN is never sent by SMS. Registration (and `field.reset_pin`) creates a one-time 6-digit **setup code** (argon2id hash, valid 72 h, 5 attempts), sent in the `AGENT_INVITE` SMS; the agent dials in, enters it, then chooses and confirms a PIN (`SETUP_CODE → SET_PIN → CONFIRM_PIN`). Weak PINs (repeated or sequential digits, 19xx/20xx) are rejected.
- **One phone, several workspaces.** Credentials are per (workspace, phone). First-time setup sets the PIN on every credential awaiting setup for that phone. An agent who already has a PIN and is later invited to another workspace enters their existing PIN, then is offered `NEW_INVITE`: entering that invite's setup code applies the already-verified PIN to the new credential (`applyVerifiedPinToInvite`), so the CAMPAIGN step lists both. `field-flow` tests cover A-active + B-invited, skip, wrong code and expired code. At `PIN`, the entered PIN is checked against all the phone's active credentials; the `CAMPAIGN` step lists only workspaces whose PIN matched (`skipIfSingle` applies). A credential whose PIN differs (set before joining another workspace) is simply not listed; resetting it through the coordinator aligns it.
- AT's `text` field accumulates all inputs (`1*47*1`); the handler re-derives state from Redis, not by replaying `text`, but validates consistency (defence against replay/injection).

### 7.2 Handlers
- `POST /ussd` (AT callback, form-encoded `sessionId, serviceCode, phoneNumber, text`): must reply in < 5 s; budget: Redis get/set + one DB write at SAVE. No network calls to other services in the hot path (agent roster is a local projection; ward comes from assignment).
- `POST /wa` (Meta webhook): list message for log type (WhatsApp reply buttons max at 3), typed number for count (re-prompt on non-numeric), sentiment buttons, a *Share location* request (location → geo `resolvePoint` ≤ 200 ms → ward; skipped or geo timeout → assigned ward), optional note (for incidents it becomes `incidents.detail`), confirmation. Organisers also get *Report attendance* → pick an event from the last 48 h → typed number.
- `POST /sandbox/ussd`, `POST /sandbox/whatsapp` (internal, called by api proxy): same interpreter, `ctx.dryRun = true`, sessions in a separate Redis namespace, effects not executed.
- Incident creation: `createIncident` writes the field log (type INCIDENT) and the `incidents` row (kind from the sub-menu, default severity by kind, detail from the WhatsApp note if any) and emits `incident.created`.

### 7.3 PIN security
argon2id (memory 19 MiB, t=2), constant-time compare, 3 failures → `locked_until = now()+15m` + notification to the workspace's COORDINATOR and MANAGER members; PIN reset only via coordinator in web (sends new PIN-setup SMS). PINs never logged; USSD request logs redact `text`.

---

## 8. `services/payments` (M-Pesa Daraja)
- Register C2B URLs per paybill (`ValidationURL` accepts all; `ConfirmationURL` stores). Paths include an unguessable token; source IPs allowlisted (Safaricom published ranges, kept in config).
- `verify(ws, transId, amountCents)`: look up the confirmation by `trans_id` within the workspace's paybill accounts; result `matched | pending | not_found | amount_mismatch | already_linked`. No row yet → submit a Daraja **Transaction Status** query (asynchronous: initiator credentials from Secret Manager, answer arrives on payments' `ResultURL` callback, stored like a confirmation) and return `pending`; the UI offers *Check again* after 30 s. If no confirmation and no status result arrive within 10 minutes, `not_found`.
- C2B external validation is activated per paybill by Safaricom on request (onboarding step, 05 long-lead list); until activated, only the confirmation callback is relied on.
- MSISDN: recent Daraja C2B callbacks mask or hash the payer's number. Matching uses transaction id + amount only; any usable payer data is stored as received and used only to *suggest* a donor. Confirm the current callback format at integration (BE-2 task).
- `match(paymentId, donationId|newDonor)`: transactional link; emits `payment.matched`.
- Unmatched sweep: confirmations without a donation after 1 h → visible in Reconciliation and a daily notification to FINANCE.
- No outbound money movement exists in code (non-goal); a lint rule forbids importing any Daraja B2C/B2B endpoint client.

---

## 9. `services/analytics`
- Reads the replica with a `BYPASSRLS` read-only role (audited, never exposed to request paths).
- Jobs (every 5 min for live campaigns, hourly otherwise): `ward_daily_metrics`, `campaign_kpis`, `agent_stats`, `event_stats`, `crm_stats`, `briefing_facts` (nightly 05:30 EAT).
- Momentum (candidate mobile): `growth = new_supporters(last 14 d) / max(1, new_supporters(previous 14 d)) − 1`; Strong > +10%, Steady within ±10%, Slipping < −10%. Days to poll: `election_date − today (EAT)`.
- Coverage and layer formulas are defined in `contracts/geo/layers.v1.json` (bands in 03 §9.7) and implemented once; unit tests pin them with fixtures from the design (e.g. Kerio Delta 288 contacts, 1 volunteer, 71% SMS, 18% coverage).
- Serves `GET /internal/geo-metrics?ws&level&parent&layer&from&to` and `GET /internal/kpis` to api. If the replica is down: serves last snapshot with `stale_since`.

---

## 10. `services/llm`
- Contract `contracts/internal/llm.v1.yaml`: `POST /draft-message`, `POST /daily-briefing`, `POST /explain-briefing`.
- **Provider adapters:** `ClaudeCodeLocalAdapter` (default in dev per Amoni's rule: shells out to the local Claude Code CLI in non-interactive mode, JSON output), `ClaudeApiAdapter` (only if D-04 approves it for production). Adapter chosen by config; the contract does not change.
- **Model:** best available Claude model at build time (configured, not hardcoded in prompts); no downgrade without Amoni's instruction. The PRD's `claude-sonnet-4-6` is superseded (D-04).
- **Prompts** versioned in `services/llm/prompts/<name>.v<N>.md`, with input schema; prompt version recorded with every call.
- **Deterministic guards (code, not model):** output JSON schema validation; `sms-codec` part count on every draft; numeric-claim validator for briefings (every number in output must equal a fact in input, else reject + retry once, else fall back to a template briefing); banned-content classifier list (incitement, hate speech, voter-suppression claims, false polling info) as a keyword + rule pass, with model-based check only as a second layer.
- **Evals** (`services/llm/evals/`, periodic lane, before ship + nightly):
  - `draft-message`: 60 cases (English, Swahili, Sheng, mixed; length near 160; merge tags) graded on: preserves merge tags (deterministic), ≤ requested parts (deterministic), keeps meaning (LLM-judge rubric), tone appropriate, no banned content. Pass threshold: 100% on deterministic checks, ≥ 90% on judged.
  - `daily-briefing`: 40 fixture weeks; 100% numeric fidelity (deterministic), ≥ 85% "actionable and correct priority" by judge vs gold labels.
  - Regression: every production complaint becomes an eval case the same day.

---

## 11. Security implementation checklist
- JWKS rotation every 90 days with overlap; private keys in Secret Manager; `kid` in header.
- CORS: api allows only the web origins; credentials not used for API (bearer), only BFF auth routes use cookies.
- CSRF: BFF auth routes check `Origin` equals the web origin and require header `X-Sauti-CSRF` to equal the readable `sauti_csrf` cookie (set at login, `SameSite=Lax`, `Secure`, `Path=/`).
- Client IP: api accepts `X-Client-IP` only with a valid `X-Client-IP-Sig` (HMAC-SHA256 over IP + timestamp with a BFF↔api shared secret, ±60 s); otherwise auth routes reject the call.
- Webhook verification per provider (02 §13); replay protection via message id dedupe (24 h).
- File uploads: signed URL with content-type and max size; server re-validates by sniffing; CSV only.
- Export files: GCS signed URLs valid 15 min, single workspace prefix, watermark row with exporter and timestamp.
- Dependency scanning (osv-scanner) and container scanning in CI; gitleaks pre-commit.
- Platform admin actions require 2FA step-up per action class.

---

## 12. Testing strategy

### 12.1 Gate tests (pre-commit, deterministic, < 2 s per affected package)
Unit tests for pure logic: consent transition table (all 20 cells), sms-codec, phone-ke, rbac, menu interpreter, merge rendering, fair-share scheduler, circuit breaker state machine, cartogram layout algorithm (no overlaps, stable), coverage formulas, M-Pesa code parser.

### 12.2 Integration (CI, Testcontainers: Postgres 16 + PostGIS, Redis)
Per service, real DB with migrations applied, RLS on, service roles as in production.

### 12.3 Invariant suites (CI, block merge)
1. **Tenant isolation suite:** seed workspaces A and B; for **every** route in the OpenAPI file, call it as an A token with B's IDs (path, body, query) → assert 404/403 and that no B data appears in any response. New routes are picked up automatically from the spec; a route without a test fixture fails the suite.
2. **RLS raw SQL:** for each service role, on (a) a fresh connection and (b) a pooled connection that just ran a transaction with `SET LOCAL app.current_workspace_id`, run `select count(*)` on every tenant table without setting the variable → 0 rows and **no error**.
3. **Consent suite:** for each consent status × channel × path (broadcast, RSVP invite, A/B test, CRM resolve) assert only OPTED_IN receive; for each transactional kind assert its §6.2 rule (e.g. `OPTIN_REQUEST` refused to REVOKED/OPTED_OUT/suppressed, refused twice in 30 days); a STOP in workspace A of an account blocks the same phone in workspace B of that account; resume never copies REVOKED/PENDING/OPTED_OUT contacts; direct `insert into messaging.deliveries` for a non-opted-in contact raises `consent_required`; STOP arriving between schedule and dispatch results in CANCELLED.
4. **Role matrix suite:** every capability in `rbac.v1.json` × every role → expected allow/deny on a representative route; redaction checks on contact/donation payloads.
5. **Geo read-only:** every runtime role attempting INSERT/UPDATE/DELETE on geo tables is denied.
6. **Estimate = bill:** property test generating random bodies/merge values: estimate parts ≥ billed parts, equal when merge values are at max length.

### 12.4 Contract tests
Schemathesis against api (OpenAPI); JSON Schema validation of every emitted event in integration tests; consumer tests in each subscriber with recorded event fixtures.

### 12.5 Provider sandboxes (nightly, staging)
AT sandbox (SMS + USSD session script), Twilio test credentials, WhatsApp test number, Daraja sandbox C2B simulate. Failures alert but do not block merges.

### 12.6 Load (k6, before each phase exit and before election freeze)
- 5,000-recipient broadcast queued < 10 s; 50,000 msgs/h sustained for one tenant; 20 tenants concurrently.
- 2,000 concurrent USSD sessions, hop p95 < 800 ms.
- API read p95 < 200 ms at 1,000 tenants' simulated dashboard traffic.
- Import 5,000 rows < 60 s; 500,000-contact tenant list/search p95 < 200 ms.

### 12.7 Evals
Only `services/llm` has model calls; see §10.

---

## 13. Backend build order (after the frontend phases close, per the phasing rule; details and the parallel-track option D-14 in 05)
1. **BE-0 Foundation:** monorepo infra, Postgres/Redis compose, migrations framework, `core` auth/accounts/workspaces/members + provisioning CLI, RLS + isolation suite, geo seed (Turkana first, then national), outbox + streams, api skeleton implementing the OpenAPI auth/workspace slice. Frontend switches those endpoints off MSW.
2. **BE-1 Campaign core:** contacts + consent + imports; messaging (SMS AT + Twilio failover, DLR, STOP); field (USSD + sandbox, WA bot); agents; events; geo map metrics (analytics v1); SSE.
3. **BE-2 Moat deepeners:** CRM (office workspaces); archive/resume-copy; donors, donations + payments; WhatsApp templates/broadcast; compliance (erasure orchestration, audit export); llm (briefing, drafts) with evals.
4. **BE-3 Scale:** party aggregates, election-day command feeds, marketplace, A/B testing.

---

## 14. Where this breaks
- **Trigger cost at peak:** per-row consent trigger on 500k-recipient Governor blasts. Mitigation planned (statement-level transition-table trigger), measured in BE-1 load test before choosing.
- **AT throughput ceiling:** platform-wide; fair share protects small tenants, but a national-party blast at peak will take hours. The report shows honest ETA; party plans must pre-negotiate capacity.
- **Inbound STOP attribution** on the shared two-way shortcode (§6.4): imperfect when a phone received messages from two accounts within minutes. Alphanumeric sender IDs cannot fix this (they are one-way). Options for Governor-tier plans: a dedicated two-way shortcode per account, or a per-account keyword (`STOP LORE`) printed in the opt-out line.
- **USSD 5 s budget** if Postgres failover happens mid-session: the SAVE write may time out. Mitigation: SAVE enqueues to Redis (durable stream) and replies immediately; a consumer writes to Postgres. Accepted risk: Redis + Postgres simultaneously down drops the session (agent retries).
- **Daraja callback gaps:** Safaricom occasionally drops confirmations. Reconciliation must allow manual verification with receipt photo + FINANCE approval (logged as MANUAL), never silently "verified".
- **Erasure across backups:** hard delete does not reach point-in-time backups for their retention window (7 days). Documented in the DPA notice; restore procedure re-applies the erasure log.
