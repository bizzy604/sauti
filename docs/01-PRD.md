# Sauti — Product Requirements Document v1.1

> Campaign Operating System for Kenyan political campaigns, MCA to Governor.
> v1.1 consolidates **PRD v1.0** (`design/source-prd/Sauti_PRD_text.txt`, June 2026) with the **design handoff** (`design/reference/`, 11 screens + candidate mobile). Where the two disagreed, this document states the resolution and links the open decision in [`06-DECISIONS.md`](06-DECISIONS.md).
> Status: DRAFT for Amoni's review · Date: 2026-11-28

---

## 0. How to read this document

| Doc | Answers |
|---|---|
| **01-PRD.md** (this) | What we build, for whom, why, and how we know it works |
| [02-SYSTEM-DESIGN.md](02-SYSTEM-DESIGN.md) | How the whole system fits together: services, contracts, data, integrations |
| [03-FRONTEND.md](03-FRONTEND.md) | How the web app is built, screen by screen. **Built first.** |
| [04-BACKEND.md](04-BACKEND.md) | How each backend service, schema, queue and integration is built |
| [05-DELIVERY-PLAN.md](05-DELIVERY-PLAN.md) | Sprint plan, frontend-first, with exit criteria |
| [06-DECISIONS.md](06-DECISIONS.md) | Resolved and open decisions (conflicts between PRD v1.0 and design) |

Requirement IDs (`F-xx`) are stable and are referenced by tests, screens and tickets. `F-01`..`F-15` keep their v1.0 numbering. `F-16`..`F-21` are new in v1.1.

---

## 1. Executive summary

Sauti (Swahili: *voice*) is a multi-tenant SaaS that gives a Kenyan candidate one place to:

1. hold a **consent-tracked supporter CRM** (Kenya Data Protection Act 2019),
2. **broadcast SMS and WhatsApp** to opted-in supporters only, with live delivery tracking and KES cost preview,
3. run **field operations** from feature phones (USSD `*384#`) and WhatsApp, with real-time logs and incident escalation,
4. see the campaign on an **IEBC-aligned geo-intelligence map** (County → Constituency → Ward → Polling Station),
5. manage **agents, rallies and donors** (M-Pesa reconciliation),
6. keep paying between elections through the **Constituent CRM** (casework for sitting officials).

The structural bet: elections end, so campaign software churns. The Constituent CRM (F-09) and Campaign Archive (F-10) turn a 6-month-every-5-years purchase into a permanent political operating system.

| Attribute | Detail |
|---|---|
| Product type | Multi-tenant SaaS, web-first; USSD + WhatsApp for field agents |
| Primary market | Kenya: MCA, MP, Woman Rep, Senator, Governor candidates; parties; advocacy orgs |
| Target release | v1.0 target: production-ready by Q4 2026 / early Q1 2027, battle-tested ≥ 6 months before the 10 Aug 2027 general election (G7). **As of 2026-11-28 G7 is not reachable** (no code exists yet): the dated plan in 05 hardens by 30 May 2027 serially or 4 Apr 2027 with a parallel backend track. Scope and timeline decision: D-15 |
| Compliance | Kenya DPA 2019 + ODPC guidance; CA Kenya bulk-SMS rules; Meta WhatsApp Business policy |
| Reference tenant (design data) | *Ekusi Lore — Senate 2027*, Turkana County (6 constituencies, 30 wards) |

---

## 2. Problem

### 2.1 Fragmentation
Campaigns today run on Excel contact lists (no dedupe, no consent, no ward segmentation), WhatsApp groups for volunteers (unauditable, lost at campaign end), bare SMS blasters (no delivery tracking), paper rally logs, and cash ledgers with no M-Pesa reconciliation. Candidates cannot tell which wards are covered, which agents are working, or which messages landed.

### 2.2 Market gap
| Platform | Why it fails in Kenya | Price signal |
|---|---|---|
| NationBuilder | US geography, no IEBC data, no Africa's Talking, USD pricing | USD 29–599/mo |
| NGP VAN | Requires US voter file; no East Africa infrastructure | Enterprise only |
| Action Network | Advocacy only; no USSD/AT | USD 10–100/mo |
| Local SMS aggregators | Broadcast only; no CRM, field ops or geo | Per-SMS only |

### 2.3 Compliance gap
Unmanaged broadcast lists and WhatsApp forwards expose candidates to DPA liability. Sauti is compliance-first: consent is a hard gate in the database, not a UI suggestion.

### 2.4 Churn
Winning candidates stop needing a "campaign tool" in September. Off-cycle casework (F-09) and five years of archived history (F-10) are the retention engine.

---

## 3. Goals, business targets, non-goals

### 3.1 Product goals
| ID | Goal |
|---|---|
| G1 | Replace Excel, WhatsApp groups and paper with one platform |
| G2 | Message only opted-in supporters, with a full consent audit trail |
| G3 | Native IEBC geography at every level, down to polling station |
| G4 | Real-time field visibility from feature phones (USSD) and WhatsApp |
| G5 | Year-round value via Constituent CRM and archived intelligence |
| G6 | Tiered pricing reachable by MCA candidates |
| G7 | Production-ready and load-tested ≥ 6 months before the 2027 election |

### 3.2 Business targets (Year 1)
| ID | Target | Measured by |
|---|---|---|
| BG1 | 100 active paying tenants at 2027 peak | Billing: active subscriptions |
| BG2 | KES 5M ARR by end of 2027 cycle | Billing MRR × 12 |
| BG3 | Post-election 90-day churn < 30% | Cancellations within 90 days of results |
| BG4 | Campaign Manager NPS > 50 | In-app survey at end of first campaign |

### 3.3 Non-goals (hard out of scope)
- No IEBC voter-roll acquisition, storage or processing.
- No profiling on inferred political opinion, ethnicity, religion or any DPA sensitive category. **Tags are free-text operational labels; the UI must not offer ethnicity/religion tag presets.**
- No cross-tenant data sharing. Party aggregate views (F-13) see aggregates only unless an OWNER delegates.
- Not a payment processor. M-Pesa is **reconciliation only** (read C2B confirmations; never initiate payouts).
- No social-media listening (Phase 3+ at the earliest).
- **No self-serve subscriptions at MVP.** Plans, limits and invoicing are handled by Sauti staff (account provisioning CLI, then the F-20 console); BG1/BG2 are measured from those account records until a billing system is built (post-MVP).
- No biometric voter verification, no IEBC system integration.
- **No native app store app at MVP.** The candidate mobile experience (F-17) ships as a responsive, installable web app (PWA). See D-06.

---

## 4. Personas and access model

### 4.1 Personas
| Persona | Who | Primary interface | Core jobs | Tech level |
|---|---|---|---|---|
| **Candidate / Owner** | The principal or designated rep | Phone browser (`/m`), desktop occasionally | Glance at momentum, approve, review totals, act on the daily briefing | Low |
| **Campaign Manager** | Runs day-to-day ops | Desktop web | Import contacts, broadcast, deploy agents, plan events, report upward | Medium |
| **Finance Officer** | Treasurer / compliance | Desktop web | Log and reconcile donations, export ledger | Medium |
| **Field Coordinator** | Runs agents in a cluster of wards | Desktop or phone web | Assign agents, triage incidents, plan events. No messaging spend, no donor amounts | Medium |
| **Viewer** | Advisor, auditor, family | Web | Read-only dashboards | Any |
| **Field Agent** | Volunteer or paid operative | **USSD (feature phone) or WhatsApp bot. Never the web app.** | Log canvassing, rally counts, sentiment, incidents in < 2 min | Low |
| **Party Administrator** | Party HQ | Desktop web | Aggregate view across party candidates (Phase 3) | Medium-high |
| **Platform Administrator** | Sauti staff | Internal console | Provision tenants, SMS balance, plan limits, DSR deletions, health | High |

