# Sauti — Campaign Operating System for Kenya

Multi-tenant SaaS for Kenyan political campaigns (MCA to Governor): consent-tracked supporter CRM, SMS + WhatsApp broadcasts, USSD/WhatsApp field operations, IEBC geo-intelligence, agents, events, donors with M-Pesa reconciliation, and an off-cycle Constituent CRM.

**Status:** documentation and plan complete; build starts with the frontend (Sprint 1 in the delivery plan).

## Documents

| # | Doc | What it answers |
|---|---|---|
| 01 | [PRD](docs/01-PRD.md) | What we build, for whom, acceptance criteria, product invariants |
| 02 | [System design](docs/02-SYSTEM-DESIGN.md) | Services, contracts, data, tenancy, flows, deployment, security |
| 03 | [Frontend](docs/03-FRONTEND.md) | Stack, design system, shell, data layer, every screen, tests (built first) |
| 04 | [Backend](docs/04-BACKEND.md) | Schemas, API catalogue, messaging/field/geo/payments/llm services, tests |
| 05 | [Delivery plan](docs/05-DELIVERY-PLAN.md) | Frontend-first sprints with exit criteria |
| 06 | [Decisions](docs/06-DECISIONS.md) | Conflicts between PRD v1.0 and design, defaults, open questions |

## Design reference

`design/reference/` holds the high-fidelity HTML prototypes (11 screens + candidate mobile) from the design handoff. To view:

```powershell
cd design\reference; python -m http.server 4321
```

Then open `http://localhost:4321/Sauti%20Dashboard.dc.html`. `design/explorations/` holds the three dashboard directions (B was chosen; C, Election-Day Command, is a Phase 3 input). `design/source-prd/Sauti_PRD_text.txt` is PRD v1.0.

## Planned layout

```
contracts/   versioned boundaries (OpenAPI, events, rbac, ussd menu, geo layers)
packages/    shared deterministic libs (sms-codec, phone-ke, rbac, design-tokens, contracts-ts)
services/    web · api · messaging · field · geo · payments · analytics · llm
design/      prototypes and explorations
docs/        this documentation set
```
