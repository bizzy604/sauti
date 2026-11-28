# Sauti — Delivery Plan (frontend first)

> Planning doc of record. Per `.claude/rules/delivery-phasing.md`: one sprint or phase at a time; a sprint closes only when every exit criterion is checked with evidence linked; a failed validation stops the line at the current phase.
> Sprint length: 1 week. Status legend: ☐ not started · ◐ in progress · ☑ done (with evidence link).
> Today: Sat 2026-11-28. Sprint 1 starts Mon 2026-11-30.

---

## Strategy

1. **Contract before code.** Every sprint's first task writes or extends the contract slice for its screens (`contracts/openapi/sauti-api.v1.yaml`, events, specs). The slice is reviewed, then frozen for the sprint.
2. **Frontend builds against typed mocks** (Orval client + hand-written MSW handlers validated by the generated zod schemas, 03 §6). Every screen is complete with fixture data, including empty, error, role and archived states.
3. **Critic loop per screen** (CLAUDE.md fan-out): builder output → blind A/B against the prototype (03 §12.4) → loop until pass. Evidence in `/tmp/sauti-parity/critique/<screen>/`.
4. **Serial phases by default.** FE-0 → FE-1 → FE-2 → BE-0 → BE-1 → BE-2 → Hardening. The backend implements the frozen contract phase by phase; each implemented endpoint is removed from `src/mocks/enabled.ts`. Staging runs with zero mocks.
5. A parallel backend track (BE-0 starting once Sprint 2's contract is frozen, in a separate session and service) would cut ~8 weeks but breaks the one-phase-at-a-time rule. It is **not planned** unless Amoni approves D-14.

### Calendar (computed from 1-week sprints, no slack)
| Phase | Serial (default) | With D-14 parallel track |
|---|---|---|
| FE-0 | 2026-11-30 → 2026-12-13 | same |
| FE-1 | 2026-12-14 → 2027-01-17 | same |
| FE-2 | 2027-01-18 → 2027-02-07 | same |
| BE-0 | 2027-02-08 → 2027-02-21 | 2026-12-14 → 2026-12-27 |
| BE-1 | 2027-02-22 → 2027-04-04 | 2026-12-28 → 2027-02-07 |
| BE-2 | 2027-04-05 → 2027-05-02 | 2027-02-08 → 2027-03-07 |
| Hardening | 2027-05-03 → 2027-05-30 | 2027-03-08 → 2027-04-04 |

**G7 ("battle-tested ≥ 6 months before the 10 Aug 2027 election" = by 2027-02-10) is not reachable on either schedule.** Serial hardening ends ~10 weeks before polling day; the parallel track ends ~18 weeks before. The CA sender-ID lead time (≥ 6 months from a December 2026 application ≈ June 2027) is also a hard external gate on production SMS. Decision D-15 (scope and timeline) is needed by the end of Sprint 1.

---

## Phase FE-0 — Foundation (Sprints 1–2)

### Sprint 1 — Monorepo, contracts core, tokens, shell
| # | Task | Status |
|---|---|---|
| 1 | Init monorepo (pnpm + Turborepo), CI skeleton, pre-commit (lint, typecheck, gate tests, gitleaks) | ☐ |
| 2 | Verify library choices from 03 §2 (latest stable, recency, maintenance; incl. Next.js `middleware` → `proxy` naming); pin exact versions; record in `docs/adr/0001-frontend-libraries.md` | ☐ |
| 3 | **Contract slice 1:** token types and login state machine (02 §7), OpenAPI for `auth/*` (login → challenge/enrol, 2fa verify, refresh `{ws?}`), `me`, `me/2fa`, `me/sessions`, `accounts/{acc}` + members + invites + workspaces, `invites/{token}`, `workspaces/{ws}` (kind, status, scope, readOnly), `scope-units`, `geo/units`, `notifications`, `billing/sms-balance`, `gateways` (header pills); `contracts/sse` envelope + `notifications` topic; JSON Schema for `rbac.v1.json` (02 §5.3) | ☐ |
| 4 | `contracts/rbac/rbac.v1.json` from PRD §4.3 + `packages/rbac` (`can`, access level, `redact`) with a test per capability × role | ☐ |
| 5 | `packages/design-tokens` from 03 §3.1 (a11y-adjusted, D-07) + `scripts/contrast-audit` in CI (03 §3.4) | ☐ |
| 6 | `packages/phone-ke`, `packages/sms-codec` with full gate tests (03 §12.1) | ☐ |
| 7 | Orval codegen for slice 1; MSW setup incl. an auth mock that enforces refresh rotation + reuse detection with the 30 s grace (02 §7.3); `MOCK_NOW`; fixture skeleton + scenarios `default`, `empty`, `office`, `archived`, roles | ☐ |
| 8 | Next.js scaffold, fonts, i18n, Storybook; shell: IconRail (canonical + office variants), AppHeader driven by the per-route config table (03 §4), TabStrip, workspace switcher, Session/Workspace contexts, nav gating (the account menu is built in Sprint 2 after its design) | ☐ |
| 9 | Rail icons (D-09: decide this sprint) | ☐ |

### Sprint 2 — Auth, onboarding, UI kit, parity harness
| # | Task | Status |
|---|---|---|
| 1 | Contract slice 2: `search`, `POST /accounts/{acc}/workspaces` request/response, `geo/units` search | ☐ |
| 2 | **Design first** (03 §10, critic against the named analog): login, 2FA challenge, forced enrolment, forgot/reset, invite accept, `/start`, account menu + profile/security pages, empty/loading/error/403/404, global search popover, notifications centre, archived banner | ☐ |
| 3 | UI kit components (03 §3.5) with stories for every state | ☐ |
| 4 | BFF auth routes (`login`, `2fa`, `refresh {ws?}`, `logout`, CSRF cookie, signed client IP), request interceptor, cross-tab single-flight refresh (Web Locks + BroadcastChannel), the auth screens and account menu from task 2 | ☐ |
| 5 | **Create Campaign wizard** (Position · Scope · Confirm, national area picker, election date; *resume* option hidden until Sprint 9) reached from `/start`: pulled into FE-0 because onboarding depends on it. Settings → Campaigns reuses it in Sprint 9 | ☐ |
| 5b | Global search popover + notifications centre built | ☐ |
| 6 | Parity harness: serve `design/reference`, capture prototypes (incl. mobile crop rule), capture app with frozen clock, mask accepted deltas, pixelmatch, side-by-side output | ☐ |
| 7 | Lighthouse CI job (mobile profile) on the shell and login; bundle budget check | ☐ |
| 8 | Provisioning CLI contract and a fixture account for local dev (backend implements in BE-0) | ☐ |

**FE-0 exit criteria**
- ☐ Gate suite green, < 2 s per package; CI green; contrast audit passes.
- ☐ Shell parity ≤ 2% vs every prototype's header/rail/tab variant; critic PASS recorded.
- ☐ Role scenarios change rail, header actions and tabs exactly per `rbac.v1.json` (test).
- ☐ Login → 2FA (challenge and forced enrolment paths) → `/start` → Create Campaign wizard → new workspace → Overview placeholder works on MSW.
- ☐ Two tabs on two workspaces refresh independently, and five tabs reloading at once trigger exactly one refresh, against the reuse-enforcing auth mock (test).
- ☐ `mocks.contract.test.ts` green (every handler × scenario validated by zod).

---

## Phase FE-1 — Campaign core screens (Sprints 3–7)

| Sprint | Screens | Contract slice (written first) |
|---|---|---|
| 3 | Overview (9.1), Supporters list + detail + add/edit + remove/restore (9.2) | `overview` (incl. feed, lastBroadcast, nextEvent shapes), `contracts/geo/layers.v1.json` (pulled forward from Sprint 7), SSE `field-logs` payload, `GET /broadcasts?limit=1` + `GET /broadcasts/{id}` read shape (for the Last Broadcast link), `POST /events/{id}/brief`, contacts, lookup, tags, stats, activity, restore |
| 4 | Supporters import wizard + bulk actions + erase; Agents (9.6) incl. ward targets | imports, selection, bulk, erase, agents, ward-targets |
| 5 | Messages composer + review + schedule + AI rewrite states + segments (9.3) | estimate, broadcasts, segments, sender-ids, balance, ai/draft |
| 6 | Delivery report + history; WhatsApp template manager; Field Ops incl. simulators, incidents lifecycle (9.4) with `ussd-menu.v1.json` + `packages/field-flow` | deliveries, cancel, wa-templates, field-logs, incidents (escalate/ack/close), escalation routes, sandbox, SSE |
| 7 | Events (9.5) incl. attendance + candidate confirm; Geo-Intelligence (9.7) incl. table view, date range, `layers.v1.json` | events, logistics, attendance, geo map/detail/export |

Per-screen definition of done (applies to every row):
- ☐ All 03 §9 acceptance tests pass (Vitest + Playwright on MSW, frozen clock).
- ☐ Empty, loading, error, 403 and archived (read-only) states implemented.
- ☐ Role matrix test passes for the route.
- ☐ Parity ≤ 2% with only listed deltas masked; **critic PASS** with evidence path.
- ☐ axe: 0 serious/critical; keyboard script passes; contrast audit passes.
- ☐ Bundle budget respected.

**FE-1 exit criteria**
- ☐ Every FE-1 screen meets its definition of done.
- ☐ E2E: import, compose → send → report, schedule → cancel, USSD log, incident escalate → ack → close, plan event + attendance, register agent from gap, geo drill + message ward.
- ☐ Geo 1,450-unit render < 3 s; Supporters 12,400-row scroll smooth.
- ☐ Contract tagged `contracts-v1.1`.
- ☐ Meta political-messaging policy and WA pricing confirmed (01 F-12 AC-5) before Sprint 5 closes.

---

## Phase FE-2 — Moat deepeners (Sprints 8–10)

| Sprint | Screens |
|---|---|
| 8 | Donors (9.8) incl. donor records, verify states, reconciliation; Constituent CRM (9.9) board/list/analytics, assignee/priority, resolve, office workspace rail |
| 9 | Settings (9.10): Team (invites, ownership transfer), Campaigns (account workspace cards, wizard reused from Sprint 2 with the resume option enabled, archive), Messaging & Gateways (top-up, sender ID request), Compliance (locked toggles, audit export, erasure queue), Field settings, Escalation routes |
| 10 | Candidate mobile `/m` (9.11) PWA + briefing + View brief/Confirm; public opt-in `/join/:ws`; responsive < 768 for workspace screens |

**FE-2 exit criteria**
- ☐ Every FE-2 screen meets the definition of done.
- ☐ `office` scenario: CRM-first rail, off-cycle header status, full CRM flow; `archived` scenario: read-only banner, no write controls on any screen.
- ☐ `/m` installable PWA, LCP < 2.5 s (Moto G profile), offline stale view.
- ☐ Full-app E2E suite green on MSW. **Frontend feature-complete against contract.**

---

## Backend phases (start after FE-2 closes, unless D-14 approves a parallel track)

| Phase | Scope (04 §13) | Exit criteria |
|---|---|---|
| **BE-0** | Infra, migrations, auth/accounts/workspaces/members, provisioning CLI, RLS, geo seed (Turkana → national), outbox/streams | Isolation + RLS suites green (fresh and pooled connections); geo seed reconciles counts; FE-0 endpoints served live |
| **BE-1** | Contacts/consent/imports, messaging (AT grouped bulk, Twilio failover, DLR, STOP, transactional), field (USSD, WA, sandbox, incidents), agents, events, analytics v1, SSE | Consent suite green; k6 targets met (with the AT rate actually granted); AT/WA sandbox nightly green; FE-1 endpoints live |
| **BE-2** | CRM, archive/resume-copy, donors/donations + payments, WA templates, compliance/erasure, llm + evals | Eval thresholds met; erasure receipts verified across schemas; FE-2 endpoints live; staging has zero mocks |
| **Hardening** | Election-scale load tests, chaos drills (AT outage, Redis loss, DB failover), DPA legal review, pen test, CA sender ID live | All NFR targets measured; runbooks written; election freeze plan approved |
| **BE-3 / FE-3** | Party command, Election-Day Command (design first), marketplace, A/B testing | Per feature |

---

## Decisions needed (06-DECISIONS.md), by when
| Decision | Needed by |
|---|---|
| D-09 rail icons | Sprint 1 |
| D-01 donor ledger visibility, D-02 delete/erasure SLA, D-03 tenancy model, D-07 a11y colours, D-13 rate limits | Sprint 3 |
| D-14 parallel backend track, D-15 scope and timeline | End of Sprint 1 (each week of delay costs a week of the parallel gain) |
| D-12 STK push | Sprint 8 |
| D-05 hosting and data residency | Before BE-0 deploys anything with real personal data |
| D-04 LLM provider in production | BE-2 (dev and evals use local Claude Code meanwhile) |

## Long-lead external items (start now)
| Item | Lead time | Owner |
|---|---|---|
| CA Kenya sender ID registration | ≥ 6 months | Amoni / business |
| Africa's Talking: enterprise call rate (bring the 02 §8.1 table), per-call recipient limits, USSD channel under `*384*` or a dedicated code | 2–4 months | Business |
| Meta business verification, political-messaging policy check, 10 generic templates, Kenyan pricing | 1–3 months | Business |
| Daraja production paybill onboarding; request C2B external-validation activation; Transaction Status API initiator credentials; confirm current C2B callback MSISDN format | 1–2 months | Business |
| IEBC 2027 boundary + polling station data acquisition and licence check | Unknown, start now | Business + legal |
| DPA legal review (consent wording, casework vs campaign purposes, residency, retention) | 1–2 months | Legal |