### 4.2 Roles (canonical, merged from PRD v1.0 + design)
PRD v1.0 had `OWNER, CAMPAIGN_MANAGER, FIELD_AGENT, PARTY_ADMIN, PLATFORM_ADMIN`. The design adds `Finance`, `Coordinator`, `Viewer`. v1.1 resolves to three principal types:

| Principal type | Roles | Authenticates via |
|---|---|---|
| **Workspace member** (web) | `OWNER` · `MANAGER` · `FINANCE` · `COORDINATOR` · `VIEWER` | Email **or** E.164 phone + password (members invited by phone log in with it; password reset by SMS for them), JWT; 2FA mandatory per the single list in 02 §7.3 (OWNER, FINANCE, ACCOUNT_OWNER, ACCOUNT_ADMIN, PARTY_ADMIN, PLATFORM_ADMIN) |
| **Field agent** (non-web) | `AGENT` | Registered phone number + 6-digit PIN (USSD) or verified WhatsApp number. Write-only to field logs for assigned campaigns |
| **Organisation / internal** | `PARTY_ADMIN` (party parent org) · `PLATFORM_ADMIN` (Sauti staff) | Web + mandatory 2FA. All PLATFORM_ADMIN actions audit-logged |

### 4.3 Capability matrix (single source of truth)
This matrix becomes `contracts/rbac/rbac.v1.json` and is imported by **both** the frontend (nav/action/field gating) and the backend (route guards). It must never be hand-copied. ✓ = allowed, ◐ = allowed with field redaction, — = denied.

| Capability | OWNER | MANAGER | FINANCE | COORDINATOR | VIEWER |
|---|---|---|---|---|---|
| `dashboard.view` (Overview; each widget also needs its own read capability) | ✓ | ✓ | ✓ | ✓ | ✓ |
| `contacts.lookup` (search by name, returns id + name + masked phone + ward; used by donor, CRM and agent pickers) | ✓ | ✓ | ✓ | ✓ | — |
| `supporters.read` (Supporters screen, tags, segments, activity) | ✓ | ✓ | — | ◐ phones masked | — |
| `supporters.write` (add, edit, tag, import) | ✓ | ✓ | — | — | — |
| `supporters.export` | ✓ | ✓ | — | — | — |
| `supporters.erase` (DPA hard delete) | ✓ | ✓ | — | — | — |
| `messages.send` (spend) | ✓ | ✓ | — | — | — |
| `messages.read` (history, reports) | ✓ | ✓ | — | ✓ | ◐ aggregates only |
| `fieldops.read` (field logs, incidents, agents roster, escalation routes) | ✓ | ✓ | — | ✓ | ◐ agent phones masked |
| `fieldops.escalate` (escalate, acknowledge, close incidents) | ✓ | ✓ | — | ✓ | — |
| `agents.write` | ✓ | ✓ | — | ✓ | — |
| `events.read` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `events.write` | ✓ | ✓ | — | ✓ | — |
| `events.confirm_attendance` (candidate confirms on `/m`) | ✓ | — | — | — | — |
| `geo.read` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `geo.export` | ✓ | ✓ | — | ✓ | — |
| `donors.ledger.read` | ✓ | — ⚠ D-01 | ✓ | — | — |
| `donors.log` | ✓ | ✓ | ✓ | — | — |
| `donors.reconcile` | ✓ | — | ✓ | — | — |
| `donors.export` | ✓ | — | ✓ | — | — |
| `crm.read` | ✓ | ✓ | — | ◐ phones masked | ◐ aggregates only |
| `crm.write` (log, triage, assign) | ✓ | ✓ | — | ✓ | — |
| `crm.resolve_notify` (sends SMS) | ✓ | ✓ | — | — | — |
| `team.manage` | ✓ | — | — | — | — |
| `campaign.create` / `campaign.archive` (checked against the **account** role: ACCOUNT_OWNER / ACCOUNT_ADMIN, not the workspace role) | acct | — | — | — | — |
| `billing.manage` (top-up, plan; billing is **account-level**: ACCOUNT_OWNER only) | acct | — | — | — | — |
| `compliance.manage` (DPA toggles, audit export) | ✓ | — | — | — | — |
| `compliance.erasure_queue` | ✓ | ✓ | — | — | — |

Three adaptation levels (all driven by the matrix): **nav gating** (hide unreachable sections), **action gating** (hide write controls, never show-then-403), **field redaction**. The backend independently enforces the same matrix; the UI is convenience, the API is the law.

What ◐ means, precisely (encoded in `rbac.v1.json`, schema in 02 §5.3):
- **phones masked**: every `phone` field in responses is returned as `+254 7•• ••• 118` (country code, first digit, last three). Applies to contacts, CRM constituents, agents (for VIEWER) and payment MSISDNs.
- **aggregates only**: the endpoint returns a different, documented response shape with counts/rates and no per-person rows (e.g. `GET /broadcasts/{id}` without `deliveries`; CRM stats + analytics, no issue list). The UI renders only the aggregate widgets.
- **Donation amounts** (individual gifts, totals raised) are never sent to roles without `donors.ledger.read` (messaging costs and the wallet are not donation data and follow `messages.read` / `billing.manage`); the Overview *Raised* tile and the candidate war-chest card are omitted for them.

---

## 5. Product rules that are never negotiable

These are product invariants. Each has an automated test in both the frontend and backend suites (see 03 §12, 04 §12).

| ID | Rule |
|---|---|
| **R-1 Consent gate** | Only `OPTED_IN`, non-deleted, non-suppressed contacts receive campaign or casework messages (broadcasts, RSVP invites, CRM resolutions) on any channel. Enforced in the database (a delivery row for a non-messageable contact cannot be inserted), not only in app code. **Exhaustive list of exceptions** (04 §6.2): the one double-opt-in request to a `PENDING` contact; the confirmation reply to a STOP/YES the person just sent; operational messages to people acting as agents, staff, escalation contacts or organisers (invites, notices, briefs, OTPs), which go to them in that role, carry no campaign content, and are not covered by supporter consent. Someone who is both a REVOKED supporter and an active agent still receives agent notices; to stop those, the coordinator deactivates the agent. |
| **R-2 STOP is final** | Every SMS to a supporter or constituent ends with an opt-out line naming Sauti's two-way shortcode (default ` STOP? SMS STOP to {shortcode}`; broadcasts come from a one-way alphanumeric sender ID, so the reply path is the shortcode, 02 §8.5). Operational messages to agents and staff carry no opt-out line (R-1 exceptions). An inbound STOP sets `REVOKED` and adds the phone hash to the suppression list covering all of the account's campaign workspaces (a STOP replying to a casework SMS suppresses within the office workspace only, because casework consent is a separate purpose). `REVOKED` contacts are permanently unmessageable, survive re-import, survive archive/resume, and no staff member can flip them back. Only a new opt-in **initiated by the data subject** (public opt-in form or `JOIN` keyword, then `YES` to the re-opt-in confirmation sent within 15 minutes) restores `OPTED_IN`; every move to REVOKED, including staff-recorded withdrawals, writes the account suppression row (04 §3.2). Full transition table: 04 §3.2. `OPTED_OUT` means the person declined before ever opting in (replied `NO`/`LA` to a double opt-in, or told staff no); it is unmessageable but, unlike `REVOKED`, staff may later record an in-person opt-in with evidence. |
| **R-3 Imports start PENDING** | CSV-imported and form contacts are `PENDING` and receive a double-opt-in SMS. The import cannot proceed without the DPA attestation checkbox. |
| **R-4 Tenant isolation** | No query, export, map tile, report or log line ever crosses tenants. Postgres RLS is the second line behind app RBAC. |
| **R-5 Honest cost** | The pre-send estimate is an upper bound that billing never exceeds. It includes the STOP suffix, merge-tag expansion at the audience's longest values and the encoding those values force (see F-04). Billed ≤ estimate always; billed = estimate when every merge value is at its maximum. Any broadcast billed above its estimate is a defect and alerts. |
| **R-6 Audit everything that writes** | Every write is logged immutably: user, tenant, resource, before/after, IP, timestamp. |
| **R-7 Geography is read-only** | IEBC boundary data is versioned (`boundary_year`) and immutable at runtime. |
| **R-8 Scope follows position** | A campaign's position sets its geographic scope. Every area picker lists only in-scope units. |

