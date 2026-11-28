# Handoff: Sauti — Political Campaign Operating System (Kenya)

## Overview

Sauti is a multi-tenant SaaS **Campaign Operating System for Kenyan political campaigns** — from MCA to Governor. It combines a supporter CRM (with Kenya Data Protection Act consent tracking), bulk SMS/WhatsApp broadcasting, USSD/WhatsApp field-agent operations, an IEBC-based geo-intelligence map, donor management with M-Pesa reconciliation, a rally/event manager, and an off-cycle Constituent CRM for casework between elections.

This handoff contains **11 interconnected screens** forming the complete product, plus a mobile candidate app (2 screens in iOS frames).

**Target implementation: a single React application deployed to Vercel** (e.g. Next.js App Router). The design files are static HTML prototypes with per-page state; the React app should unify them behind real routing, shared components, and a single state/data layer.

## About the Design Files

The `.dc.html` files in this bundle are **design references created in HTML** — high-fidelity interactive prototypes showing intended look and behavior. They are NOT production code to copy directly. The task is to **recreate these designs as a React app** using your chosen stack's established patterns (Next.js + Tailwind or CSS-in-JS, shadcn/ui or similar as a base layer, etc.).

Each file contains an inline template plus a `class Component` script with the page's data and interaction logic — read the JS class in each file for exact sample data, state transitions, and computed values (they are plain-JS analogues of React components and translate almost 1:1).

## Fidelity

**High-fidelity.** Colors, typography, spacing, copy, and interactions are final. Recreate pixel-perfectly. All sample data (names, wards, phone numbers, amounts) is realistic placeholder content for Turkana County and should become API-driven.

## Architecture Notes (read first)

### 1. Multi-tenancy & position scoping
A campaign (tenant) has a `position` that sets its geographic `scope` on the IEBC hierarchy **County → Constituency → Ward → Polling Station**:

| Position | Scope | Geo map levels |
|---|---|---|
| Governor / Senator / Woman Rep | County | County → Constituency → Ward |
| MP | Constituency | Constituency → Ward |
| MCA | Ward | Ward → Polling stations |

Every area picker (Messages audience, Events ward, Agents assignment, CRM ward) lists **only the campaign's units**. Titles/subtitles show the campaign's area. See the Create Campaign wizard in `Sauti Settings.dc.html` and the "Demo as: County/MP/MCA" switcher in `Sauti Geo-Intelligence.dc.html` — the switcher is a design-review affordance; in production, scope comes from the tenant record.

### 2. Role-based access control (defined, not yet enforced in the prototypes)
Roles: **Owner, Manager, Finance, Coordinator, Viewer**. The permission matrix is rendered in Settings → Team & Roles:

| Capability | Owner | Manager | Finance | Viewer |
|---|---|---|---|---|
| Send broadcasts | ✓ | ✓ | — | — |
| Manage supporters | ✓ | ✓ | — | — |
| View donor ledger | ✓ | — | ✓ | — |
| Log donations | ✓ | ✓ | ✓ | — |
| Manage team & roles | ✓ | — | — | — |
| View dashboards | ✓ | ✓ | ✓ | ✓ |

(Coordinator: field ops, agents, events; no messaging spend, no donor amounts.)

Implement three levels of adaptation: **nav gating** (hide unreachable sections), **action gating** (hide/disable write actions like Send, Log Donation, Export), **field redaction** (mask donor amounts/phone numbers for Coordinator).

### 3. DPA consent discipline (non-negotiable product rule)
- Contacts have `consent_status`: `OPTED_IN | PENDING | OPTED_OUT | REVOKED`.
- **Only OPTED_IN contacts are messageable.** Audience builders enforce this automatically and display it.
- Imports set contacts to PENDING and queue a double-opt-in SMS; a DPA attestation checkbox gates the import.
- Every SMS auto-appends "Reply STOP to opt out". STOP → REVOKED → permanently blocked.
- Delete is a **DPA hard-delete** with 24h erasure and a warning modal.
- CRM resolution SMS only sends if the constituent is opted-in (button label changes accordingly).

## Screens / Views

All desktop screens share the same shell: **76px white icon rail** (left, sticky) + **top header** (campaign switcher, contextual actions) + **tab strip**. Content max-width ~1620–1720px on `#FBFAF6` background. Cards: white `#FFFFFF`, border `1px solid #E8E3D6`, radius 12–14px.

### 1. Overview — `Sauti Dashboard.dc.html`
Campaign manager home. Two-column grid (1.55fr / 1fr): dark-green **ward coverage cartogram hero** (8-col grid of squares, colored by coverage), KPI strip (Supporters 12,400 / SMS Delivery 94.1% / Agents 45 / Raised 2.4M), Weakest Wards table; right column: Live Field Feed (USSD pulse), Last Broadcast stats, brick-red Next Rally card.

