# Sauti — Decisions Log

> Conflicts found between PRD v1.0, the design handoff and Amoni's engineering rules, each with a default so work is not blocked. **Open** items need Amoni's call by the date noted (also listed in 05). Changing a default is cheap until then.

| ID | Topic | Status | Needed by |
|---|---|---|---|
| D-01 | Who can view the donor ledger | **OPEN** | Sprint 3 |
| D-02 | Delete semantics and erasure SLA | **OPEN** (default set) | Sprint 3 |
| D-03 | Tenancy: account → isolated campaign/office workspaces | **Resolved** (Amoni, 2026-11-28: "each campaign is an isolated workspace") | — |
| D-04 | LLM provider and model in production | **OPEN** | BE-2 (dev uses local Claude Code) |
| D-05 | Hosting split and data residency | **OPEN** | Before BE-0 deploys real personal data |
| D-06 | Candidate mobile as PWA, not native | Resolved | — |
| D-07 | Accessibility colour adjustments to tokens | **OPEN** (default set) | Sprint 1 |
| D-08 | Hex cartogram now, boundary map later | Resolved | — |
| D-09 | Real icons in the nav rail | **OPEN** (default set) | Sprint 1 |
| D-10 | Legal compliance toggles locked on | Resolved | — |
| D-11 | Backend service split | Resolved | — |
| D-12 | M-Pesa STK push for donations | **OPEN** (default: no) | Sprint 8 |
| D-13 | Rate limits per user + workspace | **OPEN** (default set) | Sprint 3 |
| D-14 | Parallel backend track / compressed delivery | **Resolved: speed first** (Amoni, 2026-11-28: "we do not have time, if we can do this before next week the better") | — |
| D-15 | Scope and timeline vs the Aug 2027 election | **Resolved: compressed build** (see D-14) | — |
| D-16 | Billing wallet at account level | **OPEN** (default set) | Sprint 1 |
| D-17 | WhatsApp-specific opt-in separate from SMS consent | **OPEN** (default set) | Sprint 3 |
| D-18 | Tenant offboarding / account deletion (gap) | **OPEN** (gap logged) | Before BE-2 |
| D-19 | Platform admin console (F-20) in the MVP | **Resolved: build now, mock-first** (Amoni, 2026-11-28: "Option 1 is best") | — |

---

### D-01 Donor ledger visibility — OPEN
The design contradicts itself and the PRD:
- **PRD v1.0 F-11:** OWNER and CAMPAIGN_MANAGER only.
- **Donors prototype header:** "🔒 OWNER & MANAGER ONLY" (agrees with the PRD).
- **Settings prototype matrix:** View ledger = Owner + Finance; Log donations = Owner + Manager + Finance (Manager logs but cannot view).

Options:
1. *Settings matrix (default)*: separation of duties; Finance owns money; Manager logs cash collected at events and sees only their own entries.
2. *PRD + Donors header*: Manager sees the full ledger; Finance also sees it.
3. *Configurable per workspace* by OWNER (doubles the role test matrix).

Recommendation: 1, but 2 is defensible because two of three sources agree on it. Either is a one-line change in `rbac.v1.json` plus tests. The Donors header badge is generated from the matrix, so it can never disagree again.

### D-02 Delete semantics and erasure SLA — OPEN (default set)
- **PRD F-03:** soft delete by default; hard delete for DPA requests within 24 h. **PRD §7.5:** deletion within 30 days. **Design:** "Delete is a DPA hard-delete with 24h erasure"; Settings toggle "Honour erasure requests within 24h".
- **Default:** two actions. *Remove* = soft delete (30-day restore). *Erase (DPA request)* = hard delete with a 24 h SLA (stricter than statute, consistent with design and F-03). The 24 h toggle is shown locked on.
- **Ask:** confirm 24 h is operationally acceptable (erasure job + on-call alarm at 20 h).

### D-03 Tenancy model — OPEN (default set)
The first draft of these docs made contacts workspace-level with several campaigns per workspace. The design says otherwise: "Each campaign is an isolated workspace… data never crosses between them", the wizard button is *Create workspace*, and the PRD's resume flow copies opted-in contacts into the new campaign.

**Default now:** an **account** (the candidate or organisation) has **account members** (ACCOUNT_OWNER, ACCOUNT_ADMIN, who create and archive workspaces; provisioning invites the first owner) and holds several **workspaces**: one `CAMPAIGN` workspace per seat per cycle, plus an `OFFICE` workspace for casework. The workspace is the tenant and RLS boundary. Resume copies the contacts still opted in. An account **suppression list** makes a STOP in any campaign workspace binding in all of the account's campaign workspaces (R-2) without copying consent rows that could drift; the office workspace has its own suppression because casework is a separate purpose. Casework constituents live in the office workspace, which keeps casework consent separate from campaign consent (DPA purpose limitation).

Alternative: one workspace per candidate, with campaigns as cycles inside it (contacts shared across cycles). It is simpler for resume, but contradicts the design's isolation copy and mixes casework and campaign consent.