---

## 6. Information architecture

Desktop shell (all workspace screens): **76 px icon rail** (left) + **top header** (workspace/campaign switcher, search, SMS units, contextual CTA) + **tab strip**. Off-cycle workspaces (no active campaign) get a CRM-first nav.

| Nav item | Route | Requirement | Design file |
|---|---|---|---|
| Overview | `/w/:ws/overview` | F-08, F-04, F-05 | `Sauti Dashboard.dc.html` |
| Supporters | `/w/:ws/supporters` | F-03 | `Sauti Supporters.dc.html` |
| Messages | `/w/:ws/messages` | F-04, F-12, F-15 | `Sauti Messages.dc.html` |
| Field Ops | `/w/:ws/field-ops` | F-05 | `Sauti Field Ops.dc.html` |
| Events | `/w/:ws/events` | F-07 | `Sauti Events.dc.html` |
| Agents | `/w/:ws/agents` | F-06 | `Sauti Volunteers.dc.html` |
| Geo-Intelligence | `/w/:ws/geo` | F-02, F-08 | `Sauti Geo-Intelligence.dc.html` |
| Donors | `/w/:ws/donors` | F-11 | `Sauti Donors.dc.html` |
| Constituent CRM | `/w/:ws/crm` | F-09 | `Sauti Constituent CRM.dc.html` |
| Archived workspaces | same routes, read-only (opened from the switcher or Settings → Campaigns) | F-10 | banner + read-only mode **not designed** (03 §10) |
| Settings | `/w/:ws/settings/*` | F-01, F-16 | `Sauti Settings.dc.html` |
| Candidate mobile | `/m/:ws` (`/m` redirects) | F-17 | `Sauti Candidate Mobile.dc.html` |
| Election Day | `/w/:ws/command` | F-18 (Phase 3) | `design/explorations/` Direction C |

The prototypes are inconsistent here: CRM appears in the rail only on the CRM and Donors pages, and the Settings link works only on Events, Agents and Settings. v1.1 makes one canonical rail for every page (Settings at the bottom; in a campaign workspace, a *Constituent CRM* entry appears above the spacer only when the user is also a member of the account's `OFFICE` workspace, and it navigates to that workspace's CRM) and a CRM-first rail for `OFFICE` workspaces (03 §4).

---

## 7. Functional requirements

Each requirement lists: description, acceptance criteria (AC, testable), and design notes. Phases follow the delivery plan; **the frontend for each phase is built first against mocked contracts, then the backend implements the same contracts** (05-DELIVERY-PLAN.md).

### Phase 0 — Foundation

#### F-01 Multi-tenant workspaces, campaigns and roles
*Moat: switching cost; data gravity starts on day 1.*

**Tenancy model (matches the design: "Each campaign is an isolated workspace", D-03):**
- An **account** is the principal (a candidate or organisation, e.g. *Ekusi Lore*). Accounts are provisioned by Sauti (platform admin; a CLI script at MVP, F-20 later), which invites the first **account owner**. Account members (`ACCOUNT_OWNER`, `ACCOUNT_ADMIN`) can create and archive the account's workspaces and become OWNER of the workspaces they create. The account holds billing (one prepaid KES wallet that all its workspaces draw on; SMS units shown in the header are the wallet balance divided by the current SMS rate; WhatsApp also debits the wallet) and a **suppression list** of revoked phone hashes that applies to all its campaign workspaces.
- A **workspace** is the tenant and the RLS boundary. Two kinds:
  - `CAMPAIGN`: one seat in one election cycle (*Ekusi Lore — Senate 2027*). Holds supporters, consent, messages, field logs, agents, events, donors, team. Status `ACTIVE` or `ARCHIVED`.
  - `OFFICE`: the sitting official's off-cycle casework space (*Office of Senator Ekusi Lore*). Holds constituents and issues (F-09). Separate from campaign data, which keeps casework consent and campaign consent apart (DPA purpose limitation).
- A user can be a member of many workspaces, across accounts (a consultant running two candidates), with a different role in each. Membership never implies access to another workspace in the same account.

AC:
1. A MANAGER of workspace A gets `404` for any workspace B resource, including structurally valid B IDs. (v1.0 said 403; 404 avoids confirming existence. Deliberate change.)
2. An AGENT credential can only create field logs for workspaces it is assigned to; every other endpoint rejects it.
3. Every access token carries `sub` and `typ`; workspace tokens also carry `ws`, `role`, `cap_ver` (token types in 02 §7.1). Claims are validated on every request before any query runs.
4. RLS is active on every tenant-scoped table. A raw SQL query without `app.current_workspace_id` set returns zero rows (and never errors), on fresh and on pooled connections.
5. An account owner/admin creates a campaign workspace with the **Create Campaign wizard** (steps as designed: Position → Scope → Confirm): position sets scope (Governor/Senator/Woman Rep → County; MP → Constituency; MCA → Ward); the Scope step lists only units of that kind from the national IEBC list; Confirm shows the units to load, takes the workspace name, election date (default: next general election, 2nd Tuesday of August) and an optional *Resume from an archived campaign* choice (F-10). The button says *Create workspace*, as designed.
6. An account may hold several ACTIVE campaign workspaces only if they are different seats (e.g. a party coalition); the same position and area cannot have two ACTIVE workspaces in one account.
7. Only account owners/admins create or archive workspaces; only a workspace OWNER manages that workspace's team and compliance settings; the wallet and top-ups need the ACCOUNT_OWNER role (`billing.manage`, D-16). A new account owner with no workspaces lands on `/start`. Ownership can be transferred to another member: the current OWNER starts it (2FA step-up), the target accepts (`POST /ownership-transfer/{id}/accept`), and it expires after 72 h. Account admins are managed by the ACCOUNT_OWNER in Settings → Campaigns → *Account members* (invite, resend, revoke, remove).
8. Inviting a member (email or phone) sends an invite link; the invite modal shows role radio cards with plain-language descriptions. Role changes take effect on the member's next request (token `cap_ver` bump forces refresh). Pending invites can be resent or revoked.