### 2. Supporters — `Sauti Supporters.dc.html`
CRM master-detail. Stat band (Total/Opted-in/Pending/Revoked), consent filter chips, checkbox multi-select with a dark-green **bulk action bar** (Message / Tag / Export CSV / Delete), sticky detail panel (dark-green header, DPA consent profile card, tags, activity). Modals: **Add/Edit contact** (live +254 E.164 phone validation, ward chips, consent basis with explanatory note), **Import CSV wizard** (5 steps: Upload → Map columns → DPA attestation (gates Continue) → Preview with valid/dupes/invalid counts → Done), **DPA hard-delete confirm**.

### 3. Messages — `Sauti Messages.dc.html`
Broadcast composer. Left: channel segmented control (SMS/WhatsApp/Both), sender ID, textarea with **live GSM-7 character counter** (160 single / 153 per concatenated part; color shifts green→amber→red), merge-tag quick fields (`{first_name}` `{ward}` `{candidate}`), audience builder (ward chips with opted-in counts + tag chips; "OPTED-IN ONLY · DPA enforced" lock badge). Right: sticky dark-green **estimate card** (recipients, parts, segments, KES cost — SMS KES 0.40/part, WA KES 0.60), dispatch now/schedule toggle, phone-style message preview, recent broadcasts.
**Send flow:** Review modal (message preview, summary rows, consent reassurance) → optional Schedule picker (date/time chips) → **Delivery Report** view: animated progress bar, tiles (Recipients / Delivered / Failed / WhatsApp read %), per-recipient status table (Delivered/Sending/Queued/Failed badges, ✓✓ Read receipts for WA), delivery-by-ward bars, billing card. Scheduled sends show a cancellable queued state.