**Ask:** confirm the default.

### D-04 LLM provider and model — OPEN
- **PRD F-15 / §8:** Anthropic Claude API, model `claude-sonnet-4-6`.
- **Amoni's standing rule:** no hosted LLM API unless explicitly instructed; route through local Claude Code; use the best available model.
- **Conflict:** a multi-tenant cloud SaaS cannot depend on a developer's local CLI in production.
- **Default:** `services/llm` ships with the local Claude Code adapter for development and evals. The API adapter exists behind the same contract, disabled. The model is the best available Claude model (the PRD's model ID is outdated). AI buttons stay hidden in production until this is decided.
- **Ask:** approve a hosted provider for production (and which one), or keep AI dev-only for now.

### D-05 Hosting and data residency — OPEN
- **Handoff:** a single React app deployed to Vercel. **PRD:** GCP (Cloud SQL, Memorystore, GKE) and Cloudflare.
- **Concern:** Kenya's DPA 2019 restricts cross-border transfer of personal data without safeguards, and its regulations require some processing in Kenya. GCP's nearest region is Johannesburg; Vercel functions run outside Kenya.
- **Default:** web on Vercel serves UI only. All personal data stays in one GCP region, and the browser calls the api origin directly. BFF auth routes store and cache nothing, **but credentials, emails and client IPs transit them**: either pin the BFF functions to the region nearest the data, or move the BFF onto GKE next to api. Include this transit explicitly in the legal review.
- **Ask:** commission the legal review (05 long-lead list) and choose the region before BE-0 deploys real personal data. A Kenyan cloud or colocation option may be required.

### D-06 Candidate mobile is a PWA — Resolved
PRD non-goal: no native app at MVP. The design's iOS frames are a review scaffold. `/m` ships as an installable PWA with the two designed screens.

### D-07 Accessibility token adjustments — OPEN (default set)
Measured contrast (full table and audit script in 03 §3.4). Failures in the handoff:
- `#857C6B` labels: 3.95:1.
- `#9A8F7D` timestamps: 3.05:1.
- Amber text: 2.93:1.
- White or cream on amber and bronze pills: 2.47–3.77:1.
- Pending badge and note text: 4.24 and 4.42:1.
- Rally eyebrow: 3.77:1.
- Briefing meta: 3.54:1.
- Cream labels on patchy hexes: 2.47:1.

**Default:** darkened text variants and ink text on amber/bronze fills; decorative uses keep the original colours. The visual change is subtle.

**Ask:** approve deviating from "pixel-perfect" for these pairs.

### D-08 Cartogram now, boundary map later — Resolved
PRD F-08 describes a choropleth on ward polygons with event pins. The final design is a hex cartogram. Decision: ship the cartogram (design-final, no tile infrastructure, and equal-sized hexes keep sparse rural wards readable). Event attendance becomes a layer plus ward-panel badges instead of pins. A MapLibre boundary view is a Phase 3 option.

### D-09 Nav rail icons — OPEN (default set)
The rail uses 9 px dots with hover titles only, so items cannot be identified without hovering and are not accessible. **Default:** 20 px line icons (Lucide-style, 1.5 stroke) in the design colours, keeping the brick dot as the active marker. **Ask:** approve, or supply icon designs.

### D-10 Legal toggles locked — Resolved
The design lets users switch off double opt-in, auto STOP and 24 h erasure. These enforce R-2, R-3 and DPA obligations, so they render locked on with an explanation. *Anonymise after 12 months* stays switchable and defaults on (the prototype showed it off).

### D-11 Backend service split — Resolved
PRD implies one NestJS backend; Amoni's architecture rules want independent services. Decision: `api` (NestJS modular monolith for CRUD domains, module boundaries enforced) plus separate `messaging`, `field`, `geo`, `payments`, `analytics`, `llm` services where load profile, failure isolation or compliance weight justify a separate deploy (02 §4).

### D-12 M-Pesa STK push — OPEN (default: no)
The Donors prototype mentions "Daraja STK". STK push sends a payment prompt to a donor's phone. It is still not Sauti holding money, but it is initiating a collection, which edges toward the PRD non-goal ("reconciliation only"). **Default:** C2B confirmations only. **Ask:** whether donor-initiated STK prompts (e.g. from the public page) are wanted later.

### D-13 Rate limits — OPEN (default set)
PRD v1.0 sets 100 reads/min and 50 writes/min per tenant. The designed live UI (SSE fallback polling, infinite scroll, estimates, multi-person teams) would hit that during normal use. **Default:**
- Reads: 300/min per user and 1,200/min per workspace.
- Writes: 60/min per user and 300/min per workspace.
- Login: 10/min per (client IP, email) and 20/hour per account. Refresh: 30/min per refresh family. Never per bare IP: Kenyan carrier NAT puts whole offices behind one address.

The frontend also never sends a request per keystroke (03 §6.3). **Ask:** approve.

### D-14 Parallel backend track — OPEN (default: serial)
`.claude/rules/delivery-phasing.md` requires one phase at a time. Running the backend phases alongside FE-1/FE-2 (separate session and service, starting 2026-12-14) moves the end of hardening from 2027-05-30 to 2027-04-04, about 8 weeks earlier (calendar in 05). It breaks that rule. **Default:** serial. **Ask:** approve the parallel track as an explicit, documented exception, or keep it serial.

### D-15 Scope and timeline vs the election — OPEN
Today is 2026-11-28 and no code exists. PRD G7 wants the platform battle-tested by 2027-02-10 (6 months before polling day). The computed calendar (05) reaches end of hardening on 2027-05-30 (serial) or 2027-04-04 (parallel). Production SMS is also gated by CA sender-ID registration (≥ 6 months, ≈ June 2027 if filed in December).

Options:
1. *Accept a later "battle-tested" date* (parallel track, pilot with 2–3 reference campaigns from April 2027, ~4 months of real use before polling day), keeping full scope.
2. *Cut the election-critical MVP*: F-01..F-08 + F-19 hardened first (target March 2027); F-09 CRM, F-10 archive and F-11 donors follow after the election when churn protection matters most.
3. *Keep the serial plan and full scope* and accept a ~10-week pilot window before polling day.

**Default until decided:** option 3 (the plan in 05 as written: serial phases, full scope). Recommendation: 1 + start the CA, AT, Meta and Daraja applications this week, whatever is chosen. Option 2 is the safest for election readiness, but it defers donors, which campaigns use from day one.

### D-16 Billing wallet at account level — OPEN (default set)
PRD v1.0 does not say where SMS credit lives. **Default:** one prepaid KES wallet per **account**, shared by all its workspaces, with per-workspace spend reporting. Top-up and plan changes need the account role (ACCOUNT_OWNER), so a consultant who is OWNER of one workspace cannot spend or top up another person's account. The header "SMS units" is the wallet balance divided by the current SMS rate (WhatsApp sends debit KES too). Alternative: a wallet per workspace (simpler accounting, but a candidate with two seats tops up twice). **Ask:** confirm.

### D-17 WhatsApp-specific opt-in — OPEN (default set)
The design treats consent as one status for SMS and WhatsApp. Meta's policy requires an opt-in that names WhatsApp, and DPA consent must be specific. **Default:** keep `consent_status` as the SMS consent and add a separate WhatsApp opt-in with its own evidence; WhatsApp broadcasts reach only contacts with both. Consequence: WhatsApp audiences start small for imported lists. **Ask:** confirm; include it in the legal review.

### D-18 Tenant offboarding / account deletion — OPEN (gap logged)
PRD v1.0 gives OWNER the right to "delete the account", and retention rules refer to offboarding, but no flow exists in v1.1. Needed: export-then-delete for a workspace and for an account, a cooling-off period, what survives (suppression hashes for opt-out honouring, the audit log for its legal retention), and billing closure. **Owner:** Amoni + legal review. **Needed by:** before BE-2 (contracts written in BE-2, UI in a later FE sprint).

### D-19 Platform admin console (F-20) in the MVP — Resolved
v1.1 planned a provisioning CLI for MVP and the F-20 console later as a separate app. Amoni chose the console now (2026-11-28), so Sauti staff can onboard candidates without an engineer. Built as `services/admin` (port 3001), mock-first like `services/web`, sharing `@sauti/design-tokens`, `@sauti/ui` and the provisioning contract `@sauti/provisioning` (plans, limits, account invite). Scope: staff sign-in + 2FA; accounts list; provision account (plan, owner, opening SMS credit) → owner invite; per account: invites (resend/revoke), plan + limit overrides, wallet (adjust with reason, apply unmatched M-Pesa top-ups, ledger), sender IDs, suspend/reactivate, audit; cross-account sender-ID registry (CA decisions), data-request queue (24 h), health, global audit log. The CLI is still written at BE-0 as the first backend for the console's *Provision* action. Consequence for D-16: the mocks now implement the account-level wallet default.

### Compressed-delivery mode (from D-14/D-15, 2026-11-28)
Amoni chose speed. What changes, explicitly (an exception to `.claude/rules/delivery-phasing.md` one-sprint-at-a-time, approved by this decision):
- Work runs continuously rather than in weekly sprints; sprints in 05 become an ordered checklist.
- Frontend screens are built directly from the prototypes with typed in-process mocks (`services/web/src/mocks`), typed against hand-written contract types in `packages/contracts-ts`. The OpenAPI file, Orval codegen and MSW come when the backend starts; the mock layer keeps the same function boundaries so the swap is mechanical.
- Variant tournaments for design gaps are skipped; gaps follow existing patterns.
- Kept, because they protect product rules: unit tests for `sms-codec`, `phone-ke`, `rbac`; type-checking; a production build passing.