#### F-02 IEBC geodata layer
*Moat: cornered resource.*

Machine-readable IEBC geography for the 2027 boundaries: 47 counties, 290 constituencies, ~1,450 wards, ~40,899 polling stations. Boundaries as PostGIS geometry (SRID 4326), plus a precomputed **cartogram layout** per county/constituency/ward for the hex map.

AC:
1. All counties, constituencies and wards present with correct parent links; counts reconcile with the IEBC gazette (seed test).
2. GPS point → ward + constituency resolves in < 200 ms p95.
3. Every record carries `boundary_year`; a boundary change is a new version, never an update.
4. No runtime code path can write to geo tables (DB role has `SELECT` only).
5. Polling stations carry IEBC code, name, ward, registered-voter count (public IEBC figure, aggregate; not the voter roll).

#### F-03 Supporter CRM
*Moat: switching cost.*

Create, import, search, filter, update, tag, soft-delete and DPA-erase supporters. Each contact carries a consent profile.

Contact fields: `first_name` (req), `last_name`, `phone` (E.164, unique per workspace), `email`, `ward_id`, `polling_station_id`, `tags[]`, `consent_status` (`OPTED_IN | PENDING | OPTED_OUT | REVOKED`), `consent_at`, `consent_channel` (`SMS | FORM | IN_PERSON | WHATSAPP | USSD`), `consent_evidence` (ref to message/form/attestation), `whatsapp_opt_in_at` + `whatsapp_opt_in_evidence` (WhatsApp-specific opt-in, F-12), `source` (`IMPORT | MANUAL | FORM | USSD | WHATSAPP | RESUME | CRM`), `deleted_at`.

AC:
1. Stat band shows Total / Opted-in (+% consented) / Pending / Revoked from live counts.
2. Consent filter chips (All, Opted-in, Pending, Revoked) with counts; full-text search by name or phone (header search and in-page).
3. Master-detail: list with checkbox multi-select; selected row gets cream background + brick inset bar; sticky detail panel with DPA consent profile card (status, channel, date, source), tags, activity timeline.
4. **Bulk actions** on selection: Message (opens Messages with the selection as audience, opted-in only, shows how many will be skipped), Tag, Export CSV, Delete.
5. **Add/Edit contact**: live phone validation and normalisation to E.164 for Kenyan numbers (`07xx`, `01xx`, `+2547xx`, `2541xx` → `+254…`); ward chips limited to campaign scope; consent basis: *Opted-in (in person)* (requires a consent-evidence note) or *Send opt-in SMS* (PENDING + double opt-in). Explanatory note changes with the choice.
6. **Import CSV wizard** (5 steps): Upload → Map columns (auto-detect, user-adjustable) → DPA attestation (gates Continue) → Preview (valid / duplicates / invalid with per-row reasons, downloadable) → Done (job queued, notification on completion).
7. 5,000-row import completes in < 60 s with a validation report.
8. Duplicate phones (within file and against existing contacts) are rejected per row with a reason. A phone that is `REVOKED` in the workspace is reported as "previously opted out, not re-added" (R-2).
9. Two delete actions, distinct in the UI (D-02):
   - **Remove** (soft delete): sets `deleted_at`, excluded from all queries and audiences, recoverable for 30 days (10 s *Undo* toast, then *Recently removed* filter with *Restore*). Adding or importing a phone that matches a removed contact offers *Restore* instead of creating a duplicate.
   - **Erase (DPA request)**: hard delete of the contact and message history, completed ≤ 24 h, receipt logged; warning modal states it cannot be undone.
10. A `REVOKED` contact never receives a message regardless of audience filter (R-1, R-2).

### Phase 1 — Campaign core

#### F-04 Broadcast composer (SMS)
*Moat: counter positioning; works in 10 minutes.*

AC:
1. Compose → audience → send in **≤ 5 interactions** from the Messages screen.
2. Channel segmented control: SMS / WhatsApp / Both. Sender ID picker shows only CA-approved sender IDs.
3. **Live segment counter** computed from the *final rendered* message, including the auto-appended STOP suffix:
   - GSM-7: 160 chars single, 153 per part when concatenated; extension chars (`^ { } \ [ ~ ] | €`) count as 2.
   - Any non-GSM character (emoji, curly quotes, most non-Latin) switches to UCS-2: 70 single, 67 per part. The UI names the offending character and offers to replace it.
   - Counter colour: green → amber (> 140 of the part budget) → red (multi-part).
   - Merge tags (`{first_name}`, `{ward}`, `{candidate}`) are estimated at the **longest value in the selected audience**, and if any audience value contains a non-GSM character (Turkana names such as *Lokïru*, *Aëmun* do) the estimate also reports how many recipients will be UCS-2 and prices them at UCS-2 part counts. The summary says "up to N parts".
   - Part splitting never breaks a GSM escape pair or a UTF-16 surrogate pair across parts (it counts per part, not `ceil(units/153)`).
   - The gateway's returned part count per message is recorded. The **tenant debit** is parts × the quoted rate; the gateway's returned cost is Sauti's provider cost, tracked separately for margin. R-5 compares the tenant debit with the estimate (04 §3.3, §6.1).
   - *Prototype defect fixed:* the design counted text without the 23-char STOP suffix and kept 160/153 for Unicode. A 150-char GSM message is **2 parts**, not 1.
4. Audience builder: an *All opted-in supporters* default (what the prototype does when no ward is selected), ward chips (scope-limited) with opted-in counts, tag chips, saved segments (pick and *Save as segment*), or explicit selection from Supporters. Lock badge: **OPTED-IN ONLY · DPA enforced**. The recipient count comes from the API (ward ∩ tags ∩ OPTED_IN), never client arithmetic.
5. Sticky estimate card: recipients, parts, segments, KES cost at the active gateway's rate (AT KES 0.40/part, Twilio failover rate shown if active, WhatsApp KES 0.60/msg, both rates confirmed with providers before launch), rounded **up** to the whole shilling (847 × 0.40 = 338.80 → KES 339; never under-quote), balance after send. Personalised messages (per-recipient merge tags) send slower than identical bodies on the gateway; the card shows an ETA when the audience is large (02 §8.1).
6. Review modal (preview, summary rows, consent reassurance) → optional schedule picker (date + time chips, EAT) → dispatch.
7. 5,000-recipient broadcast fully queued < 10 s after Send.
8. **Delivery report**: progress bar, tiles (Recipients / Delivered / Failed / WhatsApp read %), per-recipient status table (Queued / Sending / Delivered / Failed, ✓✓ Read for WhatsApp), delivery by ward, billing card. Updates within 30 s of gateway webhook receipt (real-time stream).
9. Scheduled sends show a queued state with a countdown; cancellable until 5 minutes before dispatch, then the Cancel control disables with the reason.
10. Africa's Talking primary; automatic failover to Twilio within 30 s of AT outage (circuit breaker). The user sees which gateway carried the send. Failover never raises the tenant's bill above the estimate: the tenant pays the quoted rate and Sauti absorbs any difference (02 §8.1).
11. Recent broadcasts list opens the historical delivery report.

#### F-05 Field operations (USSD + WhatsApp)
*Moat: process power.*