### 4. Field Ops — `Sauti Field Ops.dc.html`
Split view. Left: **channel toggle** between two working simulators — a **USSD feature-phone** (Nokia-style, green LCD, full state machine: dial *384# → PIN → campaign select → log type 1–4 → contacts count → sentiment 1–3 → confirmation) and a **WhatsApp bot** (dark chat UI, quick-reply chips: type → count → sentiment → confirmation with GPS-derived ward). Right: stat band, Incoming Field Logs (clicking an incident opens **Incident Escalation modal**: severity badge, quote, route checkboxes — County Security Desk / Campaign Ops Lead / Legal-IEBC — Escalate gated until a route is picked), Agent Roster (click → **agent drawer**: stats, activity, message CTA), WhatsApp-bot info card (22 via USSD / 23 via WhatsApp).

### 5. Events — `Sauti Events.dc.html`
Rally & Event Manager. Month calendar (July 2026, starts Wednesday; today ring on the 9th; color-coded event pills — Rally `#A23A2E`, Baraza `#0E5A3B`, Door-to-door `#C98A2E`, Fundraiser `#6B4FA0`) + Upcoming list with RSVP progress bars (green ≥60%, amber ≥30%, red below). **Event drawer**: RSVP count/expected + progress, "Send RSVP invite" (→ "✓ Invite sent"), logistics checklist (toggleable, strikethrough when done, owner labels), organiser card. **Plan Event modal**: type chips, name, date/time/expected, ward chips, RSVP-invite note; Create gated on name+date.

### 6. Agents — `Sauti Volunteers.dc.html` (nav label is "Agents")
Roster with role filter chips (Canvasser/Organiser/Coordinator/Driver badges), stat band, **Coverage Gaps** card (wards under-staffed, have/need bars, per-ward Assign button pre-fills the register modal), dark-green **Top Agents leaderboard**. **Agent drawer**: stats trio (logs/reached/events), ward reassignment chips (with SMS-confirmation note), onboarding checklist. **Register Agent modal**: name/phone, role chips, ward chips, USSD-PIN onboarding note; gated on name+phone.

### 7. Geo-Intelligence — `Sauti Geo-Intelligence.dc.html`
The signature screen. Full-height dark-green radial map area + 372px white detail panel. **Hex cartogram** of Turkana (flat-top hexes, 6 constituency columns × 5 wards). **5 data layers** (Coverage / SMS rate / Field ops / Volunteers / Events) recolor the map and change the legend + corner overlay. **Zoom levels scoped by position** (County 1 aggregate tile → 6 constituency hexes → 30 ward hexes; constituency click drills to its wards; breadcrumb navigates back). Ward click → detail panel: status badge, metric quad (contacts/volunteers/SMS/coverage), **polling-station list** (per-station reach), recent field logs, events with attendance badges, "Message this ward" CTA. Export button shows a toast. Colors: strong `#0E5A3B`, mid `#2E7D55`, patchy `#C98A2E`, cold `#A23A2E` (thresholds 70/52/38).

### 8. Donors — `Sauti Donors.dc.html`
Compliance-first ledger. Summary band, contributions timeline, source split, ledger table (donor, amount, source badge, M-Pesa ref in green mono, date) with **live M-Pesa code search** (matching rows highlight amber). **Log Donation modal**: donor/amount/date, source chips (M-Pesa/Cash/EFT/Cheque); M-Pesa source requires **transaction-code verification** (format `^[A-Z]{2}[A-Z0-9]{6,8}$`; save button gated until verified). **Donor drawer**: lifetime/avg gift, compliance note (corporate KYC / anonymous limit / individual threshold), contribution history with Verified/Manual badges. **Reconciliation modal**: unmatched Daraja STK payments → Match donor buttons. Export ledger → toast.

### 9. Constituent CRM — `Sauti Constituent CRM.dc.html`
Off-cycle casework (header shows "OFF-CYCLE · NO ACTIVE CAMPAIGN · IN OFFICE", grey status dot). **Board / List / Analytics** view toggle. Kanban: New → Triaged → In Progress → Resolved, cards with category color left-border (Road `#A23A2E`, Water `#2A6F9E`, School `#C98A2E`, Health `#0E5A3B`, Security `#6B4FA0`, Bursary `#B8742A`, Other `#857C6B`), priority chips, assignee, age. Category filter pills with counts. Analytics: avg-days-to-close horizontal bars per category, status donut (conic-gradient), SLA card (82% within 30 days). **Log Issue modal** (category/summary/constituent/phone/ward/priority). Detail drawer: constituent + consent badge, meta rows, activity timeline, **Resolve & Notify** — modal previews the generated resolution SMS ("Hujambo {first}! Your {category} request in {ward} has been completed. — Senator Ekusi Lore."); if opted-in → green "Send SMS & Resolve", else amber "Resolve without SMS".

### 10. Settings — `Sauti Settings.dc.html`
Sub-nav sections: **Team & Roles** (members table with role badges, invite modal with role radio cards, permission matrix), **Campaigns** (tenant cards with isolation note, "＋ New campaign" → **Create Campaign wizard**: 3 steps — position picker with scope badges → area picker auto-adapted to scope with explanatory notes → name + summary of IEBC units to load), **Messaging & Gateways** (SMS balance card with top-up, sender IDs with CA approval status, gateway cards — Africa's Talking PRIMARY / Twilio STANDBY), **Compliance & Data** (4 DPA toggles, audit-log export, erasure-request queue).

### 11. Candidate Mobile — `Sauti Candidate Mobile.dc.html`
Two iPhone screens (candidate persona, glanceable): **Home** — greeting, dark-green hero (days-to-poll 412 + momentum + supporter-growth sparkline), 2×2 stat tiles, ground-strength ward bars, brick-red next-rally card, live field pulse. **AI Daily Briefing** (dark `#14110D`) — "The one thing today" recommendation card with Assign agents / Ask why actions, momentum trio, weekly wins, war-chest progress (KES 2.4M of 6M, 40%).

## Design Tokens

### Colors
| Token | Hex | Use |
|---|---|---|
| Paper background | `#FBFAF6` | App background |
| Card white | `#FFFFFF` | Cards, panels |
| Cream | `#F4EFE3` / `#F2EBDC` | Input backgrounds, segmented controls, chips |
| Border | `#E8E3D6` | Card borders |
| Border warm | `#E1D7C4` | Input/chip borders |
| Row divider | `#F4EFE3` | Table row borders |
| Ink | `#1C1B18` | Primary text |
| Muted | `#5E5647` | Secondary text |
| Faint | `#857C6B` | Labels, meta |
| Fainter | `#9A8F7D` / `#B5AC99` | Timestamps, placeholders |
| **Primary green** | `#0A3F2A` | Sidebars, hero cards, primary chips |
| **Success green** | `#0E5A3B` | Positive metrics, confirm buttons |
| Mid green | `#2E7D55` | Map mid-strong |
| Light green | `#5BBF8A` | Live dots, progress fills |
| Green tint | `#E7F0EA` (border `#CDE3D5`) | Success badges/notes |
| **Brick red** | `#A23A2E` | Primary CTAs, alerts, cold map, accents |
| Red tint | `#FBEDE9` (border `#F0CFC7`) | Danger badges/notes |
| **Amber** | `#C98A2E` | Warnings, patchy map |
| Amber tint | `#FBF2DD` / `#FCF7EC` (border `#EAD9AE`), text `#9A6A12` | Pending badges/notes |
| Info blue | `#2A6F9E` (tint `#E6EEF5`) | In-progress, WA reads |
| Purple | `#6B4FA0` (tint `#EDE8F3`) | Security cat., Organiser role |
| Dark mode bg | `#17130F` / `#14110D`, cards `#211C16`, borders `#34291E` | Election-day & briefing screens |

### Typography
- **Spectral** (serif) — headings, card titles, display numbers. Weights 600–800. H1 25–33px, card titles 16–17px.
- **Public Sans** — UI text/body. 13–14px UI, 11–12px meta; weights 400–700. Metric numbers 24–28px w700, letter-spacing −0.02em.
- **IBM Plex Mono** — labels/eyebrows (9.5–11px, uppercase, letter-spacing .08–.14em), data values, phone numbers, timestamps, badges.

### Spacing & shape
- Page padding 32px; card padding 16–22px; grid gaps 14–22px.
- Radius: cards 12–14px, modals 18px, buttons 7–11px, chips 6–7px, badges 5–6px.
- Modal overlay: `rgba(20,17,13,.42)` + `backdrop-filter: blur(2px)`; modal shadow `0 24px 60px rgba(0,0,0,.3)`.
- Buttons: primary brick `#A23A2E` white text; confirm green `#0E5A3B`; secondary white w/ `#D8D0BF` border; disabled `#C9C0AE`.
- Status badges: mono 10px w600, tinted bg + matching text (see color table).

### Interaction patterns
- Hover: rows `#FBF8F1`; buttons `brightness(1.06)`; press `translateY(1px)`.
- Gated primary buttons: disabled grey until form valid; label explains what's missing ("Verify M-Pesa first", "Add name & date").
- Drawers slide from right (400–430px, full height, dark-green header); wizards use numbered stepper with ✓ on completed steps.
- Toasts: dark-green pill, bottom-center or top-center, auto-dismiss ~2.6s.
- Selected list rows: `#F4EFE3` bg + `inset 3px 0 0 #A23A2E`.

## State Management (per feature)

- **Campaign context** (global): `{ id, name, position, scope, area, units[] }` — drives labels, pickers, geo levels.
- **Auth/role** (global): current user role → nav/action/field gating per the matrix.
- **Messages**: composer (body, channel, wards{}, tags{}, schedule) → review modal → send status machine `idle → sending(animated delivered count) → done | scheduled`; cost = recipients × parts × rate.
- **Supporters**: filter, multi-select map, add/edit form (validated), import wizard step 1–5 with attestation gate, delete mode (single/bulk).
- **Geo**: layer, zoom, focusConst, selected ward; scope preset gates levels.
- **Donors**: verify query (live highlight), log form with M-Pesa verify state `idle|ok|bad`, matched{} refs.
- **CRM**: view (board/list/analytics), category filter, selectedId, status overrides, resolution timeline entries.
- **Events**: selected event, invited{}, logistics done{}, create form.
- **Agents**: role filter, ward overrides, register form, added[].

## Assets
- Google Fonts: Spectral, Public Sans, IBM Plex Mono (weights above).
- No raster images; all visuals are CSS (cartograms are colored divs / clip-path hexagons; donut is conic-gradient).
- `ios-frame.jsx` — iPhone frame used by the mobile screens (design-review scaffold only; not for production).

## Files
| File | Screen |
|---|---|
| `Sauti Dashboard.dc.html` | Overview home |
| `Sauti Supporters.dc.html` | Supporter CRM + import wizard |
| `Sauti Messages.dc.html` | Composer + send flow + delivery report |
| `Sauti Field Ops.dc.html` | USSD + WhatsApp simulators, escalation |
| `Sauti Events.dc.html` | Calendar + event manager |
| `Sauti Volunteers.dc.html` | Agents roster ("Agents" in nav) |
| `Sauti Geo-Intelligence.dc.html` | Hex map, scope-aware zoom |
| `Sauti Donors.dc.html` | Donor ledger + M-Pesa reconciliation |
| `Sauti Constituent CRM.dc.html` | Off-cycle casework |
| `Sauti Settings.dc.html` | Team/RBAC, tenants, wizard, gateways, compliance |
| `Sauti Candidate Mobile.dc.html` | Candidate mobile app (2 iOS screens) |

Suggested React routes: `/` `/supporters` `/messages` `/field-ops` `/events` `/agents` `/geo` `/donors` `/crm` `/settings` (+ `/m` candidate mobile, responsive).