Agents log structured reports from any phone. USSD flow (≤ 5 data steps, ≤ 182 chars per screen): dial the Sauti code → 6-digit PIN → select campaign (skipped when the agent has one assignment) → log type (1 Canvassing, 2 Rally, 3 Incident, 4 Other) → contacts reached (numeric) → sentiment (1 Positive, 2 Neutral, 3 Negative) → confirmation naming the ward. **Incident path:** log type 3 → incident kind (1 Violence, 2 Access blocked, 3 Supplies/logistics, 4 Other) → saved; the coordinator calls back for detail (USSD has no practical free text). The design shows `*384#`; that is Africa's Talking's shared root, so production uses an assigned channel such as `*384*NNNN#` or a dedicated code.

WhatsApp bot: log type via a list message (4 options; WhatsApp reply buttons max out at 3), contacts reached typed as a number (the prototype's bucket buttons "Under 25 / 25–50 / 50+" invented exact figures and are dropped), sentiment buttons, then a *Share location* request (optional; if shared, PostGIS point-in-polygon sets the ward, else the assigned ward), then an optional free-text note (v1.0's "free-text notes"; for incidents the note becomes the incident detail). Event organisers also report actual attendance through the bot (F-07).

AC:
1. Feature-phone canvassing log completes in < 3 min from first dial (target median < 2 min; "Avg log time" stat shown).
2. USSD handler responds to each input in < 5 s (AT hard limit); target p95 < 800 ms.
3. Logs appear on the manager dashboard within 5 s (real-time stream).
4. Manager view: stat band (Logs today, Active agents, Avg log time, Open incidents), Incoming Field Logs with channel chips (USSD / WA), Agent Roster with last-seen status.
5. **Incident escalation**: clicking an incident opens a modal with severity, quote, agent, ward and route checkboxes (County Security Desk, Campaign Ops Lead, Legal / IEBC Agent). *Escalate & notify* is disabled until at least one route is chosen. Escalation notifies the chosen routes by SMS and records an audit entry. Routes are configurable per workspace (Settings). Lifecycle: `OPEN → ESCALATED → ACKNOWLEDGED → CLOSED` (a route contact or coordinator acknowledges; a coordinator closes with a note). Field Ops has an incidents filter showing open ones first; the *Open incidents* stat counts OPEN + ESCALATED.
6. **Agent flow simulator** (USSD handset and WhatsApp chat) on the Field Ops page for training and demos. It runs the *same* menu specification as production (`contracts/field/ussd-menu.v1.json`) against a sandbox endpoint that never writes real logs.
7. Wrong PIN 3× locks the agent credential for 15 min and alerts the coordinator.

#### F-06 Agents (volunteer management)
*Moat: process power.* Nav label is **Agents**.

AC:
1. Register agent: name, phone (validated and normalised; the prototype accepted any text), role (Canvasser, Organiser, Field coordinator, Driver), ward (scope-limited). Saving sends an SMS invite with USSD PIN setup. Gated on name + valid phone. The agent role is labelled *Field coordinator* (enum `FIELD_COORDINATOR`) to avoid confusion with the `COORDINATOR` workspace-member role; the design label "Coordinator" is a text delta.
2. Optionally link an agent to an existing contact record.
3. Roster with role filter chips and counts, stat band (Total, Active this week, Wards covered n/N, Avg logs/agent).
4. **Coverage gaps** card: wards below target staffing (have/need bars); per-ward *Assign* pre-fills the register modal with that ward. Targets per ward are configurable (default derived from registered voters).
5. **Top agents** leaderboard by logs (7-day window).
6. Agent drawer: stats (logs, reached, events), ward reassignment (sends SMS confirmation), onboarding checklist (accepted invite & set PIN, briefing done, first log submitted), activity history linked to their field logs.
7. Assigning a ward outside campaign scope shows a non-blocking warning.
8. Volunteer count per ward is a geo layer (F-08).

#### F-07 Events (rallies, barazas, door-to-door, fundraisers)
*Moat: process power.*

AC:
1. Month calendar with colour-coded event pills (Rally `#A23A2E`, Baraza `#0E5A3B`, Door-to-door `#C98A2E`, Fundraiser `#6B4FA0`, Press conference `#2A6F9E`: v1.0 names press conferences, the design omits them), today ring, month navigation.
2. Upcoming list (today onwards only; the prototype listed past events too) with **RSVP fill** bars (green ≥ 60%, amber ≥ 30%, red below).
3. Event drawer: RSVP count/expected, *Send RSVP invite* (a broadcast to opted-in supporters in the event ward: needs `events.write` **and** `messages.send`, so COORDINATORs, who have no messaging spend, do not see it; it opens a confirm modal with recipients, parts, KES cost and balance after from the estimate endpoint, and handles insufficient balance; respects R-1 and R-5), logistics checklist per event (toggle, owner, strikethrough when done; the prototype shared one checklist state across all events), organiser card. An event's location is a ward (the prototype put the constituency "Turkana Central" in the ward slot).
4. Plan event modal: type, name, date, time, expected, ward (scope-limited), organiser. Create gated on name + date.
5. **Post-event attendance** (missing from design, required by v1.0): organiser or manager logs actual attendance within 48 h via web or WhatsApp bot. **Attendance rate** = actual / expected, banded green ≥ 90%, amber 60–89%, red < 60%. It drives the Geo *Events* layer and the attendance badges in the ward panel (v1.0's "pins" become a cartogram layer, D-08). RSVP fill and attendance rate are different metrics and are labelled separately.
6. Next event surfaces on Overview and candidate mobile (*Brief field agents* sends the event brief to assigned agents).

#### F-08 Geo-Intelligence
*Moat: cornered resource.* The signature screen.

AC:
1. Hex cartogram of the campaign area on a dark-green radial field with a 372 px detail panel.
2. **Five data layers**: Coverage, SMS delivery rate, Field ops volume, Volunteers, Events (attendance). Switching layers recolours the map and swaps legend + corner overlay metric.
3. Four colour bands: strong `#0E5A3B`, mid `#2E7D55`, patchy `#C98A2E`, cold `#A23A2E`. Each layer defines its own band thresholds in `contracts/geo/layers.v1.json` (03 §9.7), and the legend shows **all four bands with that layer's real thresholds**. *Prototype defects fixed:* the map used 4 colours but the legend showed 3; legends quoted thresholds (e.g. SMS ">90% / 80–90% / <80%") that differed from the colouring rule (one 70/52/38 scale for every layer); the Volunteers legend called 2–4 agents "mid" while 2 agents coloured cold.
4. **Zoom levels follow scope**: County scope: County → Constituency → Ward. MP: Constituency → Ward. MCA: Ward → Polling stations (*prototype defect fixed:* the MCA preset rendered the whole constituency instead of the ward's stations). Click drills down; breadcrumb navigates back.
5. Ward detail panel: status badge (Strong / Patchy / Needs attention), metric quad (contacts, volunteers, SMS delivery, coverage), polling-station list with per-station reach, recent field logs, events with attendance badges, *Message this ward* CTA (deep-links Messages with the ward preselected).
6. Date-range filter (7d / 30d / campaign-to-date / custom) applies to every layer (required by v1.0, missing in design).
7. Full ward-level render < 3 s for a 290-constituency (national/party) scope.
8. Export current layer at current zoom to CSV.
9. Tenant-scoped only; no cross-tenant data is ever rendered.
10. Overview hero shows a compact cartogram with working layer chips: Coverage, SMS rate, Density (= the Volunteers layer); clicking a cell opens Geo at that ward.

### Phase 2 — Moat deepeners

#### F-09 Constituent CRM (off-cycle)
*Moat: switching cost; kills election churn.*

AC:
1. Lives in the account's `OFFICE` workspace, so it works with **no active campaign** (header: "OFF-CYCLE · NO ACTIVE CAMPAIGN · IN OFFICE", grey status dot; during a campaign the header reads "IN OFFICE · CAMPAIGN ACTIVE" and the switcher jumps between the two). Constituents are contacts of the office workspace. Their consent is for casework updates only: intake asks "May we SMS you about this request?" and records the answer with evidence. Constituents are never enrolled in campaign messaging or sent the campaign double-opt-in SMS (DPA purpose limitation).
2. Views: **Board** (New → Triaged → In Progress → Resolved, drag to move), **List**, **Analytics**.
3. Categories with fixed colours: Road `#A23A2E`, Water `#2A6F9E`, School `#C98A2E`, Health `#0E5A3B`, Security `#6B4FA0`, Bursary `#B8742A`, Other `#857C6B`. Category filter pills with counts. Priority chips (High / Medium / Low), assignee, age.
4. Log issue: category, summary, constituent (search existing or create, with the casework consent question), phone, ward, priority.
5. Detail drawer: constituent with consent badge, meta, activity timeline; editable assignee (picker of saved agencies/teams + team members, with *add agency*) and priority. Each change writes a timeline entry. The timeline states whether an SMS was actually sent (the prototype always said "SMS delivered").
5a. VIEWER sees the stat band and Analytics view only (aggregates); no issue cards or constituent data.
6. **Resolve & Notify**: modal previews the resolution SMS generated from a workspace template (default: "Hujambo {first_name}! Your {category} request in {ward} has been completed. — {office_title} {candidate_name}."). If the constituent is `OPTED_IN`: green *Send SMS & Resolve*. Otherwise: amber *Resolve without SMS* (R-1).
7. Analytics: average days-to-close per category, open-status donut, SLA card (% resolved within 30 days, configurable).
8. Included in every plan; no extra fee off-cycle.

#### F-10 Campaign archive and resume
*Moat: switching cost; 5 years of history cannot be migrated.*

AC:
1. An account owner/admin archives a campaign workspace from Settings → Campaigns; a confirmation explains data is retained read-only, permanently. The workspace status becomes `ARCHIVED`; every write endpoint returns `409 workspace-archived`.
2. Archived workspaces stay in the switcher and in Settings → Campaigns (badge ARCHIVED). Opening one shows the same screens read-only (write controls hidden, "ARCHIVED · READ-ONLY" banner). Because the workspace *is* the campaign, every aggregate is naturally that campaign's.
3. Analytics exportable as CSV and PDF.
4. **Resume from archive** (wizard option): shows the archive summary (contacts, agents, events). Creating the new workspace copies all contacts whose status is `OPTED_IN` *at copy time* (with their consent evidence references), copies agents as inactive (to re-invite) with performance history, and links the new workspace to the account suppression list, so every phone revoked in any of the account's campaign workspaces stays blocked (R-2). `REVOKED`, `PENDING` and `OPTED_OUT` contacts are not copied.

#### F-11 Donor management
*Moat: switching cost; financial data is the stickiest.*

AC:
0. A **donor** is its own record (person or organisation, optional link to a supporter contact). Corporate donors such as *Lokol Holdings Ltd* are not supporter contacts and are never messageable through Sauti.
1. Summary band (donations count, average gift + median, top source), weekly contributions timeline, source split (M-Pesa, Cash, EFT, Cheque), top donors.
2. Ledger: donor, amount, source badge, M-Pesa ref (mono, green), date. **Live M-Pesa code search** highlights matching rows amber.
3. Log donation: donor (donor search, or new person/organisation), amount (KES), date, source chips. **M-Pesa source requires verification**: format check (`^[A-Z]{2}[A-Z0-9]{6,8}$`) client-side, then server lookup against ingested Daraja C2B confirmations matching code **and amount**. Verify states: `idle → checking → matched | pending (callback not yet received, retry) | not_found | amount_mismatch | already_linked`. Save is gated until `matched`; the button says what is missing. The design mentions "Daraja STK"; STK push (prompting a donor's phone to pay) is out of scope at MVP (D-12), C2B confirmations only.
4. Donor drawer: lifetime, average gift, compliance note (corporate KYC on file; anonymous-cash limit; individual threshold), history with Verified / Manual badges.
5. **Reconciliation**: unmatched inbound M-Pesa payments listed with *Match donor*; matching links the payment to a donor record (existing, or a new person/organisation donor) and marks it Verified. The design's "M-Pesa Reconciliation · 98.6% matched · Review N unmatched" card shows the live match rate and opens this list.
6. Export ledger CSV with all fields (audit-logged).
7. Compliance thresholds (disclosure, anonymous limit) are configurable values sourced from the Election Campaign Financing regulations and flagged in the UI; Sauti does not give legal advice.
8. Access per §4.3 (open decision D-01; the design contradicts itself: the Donors page badge says "OWNER & MANAGER ONLY", the Settings matrix says Owner + Finance). The page badge is generated from the matrix, so it always tells the truth.

#### F-12 WhatsApp broadcast
*Moat: counter positioning.*

AC:
1. SMS, WhatsApp or Both from one composer flow (F-04).
2. WhatsApp broadcasts use **Meta-approved templates** only. **Template manager** (missing from design; 03 §10): list templates with status (Approved / Pending / Rejected), submit new, variables mapping to merge tags. The composer in WhatsApp mode selects a template instead of free text.
3. Delivery and read receipts via Meta webhooks, shown per recipient (✓ Sent, ✓✓ Read).
4. Same consent rules as SMS (R-1) **plus a WhatsApp-specific opt-in**: a contact receives WhatsApp broadcasts only if `whatsapp_opt_in_at` is set with evidence that names WhatsApp (they messaged the campaign's WhatsApp number, ticked a WhatsApp box on the public form, or gave in-person consent naming WhatsApp). Meta's policy and DPA specificity both require it. The composer shows SMS-eligible and WhatsApp-eligible counts separately. WhatsApp opt-out keywords map to REVOKED.
5. Before build: confirm Meta's current WhatsApp Business policy on political campaigns and candidates, and current Kenyan template pricing (risk register §11). If political broadcasts are disallowed, F-12 is limited to the field bot and SMS stays the broadcast channel.

### Phase 3 — Network and scale (post-launch)

#### F-13 Party Command Center
Parent party account with candidate sub-workspaces; aggregate dashboards (supporters, delivery rates, coverage, resource gaps). AC: no access to a candidate's contacts without explicit OWNER delegation; aggregates refresh within 60 s.

#### F-14 Field agent marketplace
Opt-in public agent profiles (region, speciality, past campaigns, reputation from log consistency, attendance accuracy, manager ratings). Managers browse and hire by ward and role.

#### F-15 AI message assistance
Draft suggestions and A/B tests. AC: suggestion < 3 s; A/B picks 2 variants and a 10–30% sample, winner by WhatsApp read rate or SMS reply rate after a configurable window (default 30 min), then auto-sends to the rest. Bilingual English/Swahili. The composer's *AI rewrite* button (present in design) is the entry point. Provider and model: D-04.

### New in v1.1

#### F-16 Settings
Sub-nav: **Team & Roles** (members table with role badges, invite modal, permission matrix rendered from `rbac.v1.json` including the Coordinator column the design omitted), **Campaigns** (workspace cards, create wizard, archive), **Messaging & Gateways** (SMS balance with M-Pesa top-up request, sender IDs with CA approval status, gateway cards AT PRIMARY / Twilio STANDBY with live health), **Compliance & Data** (DPA toggles: double opt-in, auto STOP, anonymise field logs after 12 months, erasure ≤ 24 h; audit-log export; erasure request queue), **Escalation routes** (F-05), **Message templates** (CRM resolution template, WhatsApp templates F-12). Toggles that are legally required (auto-STOP, double opt-in for imports, 24 h erasure) are shown **on and locked** with an explanation; the design showed them as freely switchable, which would let a user disable R-2/R-3. *Anonymise field logs after 12 months* stays switchable and defaults **on** for new workspaces (the prototype showed it off; on is the data-minimisation default). **Field settings**: per-ward agent targets for Coverage Gaps (default: 1 agent per 1,000 registered voters, minimum 1), fundraising goal, election date, office title and candidate name used in templates.

#### F-17 Candidate mobile (`/m`)
Glanceable, phone-first PWA for the OWNER. Two screens, as designed; everything else opens the responsive workspace app.
- **Home**: greeting, dark-green hero (days to poll, momentum, 14-day supporter growth sparkline), 2×2 stat tiles, ground-strength ward bars (*See full map* opens Geo), next-event card, live field pulse. *View brief* opens a bottom sheet (event details, logistics done/total, assigned agents, RSVP fill). *Confirm* records that the candidate will attend and notifies the organiser by SMS.
- **AI Daily Briefing** (dark theme `#14110D`): "The one thing today" recommendation with *Assign agents* (deep link to Agents with the ward prefilled) and *Ask why* (explanation citing the evidence), momentum trio, weekly wins, war-chest progress (raised vs the workspace's fundraising goal, a Settings value).
- **Momentum** is deterministic: new supporters in the last 14 days vs the previous 14. ▲ Strong if growth > +10%, Steady within ±10%, ▼ Slipping below −10%.
- The briefing is generated nightly (06:00 EAT) from tenant metrics; every claim links to its source numbers.

#### F-18 Election-Day Command (Phase 3)
From design exploration Direction C (dark theme): live clock (EAT), SMS queued/throughput, live delivery rate, agents reporting n/N with silent agents, open incidents with critical banner (Escalate / Acknowledge), polling-station status grid (Reporting / Partial / Dark), gateway health, field stream, one-click GOTV broadcast to weak wards. Not in the handoff; requires design completion before build.

#### F-19 Public opt-in page
Each workspace gets a hosted sign-up form (`/join/:ws`) and an SMS opt-in keyword (`JOIN {KEYWORD}` to the shortcode, 04 §6.4). Captures name, phone, ward, explicit consent checkbox with the controller's identity and purpose stated; creates `PENDING` → double opt-in. Abuse limits (the endpoint is public and every submission costs an SMS): per workspace 200 opt-in SMS/hour and 1,000/day by default (OWNER-adjustable) with an alert at 80%; one opt-in SMS per phone per 30 days across all workspaces; a Cloudflare Turnstile challenge switches on automatically when a workspace's hourly rate passes 50% of its cap. This is the legitimate source of `source = FORM` contacts referenced throughout the design.

#### F-20 Platform admin console
Internal: tenant provisioning, plan limits, SMS balance adjustments, sender-ID registry, DSR deletions across tenants, health dashboards. All actions audited; 2FA required.

#### F-21 Notifications
In-app notification centre + optional SMS/email to staff for: import finished, broadcast finished/failed, scheduled send about to dispatch, high-severity incident, unmatched M-Pesa payments, erasure deadline approaching.

---

## 8. Key user flows

1. **Onboard a campaign**: Sauti provisions the account and invites the OWNER → set password + enrol 2FA → no workspaces yet: "Set up your first campaign" → wizard (position, area, name, election date; or resume from archive) → *Create workspace* → Supporters empty state → Import CSV (4,200 valid, 38 dupes, 12 invalid) → job runs (~45 s) with notification → OWNER invites the Campaign Manager → campaign active.
2. **Bulk SMS**: Messages → compose (live counter) → wards ×3 + tag `activist` → API returns 847 recipients, up to KES 339 (847 × 0.40 = 338.80, rounded up) → Review & Send → confirm → 847 deliveries queued → live report (612 delivered, 235 pending) → 10 min later 841 delivered, 6 failed, 99.3%.
3. **USSD canvassing log**: `*384#` → PIN → `1` campaign → `1` Canvassing → `47` → `1` Positive → "Logged! Canvassing: 47 contacts, Positive. Ward: Kalokol Central." → appears on manager feed and map within 5 s.
4. **Incident**: agent logs type 3 via WhatsApp → feed shows incident badge, Open incidents +1, notification to coordinator → coordinator opens escalation modal → selects County Security Desk + Ops Lead → Escalate & notify → SMS to routes, audit entry, incident status ESCALATED.
5. **Archive and off-cycle**: post-election the account owner archives the campaign workspace (it becomes read-only) → the account's `OFFICE` workspace is created (prompted on archive if it does not exist) → CRM-first nav → logs "Road damage on Turkwel bridge approach, Kalokol" for a constituent who agrees to SMS updates → assigned County Roads → IN_PROGRESS → 6 weeks later Resolve & Notify → SMS to the opted-in constituent.
6. **Resume**: next cycle → New campaign → "Resume from Senate 2027?" → summary (12,400 contacts, 45 agents, 8 events) → new workspace gets the 12,389 contacts still opted in (11 revoked since) plus the account suppression list → agents copied as inactive and re-invited.
7. **Donation verification**: Finance logs KES 5,000 M-Pesa `SI47KL2901` → Verify → server matches C2B confirmation of KES 5,000 → Record donation enabled → saved Verified.

---

## 9. Non-functional requirements

### 9.1 Performance
| Requirement | Target | Measured by |
|---|---|---|
| API read p95 | < 200 ms | Prometheus histogram |
| API write p95 | < 500 ms | Prometheus histogram |
| Geo dashboard full render (290-constituency scope) | < 3 s | Playwright + Lighthouse trace |
| Web LCP, mid-range Android on 4G (Kenya) | < 2.5 s | Lighthouse CI, Moto G Power profile |
| Route JS (gzip) | ≤ 180 KB initial per route | Bundle analyzer budget in CI |
| SMS throughput | > 50,000 msgs/h per tenant | Queue metrics + AT confirmations |
| CSV import 5,000 rows | < 60 s | Job timer |
| USSD response per input | < 5 s hard, p95 < 800 ms | AT session logs |
| Field log → dashboard | < 5 s | Synthetic probe |
| Delivery webhook → report | < 30 s | Synthetic probe |

### 9.2 Scale
1,000 concurrent tenants at peak; up to 500,000 contacts per tenant (Governor); ~5M contacts system-wide; 2,000 concurrent USSD sessions.

### 9.3 Availability
99.5% monthly uptime. SMS failover AT → Twilio within 30 s. DB RPO < 1 min, RTO < 5 min. If the analytics replica is down, dashboards serve cached data with a staleness indicator; messaging, CRM and field logs are unaffected.

### 9.4 Security
JWT RS256, 15-min access / 7-day rotating refresh (refresh in httpOnly cookie, never in JS). RBAC on every route + RLS. Rate limits per user and per workspace (reads 300/min per user and 1,200/min per workspace; writes 60/min per user and 300/min per workspace); login 10/min per (client IP, email) and 20/hour per account; refresh 30/min per refresh family, never per IP (carrier NAT). Exact rules: 02 §7.3. v1.0's 100/50 per tenant would throttle a three-person team using the designed live UI; this change is D-13. TLS 1.3 at edge, mTLS internally. Secrets in GCP Secret Manager. 2FA per the single list in 02 §7.3.

### 9.5 Compliance
DPA 2019: affirmative, specific, revocable consent on every contact; erasure ≤ 24 h (stricter than the 30-day statutory window, D-02); documented retention schedule; field logs anonymised after 12 months by default. Data residency and cross-border transfer: D-05. CA Kenya: registered sender ID before production (≥ 6-month lead time). WhatsApp: pre-approved templates (1–14 days review). Immutable audit trail (R-6).

### 9.6 Accessibility and localisation
WCAG 2.2 AA. The design's faint label colour `#857C6B` measures 3.95:1 on paper and fails AA for its 9.5–11 px uses; v1.1 tokens darken text uses to `#746C5D` (4.97:1) and keep `#857C6B` for non-text (03 §3.4, D-07). English (en-KE) at launch, all strings externalised for Swahili (sw-KE). KES formatting `en-KE`, timezone Africa/Nairobi (EAT) everywhere.

---

## 10. Integrations

| Integration | Role | Notes |
|---|---|---|
| Africa's Talking SMS | Primary SMS, delivery webhooks, inbound (STOP) | Negotiate > 200 calls/min enterprise limits 4 months pre-launch |
| Africa's Talking USSD | Field agent channel | 182-char screens, 5 s timeout |
| Twilio SMS | Failover | Circuit breaker, 30 s |
| WhatsApp Business Cloud API | Broadcasts, field bot, read receipts | Business verification; template approval |
| M-Pesa Daraja | C2B confirmation ingest for reconciliation | Read-only; no payouts |
| Claude (LLM) | F-15 drafts, F-17 daily briefing | Behind `services/llm`; provider/model D-04 |
| GCP Cloud SQL (PostgreSQL 16 + PostGIS 3.4) | Primary DB + read replica | Managed failover |
| GCP Memorystore (Redis) | Queues (BullMQ), USSD sessions, rate limits, cache | HA |
| Cloudflare | Edge TLS, WAF, DDoS | |

---

## 11. Risks

| Risk | L | I | Mitigation |
|---|---|---|---|
| IEBC boundary change before 2027 | M | H | `boundary_year` versioning; re-seed pipeline with reconciliation test |
| CA rejects sender ID | L | Critical | Register 6 months early; Twilio shortcode interim |
| Meta rejects templates | M | M | Submit 10+ generic templates 3 months early; SMS stays primary |
| Election-cycle churn | High if unaddressed | Existential | CRM (F-09) live within 90 days of first active campaign; off-cycle plan |
| AT rate-limit breach at peak | M | H | Enterprise limits; per-second worker rate limiting; failover |
| Personalised SMS throughput (one API call per recipient) below the 50k/h NFR | M | H | Confirm AT per-call recipient limits and enterprise call rate before BE-1; group recipients by identical rendered text; show ETA (02 §8.1) |
| Meta disallows political broadcasts or prices them above KES 0.60 | M | M | Verify policy and pricing before FE-1 Sprint 5; SMS remains the primary channel |
| Non-consented message sent | L | Critical | DB-level gate (R-1), audit on every dispatch, legal review, invariant tests in CI |
| Cost estimate ≠ bill | M | H | Shared segment-codec package used by web and messaging; property tests (R-5) |
| Data-residency challenge | M | H | D-05: legal review before launch; personal data stays in GCP region per decision |
| Telco builds competitor | L | H | 3+ reference campaigns fast; CRM depth and history lock-in |
| Political-violence misuse of incident data | L | H | Incident routes restricted to configured contacts; audit; no public exposure |

---

## 12. Success metrics

| Metric | Year-1 target | Source |
|---|---|---|
| Paying tenants at peak | 100 | Billing |
| ARR | KES 5M+ | Billing |
| SMS dispatched | 10M | `messaging.deliveries` count |
| Avg SMS delivery rate | > 92% | DELIVERED / (DELIVERED + FAILED) |
| 90-day post-election churn | < 30% | Billing |
| Off-cycle CRM adoption | > 40% of tenants | Tenants with ≥ 1 issue outside active campaign |
| Manager NPS | > 50 | In-app survey |
| API read p95 | < 200 ms | Prometheus |
| Time to first broadcast (new tenant) | < 10 min median | Product analytics funnel |
| Field log completion time | < 2 min median | `field.logs` session duration |
| Broadcasts billed above their estimate | 0 | Messaging reconciliation job |

---

## 13. Traceability: requirement → screen → doc section

| Req | Screen(s) | Frontend | Backend |
|---|---|---|---|
| F-01 | Settings (Team, Campaigns, wizard), header switcher, auth | 03 §4, §5, §9.10 | 04 §3.2, §4 (auth, workspaces, members) |
| F-02 | Geo, all area pickers | 03 §9.7 | 04 §3.5 (schema), geo service in 02 §9 |
| F-03 | Supporters | 03 §9.2 | 04 §3.2, §4 (contacts, imports) |
| F-04 / F-12 | Messages | 03 §9.3 | 04 §3.3, §6 (messaging) |
| F-05 | Field Ops | 03 §9.4 | 04 §3.4, §7 (field) |
| F-06 | Agents | 03 §9.6 | 04 §4 (agents) |
| F-07 | Events | 03 §9.5 | 04 §4 (events) |
| F-08 | Geo, Overview | 03 §9.1, §9.7 | 04 §9 (analytics), 02 §9 |
| F-09 | Constituent CRM | 03 §9.9 | 04 §4 (crm) |
| F-10 | Archive / resume | 03 §9.10, §10 | 04 §4 (workspaces) |
| F-11 | Donors | 03 §9.8 | 04 §3.6, §4 (donations), §8 (payments) |
| F-15 / F-17 | Messages AI, Candidate mobile | 03 §9.3, §9.11 | 04 §10 (llm) |
| F-16 | Settings | 03 §9.10 | 04 §4 (workspaces, members, compliance) |

---

## 14. Glossary
**Account**: the principal (candidate or organisation) that owns workspaces, billing and the campaign suppression list. **Workspace / tenant**: the isolated data boundary; either a **campaign** workspace (one seat in one election cycle) or an **office** workspace (casework). **IEBC**: Independent Electoral and Boundaries Commission. **DPA 2019 / ODPC**: Kenya Data Protection Act and its regulator. **Consent status**: `OPTED_IN` agreed; `PENDING` not yet; `OPTED_OUT` declined; `REVOKED` withdrew after agreeing, permanently blocks messaging. **RLS**: Postgres row-level security. **USSD**: session protocol on any GSM phone, no data needed. **AT**: Africa's Talking. **Segment / part**: one billable SMS unit. **GSM-7 / UCS-2**: SMS encodings (160/153 vs 70/67 chars). **Baraza**: community meeting. **GOTV**: get out the vote. **C2B**: M-Pesa customer-to-business payment.
