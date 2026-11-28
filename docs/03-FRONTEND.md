# Sauti — Frontend Design & Build Document v1.0

> `services/web`. **This is built first.** It is developed against the OpenAPI contract with generated mocks, so every screen is fully interactive before any backend service exists. When the backend lands, the mock layer is switched off per endpoint, not rewritten.
> Inputs: [01-PRD.md](01-PRD.md), [02-SYSTEM-DESIGN.md](02-SYSTEM-DESIGN.md), design handoff in `design/reference/`.
> Status: DRAFT for Amoni's review · 2026-11-28

---

## 1. Scope and reference

### 1.1 What the frontend covers
- The **workspace web app** (11 designed screens + shell), desktop-first at 1280–1720 px, usable down to 768 px.
- The **candidate mobile PWA** at `/m` (F-17).
- **Auth** screens, **public opt-in page** (`/join/:ws`, F-19), and the **design gaps** listed in §10 (designed in-system before build).
- The **platform admin console** (F-20) for Sauti staff, as a separate app `services/admin` (D-19, §9.12).
- Not covered: party command center (F-13, Phase 3).

### 1.2 The reference (CLAUDE.md "Step 0")
This is copy/parity work. **The reference is the real thing: the prototypes in `design/reference/*.dc.html`.** Every designed screen is judged by a blind side-by-side against its prototype rendered in the same canonical state (§12.4). Where this document deliberately deviates from a prototype (bug fix, a11y fix, gap fill), the deviation is listed in that screen's "Prototype deltas" so the critic judges against the corrected target, not the bug.

How to view the reference locally:
```powershell
cd C:\Users\Admin\Desktop\Sauti\design\reference; python -m http.server 4321
```
Then open `http://localhost:4321/Sauti%20Dashboard.dc.html` (the `support.js` runtime renders the template; each file's `class Component` holds the exact data and interaction logic).

---

## 2. Stack

Tech is specified by the PRD/handoff (Next.js, React; hosting on Vercel is the handoff's suggestion and is subject to open decision D-05), so the "vanilla by default" rule does not override it. Choices below are the conventional, well-supported option for each concern. **Sprint FE-0 task:** re-verify each library's latest stable version, release recency and maintenance before pinning exact versions (CLAUDE.md "search before building").

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router), React 19, TypeScript strict** | Handoff target; nested layouts fit the shell; route handlers give us a BFF for httpOnly refresh cookies |
| Styling | **Tailwind CSS v4** with design tokens as CSS variables (`@theme`) | Tokens map 1:1 to the handoff table; no runtime CSS-in-JS cost |
| Primitives | **Radix UI** primitives (Dialog, Popover, Checkbox, Switch, Tabs, DropdownMenu, Tooltip, ScrollArea), wrapped in our own components (shadcn-style, code owned in repo) | Accessible behaviour (focus trap, ARIA, keyboard) without fighting a visual theme |
| Server state | **TanStack Query v5** | Caching, invalidation, optimistic updates, SSE integration |
| API client | **Orval** generating typed fetch client, TanStack Query hooks and zod schemas from `contracts/openapi/sauti-api.v1.yaml` | One source → client and validation cannot drift. Alternative if Orval falls short at FE-0 evaluation: `@hey-api/openapi-ts` |
| Mocking | **MSW v2** (browser + Node), handlers hand-written and typed against the generated types, every response validated by the generated zod schemas in tests (§6.2) | Same handlers in dev, unit tests and Playwright |
| URL state | **nuqs** (typed search params) | Filters, tabs, selection, map layer/zoom are shareable deep links |
| Forms | **React Hook Form + zod** (zod from contracts) | Live validation patterns in the design (phone, M-Pesa, gated buttons) |
| Realtime | Own `useStream()` (~150 lines): `fetch` with bearer header + `ReadableStream` parsed by **`eventsource-parser`**, reconnect with backoff and `Last-Event-ID`, token refresh before reconnect | SSE per 02 §8.3; native `EventSource` cannot send auth headers, and `@microsoft/fetch-event-source` is unmaintained. Verify `eventsource-parser` maintenance at FE-0 |
| Dates | `date-fns` + `@date-fns/tz` (Africa/Nairobi) | Small, tree-shakeable |
| Phones | `packages/phone-ke` (wraps `libphonenumber-js` min metadata) | Shared with backend |
| SMS counting | `packages/sms-codec` | Shared with messaging: estimate == bill (R-5) |
| RBAC | `packages/rbac` reading `contracts/rbac/rbac.v1.json` | Shared with api guards |
| i18n | **next-intl**, `en-KE` at launch, keys ready for `sw-KE` | Retrofitting i18n is expensive; design copy already mixes Swahili |
| Charts | **None.** Bars, donut (`conic-gradient`), sparkline and timeline are small owned components | The design draws all charts with CSS; a chart lib adds ~60–100 KB for no visual gain |
| Map | Owned **SVG hex cartogram** component | Design is a cartogram (02 §9); no map tiles needed in v1 |
| Unit/component tests | **Vitest + Testing Library + MSW** | Fast gate tests |
| E2E, visual, a11y | **Playwright** + `@axe-core/playwright` + `pixelmatch` | Parity harness against prototypes |
| Component catalog | **Storybook** (or Ladle if Storybook build time exceeds budget) | Critic reviews components in isolation; visual states documented |

Rejected: Redux/Zustand (server state is TanStack Query, UI state is local/URL, global state is two small contexts; a store adds indirection without need). Chart.js/Recharts (see above). Mapbox/Leaflet in v1 (cartogram, D-08).

---

## 3. Design system

### 3.1 Tokens
Source of truth: `packages/design-tokens/tokens.json` → generates `tokens.css` (CSS variables) and `tokens.ts`. Values from the handoff, plus the a11y text variants in §3.4.

| Token | Value | Use |
|---|---|---|
| `--paper` | `#FBFAF6` | App background |
| `--card` | `#FFFFFF` | Cards, panels |
| `--cream` | `#F4EFE3` | Inputs, segmented controls, selected rows, stat cells |
| `--cream-2` | `#F2EBDC` | Text/fills on dark green, active layer chip |
| `--input` | `#FCFBF7` | Text input background |
| `--border` | `#E8E3D6` | Card borders |
| `--border-warm` | `#E1D7C4` | Inputs, chips |
| `--border-btn` | `#D8D0BF` | Secondary button border |
| `--divider` | `#F4EFE3` | Table row borders |
| `--divider-head` | `#EEE8DA` | Table header border |
| `--ink` | `#1C1B18` | Primary text |
| `--muted` | `#5E5647` | Secondary text |
| `--faint` | `#746C5D` | **Text** labels/meta (a11y-adjusted, §3.4) |
| `--faint-deco` | `#857C6B` | Non-text: icons, dots, the "Other" category colour |
| `--muted-deco` (handoff "Fainter") | `#9A8F7D` | Non-text only (icons, glyphs); timestamps use `--faint` |
| `--fainter-deco` | `#B5AC99` | Arrows, decorative glyphs, inactive rail dots |
| `--green-900` | `#0A3F2A` | Primary green: hero cards, drawers' header, active chips |
| `--green-700` | `#0E5A3B` | Success, confirm buttons, positive metrics |
| `--green-500` | `#2E7D55` | Map mid-strong |
| `--green-300` | `#5BBF8A` | Live dots, progress fills on dark |
| `--green-tint` / `--green-tint-border` | `#E7F0EA` / `#CDE3D5` | Success badges, notes |
| `--green-wash` | `#F0F6F2` | Selected radio cards, consent profile card |
| `--brick` | `#A23A2E` | Primary CTA, alerts, cold map |
| `--red-tint` / `--red-tint-border` | `#FBEDE9` / `#F0CFC7` | Danger badges, notes |
| `--amber` | `#C98A2E` | **Fills only**: warnings, patchy map, bars |
| `--amber-text` | `#9A6A12` | Amber text on white/paper |
| `--amber-badge-text` | `#946611` | Text on amber tint (a11y-adjusted) |
| `--amber-tint` / `--amber-wash` / `--amber-border` | `#FBF2DD` / `#FCF7EC` / `#EAD9AE` | Pending badges, notes |
| `--blue` / `--blue-tint` | `#2A6F9E` / `#E6EEF5` | In progress, WA reads, Finance role |
| `--purple` / `--purple-tint` | `#6B4FA0` / `#EDE8F3` | Security category, Organiser role, Fundraiser |
| `--bronze` / `--bronze-tint` | `#B8742A` / `#F6EAD9` | Bursary category, Driver role |
| `--disabled` / `--disabled-text` | `#C9C0AE` / `#FBFAF6` | Gated buttons |
| `--hero-eyebrow` / `--hero-muted` | `#80A891` (a11y-adjusted from `#7FA890`) / `#9DB3A4` | Text on green-900 |
| `--dark-bg` / `--dark-bg-2` / `--dark-card` / `--dark-border` | `#17130F` / `#14110D` / `#211C16` / `#34291E` | Briefing, Election Day |
| `--amber-cream` / `--neutral-chip` / `--red-wash` / `--bronze-cream` | `#F6EFD9` / `#F1ECE2` / `#FCF1EE` / `#F6EAD9` | Avatar and badge backgrounds (amber avatars, neutral/Viewer badges, revoked consent card, Driver/Bursary) |
| `--dark-text` / `--dark-muted` / `--dark-meta` / `--dark-alert` | `#F7F2E7` / `#A1937C` / `#8F8370` (a11y-adjusted from `#7E715B`) / `#E0795F` | Briefing screen text levels and "hot wards" figure |
| `--hero-meta` | `#756B5C` | Secondary text in prototype stat cells (verify by the audit; replaced by `--faint` where it fails) |
| `--overlay` | `rgba(20,17,13,.42)` + `backdrop-filter: blur(2px)` | Modal scrim |
| `--shadow-modal` | `0 24px 60px rgba(0,0,0,.3)` | Modals, drawers |
| `--shadow-seg` | `0 1px 2px rgba(0,0,0,.08)` | Active segmented item |

Semantic aliases (`--status-optedin-bg`, `--map-strong`, `--cat-road`, `--role-finance`, ...) are defined on top so components never reference raw palette names.

### 3.2 Typography
| Role | Font | Size / weight | Notes |
|---|---|---|---|
| Display / H1 | Spectral | 25–33 px / 700 | Page titles, drawer names |
| Card title | Spectral | 16–17 px / 600 | |
| Display number | Spectral | 20–54 px / 700–800 | Hero numbers (days to poll, KES raised) |
| Metric number | Public Sans | 24–28 px / 700, `letter-spacing: -0.02em` | KPI tiles |
| UI body | Public Sans | 13–14 px / 400–600 | |
| Meta | Public Sans | 11–12 px | |
| Eyebrow / label | IBM Plex Mono | 9.5–11 px / 500–600, uppercase, `letter-spacing: .08–.14em` | |
| Data | IBM Plex Mono | 10–13 px | Phones, M-Pesa refs, timestamps, badges |

Fonts self-hosted via `next/font/google` (Spectral 400–800, Public Sans 400–800, IBM Plex Mono 400–600), `display: swap`, subset latin + latin-ext (Turkana names use diacritics: *Lokïru*, *Aëmun*).

### 3.3 Shape, spacing, motion
- Page padding 32 px; card padding 16–22 px; grid gaps 14–22 px.
- Radius: cards 12–14, hero 16, modals 18, buttons 7–11, chips 6–7, badges 5–6.
- Hover: rows `#FBF8F1`; buttons `filter: brightness(1.06)`; press `translateY(1px)`; nav `background: var(--cream)`.
- Selected list row: `background: var(--cream); box-shadow: inset 3px 0 0 var(--brick)`.
- Drawers slide from right, 400–430 px, full height, green-900 header, 220 ms ease-out. Toasts: green-900 pill, auto-dismiss 2.6 s. `prefers-reduced-motion` disables slides, pulses and the animated delivery counter (jumps to value).

### 3.4 Accessibility adjustments to the handoff (D-07)
Measured with WCAG 2.x relative luminance (script in the FE-0 tests; numbers reproducible):

| Pair | Handoff ratio | Verdict | Fix |
|---|---|---|---|
| Faint `#857C6B` on paper / card | 3.95 / 4.12 | Fails AA < 18 px (used at 9.5–11 px everywhere) | Text uses `#746C5D` (4.97 / 5.19, 4.52 on cream). Visual delta is small; icons keep `#857C6B` |
| Amber `#C98A2E` text on white (e.g. "960" pending stat) | 2.93 | Fails even large text | Amber text uses existing `#9A6A12` (4.73) |
| Pending badge `#9A6A12` on `#FBF2DD` (10 px) | 4.24 | Fails AA | `#946611` (4.52) |
| Placeholder `#9A8F7D` on cream search field | 2.77 | Placeholders are not required content, but the header search uses it as the only label | Add `aria-label`; placeholder `#746B5E` (4.57) |
| `#B5AC99` on white | 2.25 | Decorative only | Never used for text |
| Disabled gated button text | 1.73 | Disabled controls are exempt, but the label carries the instruction ("Verify M-Pesa first") | Keep visual; also expose the instruction via `aria-describedby` helper text |
| `--fainter` `#9A8F7D` timestamps on white / paper | 3.18 / 3.05 | Fails (12 px is not large text) | Timestamps use `--faint` `#746C5D`; `#9A8F7D` retired for text |
| White on amber `#C98A2E` (CRM School pill, selected) | 2.93 | Fails | Ink `#1C1B18` text on amber pills (5.87) |
| `#F7EFE3` on amber (Door-to-door calendar pill) | 2.57 | Fails | Ink text on amber pills (5.87) |
| White on bronze `#B8742A` (Bursary pill) | 3.77 | Fails | Ink text on bronze (4.57) |
| White on `#857C6B` (Other category pill) | 4.12 | Fails | Fill `#746C5D` (5.19) |
| `#9A6A12` on amber wash `#FCF7EC` (pending consent notes) | 4.42 | Fails | `#946611` (4.72) |
| `#E8B9B0` on brick (Next Rally eyebrow) | 3.77 | Fails | `#F2D3CC` (4.70) |
| `#7E715B` on `#211C16` (briefing meta) | 3.54 | Fails | `#8F8370` (4.55) |
| Cream `#F2EBDC` labels on patchy hex `#C98A2E` / mid hex `#2E7D55` | 2.47 / 4.23 | Fails (labels ~12–14 px bold) | Hex label colour per band: ink on patchy, white on strong/mid/cold |
| `#5E7A68` on `#E7F0EA` (header "SMS UNITS" label) | 4.05 | Fails | `#587261` (4.52) |
| `--hero-eyebrow` `#7FA890` on `#0A3F2A` | 4.499 | Fails (rounds to 4.50 but is below) | `#80A891` (4.51) |
| `#EBC9C2` on brick (Next Rally subtitle) | 4.30 | Fails | `#F2D3CC` (4.70) |
| Coordinator role badge `#C98A2E` on `#F6EFD9` | 2.55 | Fails | Text `#916321` (4.55) |
| Viewer role badge / Other chips `#857C6B` on `#F1ECE2` | 3.50 | Fails | Text `#726A5B` (4.54) |
| Driver role / Bursary badge `#B8742A` on `#F6EAD9` | 3.18 | Fails | Text `#955E22` (4.53) |
| Organiser `#6B4FA0` on `#EDE8F3`, Finance/info `#2A6F9E` on `#E6EEF5`, revoked `#A23A2E` on `#FBEDE9`, opted-in `#0E5A3B` on `#E7F0EA` | 5.36 / 4.63 / 5.78 / 7.09 | Pass | none |

This table is not trusted to be complete by eye. Sprint 1 adds `scripts/contrast-audit` (it also lists every colour used in the prototypes that has no token, so §3.1 stays complete): it renders every Storybook story (and, in report-only mode, every prototype), walks each text node's computed foreground and effective background, and computes the ratio at full precision (no rounding before comparing). **Blocking** in CI for app stories: any pair below 4.5:1 (3:1 for ≥ 24 px or ≥ 18.66 px bold) fails. **Report-only** for prototypes, whose known failures are this table; a prototype pair missing from the table is printed so it can be added.

Other a11y requirements: every icon-only control has an accessible name (the rail's dot "icons" get labels + tooltips); colour is never the only signal (consent and status badges include text; map hexes include values and a table alternative, §9.7); modals trap focus and restore it; drawers are dialogs; full keyboard support for kanban (move card with keyboard menu, not drag-only); live regions announce delivery progress milestones and new incidents (polite) without spamming every log.

### 3.5 Component inventory (`src/ui/`)
Built in FE-0/FE-1, each with Storybook stories for every state and a parity snapshot against the prototype element it comes from.

| Component | Variants / states | First seen in |
|---|---|---|
| `IconRail`, `RailItem` | active (green-900 bg + brick dot), idle, gated-hidden | all |
| `AppHeader` | campaign switcher, search, SMS units pill, contextual actions, status dot (live/off-cycle grey) | all |
| `TabStrip` | active underline green-900 | all |
| `Button` | primary (brick), confirm (green-700), secondary (white + border), ghost-on-dark, danger, gated (disabled + reason) | all |
| `Chip` / `ChipGroup` | single, multi, with count, category-coloured pill (CRM) | Messages, Supporters, CRM |
| `Badge` | consent ×4, delivery ×4, role ×5, priority ×3, CRM status ×4, source ×4, scope ×3, gateway | many |
| `Segmented` | light, dark (on green) | Messages, Field Ops, CRM |
| `StatTile`, `StatBand` | value colour, delta colour, sub | all |
| `Card`, `CardHeader` | default, hero-green, brick, dark | all |
| `DataRow` table (grid-based) | header, hover, selected (inset bar), checkbox column | Supporters, Donors, Agents |
| `Checkbox` | 17 px design box, indeterminate for select-all | Supporters |
| `Modal` | sizes sm/md/lg, eyebrow + title, footer with gated primary | all |
| `Drawer` | green-900 header, close, scroll body | Events, Agents, Donors, CRM |
| `Stepper` | numbered, ✓ on done, connector bars | Import, Create Campaign |
| `Toast` | green pill, top/bottom center | Geo, Donors |
| `Toggle` | 42×24 switch, locked state (legal) | Settings |
| `Avatar` | initials, palette by semantic (consent colour for contacts, role colour for members) | many |
| `ProgressBar` | thresholds (RSVP 60/30, delivery), gradient fill | Events, Messages |
| `Timeline` | dot colour + text + when | Supporters, CRM, Donors |
| `ConsentNote` | opted-in, pending, revoked, info | Supporters, CRM, Messages |
| `PhoneInput` | live validation hint (empty/valid/invalid) | Supporters, Agents, CRM |
| `MoneyInput` | KES, digits only | Donors |
| `HexMap` | levels, layers, selection ring, legend, overlay, breadcrumb | Geo, Overview |
| `MiniBars`, `Donut`, `Sparkline`, `HBar` | | Donors, CRM, Mobile |
| `EmptyState`, `Skeleton`, `ErrorState`, `StaleBadge` | | all (designed in §10) |
| `PhoneMockUSSD`, `PhoneMockWhatsApp` | | Field Ops |
| `IOS`-free mobile shell | safe areas, bottom nav | `/m` |

---

## 4. App shell and layout

```
┌──────┬───────────────────────────────────────────────────────────────┐
│ RAIL │ HEADER  ● Ekusi Lore — Senate 2027 ⌄   [⌕ Search…] [48,210 SMS] [＋ Compose]│
│ 76px │       TURKANA COUNTY · ACTIVE · 412 DAYS TO POLL                         │
│  S   ├───────────────────────────────────────────────────────────────┤
│  ▣   │ TABS  Overview  Supporters  Messages  Field Ops  Events  Agents  Geo  Donors│
│  ●   ├───────────────────────────────────────────────────────────────┤
│  ▣   │ CONTENT  padding 24/32, max-width 1680 (CRM 1720)                │
│  …   │                                                               │
│  ◯ ⚙ │                                                               │
│  AL  │                                                               │
└──────┴───────────────────────────────────────────────────────────────┘
```

- `app/(app)/w/[ws]/layout.tsx` renders rail + header + (optional) tabs once; pages render content only. The rail, tabs and header contents come from one typed `routeConfig` filtered by `can(role, cap)` and by workspace kind (`CAMPAIGN` / `OFFICE`) and status (`ACTIVE` / `ARCHIVED`).

**Header per route** (the prototypes vary the header by screen; this table is the spec):

| Route | Title / subtitle | Search (scope · placeholder) | Right-side items | Tab strip |
|---|---|---|---|---|
| Overview | Workspace switcher · `{AREA} · ACTIVE · {N} DAYS TO POLL` | Global · "Search supporters, wards, agents…" | SMS units pill, *＋ Compose* | yes |
| Supporters | same | Supporters · "Search supporters by name or phone…" | *↑ Import CSV*, *＋ Add Contact* | yes |
| Messages | same | none | SMS units pill, avatar | yes |
| Field Ops | same | none | "USSD {code} LIVE" status pill (red "USSD DOWN" when AT unhealthy), avatar | yes |
| Events | same | none | *＋ Plan Event* | yes |
| Agents | same | Agents · "Search agents…" | *＋ Register Agent* | yes |
| Geo | same (the prototype's "COUNTY-WIDE" status word becomes the computed status, listed text delta) | none | zoom tabs (levels allowed by scope), *↓ Export* | yes |
| Donors | same | none | access badge generated from the matrix (e.g. "🔒 OWNER & FINANCE ONLY"), *＋ Log Donation* (Reconcile and Export stay in the page cards, as designed) | yes |
| Constituent CRM | `{office title} {name} — {county}` · `OFF-CYCLE · NO ACTIVE CAMPAIGN · IN OFFICE` (grey dot), or `IN OFFICE · CAMPAIGN ACTIVE` (green dot) when the account has an active campaign workspace | CRM · "Search issues or constituents…" | *＋ Log Issue* | **no** (view toggle instead) |
| Settings | "Settings" (Spectral) + `{workspace name} · WORKSPACE`, badge "🔒 OWNER ACCESS" for owners | none | none | **no** |
| Office: Constituents | `{office title} {name} — {county}` + office status subtitle (as CRM) | Constituents · "Search constituents by name or phone…" | *＋ Add Constituent* (`supporters.write`) | **no** |
| Office: Geo-Intelligence | same as Constituents | none | zoom tabs, *↓ Export* | **no** |

The subtitle is computed: `{AREA} · {STATUS} · {N} DAYS TO POLL` (days from the workspace election date, EAT). Archived: `{AREA} · ARCHIVED · READ-ONLY`. Scoped search fields filter the page's list (URL `q`); the Overview field is the global search popover (`/search?q=`, `Ctrl K`), whose result groups depend on role: Supporters (masked lookup shape) only with `contacts.lookup`, Agents with `fieldops.read`, Wards with `geo.read`; the placeholder lists only the groups the role gets.

**Rail (canonical, every page):**
- `CAMPAIGN` workspace: S mark · Overview · Supporters · Messages · Field Ops · Events · Agents · Geo-Intelligence · Donors · [*Constituent CRM*, only if `/v1/me` shows the user is a member of this account's `OFFICE` workspace; it navigates to `/w/{officeSlug}/crm`, which refreshes into that workspace] · *(spacer)* · Settings · account avatar. This matches the prototypes that show CRM in the rail (CRM, Donors) and is a listed changed region for parity.
- `OFFICE` workspace: S mark · Constituent CRM · Constituents (the Supporters screen in office mode: casework consent copy, no bulk Message) · Geo-Intelligence (issues by ward layer) · *(spacer)* · Settings · avatar. Tabs hidden.
- Items failing `can()` are hidden. Icons per D-09; the brick dot stays as the active marker.

**Workspace switcher** (⌄ on the title): popover listing every membership grouped by account, each with kind (Campaign/Office), role badge and status (CURRENT / ACTIVE / ARCHIVED), plus *＋ New campaign* for users whose `/v1/me` `accountRole` is ACCOUNT_OWNER or ACCOUNT_ADMIN. Selecting one navigates to `/w/{slug}/…`; the next API call mints a token for that workspace (02 §7).

**Account menu** (avatar, bottom of rail): name + email, *Profile* (name, phone), *Security* (change password, 2FA enrolment/reset with recovery codes, active sessions with *Sign out* per device), language (English; Kiswahili when available), *Sign out*. Designed in §10.

**SMS units pill**: live balance; amber below 10% of the last 30 days' usage, red at zero.
- **Responsive**: ≥ 1280 design layout. 1024–1279: two-column grids collapse to 1 + sticky side panel becomes a drawer. 768–1023: rail stays, tabs scroll horizontally, detail panels open as drawers. < 768: workspace app shows a bottom nav (Overview, Supporters, Field Ops, Messages, More) and single-column cards; the candidate gets redirected to `/m` after login if their role is OWNER and the viewport is narrow (preference remembered).

---

## 5. Routing

| Route | Screen | Capability | Notes |
|---|---|---|---|
| `/login`, `/login/2fa`, `/forgot`, `/reset/[token]` | Auth | public | Designed in §10 |
| `/invite/[token]` | Accept invite, set password | public | |
| `/join/[ws]` | Public opt-in form (F-19) | public | Honeypot + SMS confirmation; Cloudflare Turnstile switches on automatically above 50% of the workspace's hourly opt-in cap (01 F-19) |
| `/w/[ws]` | → redirect to `overview` (or `crm` off-cycle) | member | |
| `/w/[ws]/overview` | Overview | `dashboard.view` | |
| `/w/[ws]/supporters` | Supporters | `supporters.read` | `?consent=&q=&tag=&ward=&selected=` |
| `/w/[ws]/messages` | Composer | `messages.send` (compose) / `messages.read` (history) | `?audience=selection:<token>` deep link from bulk action, `?ward=` from Geo |
| `/w/[ws]/messages/[broadcastId]` | Delivery report | `messages.read` | Live while sending |
| `/w/[ws]/messages/templates` | WhatsApp templates (gap; the single home for WhatsApp templates, Settings links here) | `messages.read` (list), `messages.send` (submit) | |
| `/w/[ws]/constituents` | Office workspaces: the Supporters screen in casework mode (no bulk Message, no import double-opt-in, casework consent copy) | `supporters.read` (VIEWER, lacking it, does not see the rail item) | `OFFICE` only. COORDINATOR creates constituents only through *Log Issue* (`POST /issues` creates the contact) |
| `/w/[ws]/field-ops` | Field Ops | `fieldops.read` | `?sim=ussd|wa&incident=` |
| `/w/[ws]/events` | Events | `events.read`; writes need `events.write` | `?month=2026-07&event=` |
| `/w/[ws]/agents` | Agents | `fieldops.read` | `?role=&agent=` |
| `/w/[ws]/geo` | Geo-Intelligence | `geo.read` | `?layer=&level=&parent=&unit=&from=&to=` |
| `/w/[ws]/donors` | Donors | `donors.ledger.read` or `donors.log` | Log-only view for MANAGER if D-01 stays as designed |
| `/w/[ws]/crm` | Constituent CRM | `crm.read` | `?view=board|list|analytics&cat=&issue=` |
| (archived workspaces) | Same routes, read-only | as normal | An archived workspace is opened from the switcher or Settings → Campaigns; WorkspaceContext `readOnly` hides writes and shows the banner (F-10) |
| `/w/[ws]/settings/{team,campaigns,messaging,compliance,field,escalation,templates}` | Settings | per section | `field` = coverage targets, fundraising goal, election date, office title; `templates` = CRM resolution SMS |
| `/account/{profile,security}` | Account menu pages (top level, not under a workspace) | session (user token) | Password, 2FA, sessions |
| `/onboarding/2fa` | Forced TOTP enrolment for any role in the 2FA list (02 §7.3) | enrolment token | Before any workspace page |
| `/start` | No workspaces yet: "Set up your first campaign" → wizard, plus *Set up an office workspace* (for sitting officials: office title, area picker for the seat they hold, name) | session | Office creation is also in Settings → Campaigns, so an official campaigning for re-election can have both |
| `/w/[ws]/command` | Election Day (Phase 3) | `fieldops.read` | |
| `/m` → `/m/[ws]`, `/m/[ws]/briefing` | Candidate mobile | `dashboard.view` | `/m` redirects to the last-used workspace (localStorage) or a picker; PWA scope `/m` |
| `/api/auth/*` | BFF route handlers | — | `login`, `2fa`, `2fa/enrol`, `2fa/enrol-confirm`, `invite-accept`, `password-reset`, `refresh` (`{ws?}`), `logout`: every route that issues tokens (02 §7.3). There is no switch route: switching workspace is navigation plus a refresh with the new `ws` (02 §7.3) |

Route protection: the refresh cookie is scoped to `Path=/api/auth`, so it never reaches page requests. Login also sets a non-sensitive `sauti_session=1` hint cookie (`Path=/`, no token inside); the Next.js request interceptor (`middleware.ts`, renamed `proxy.ts` in newer Next.js majors; confirm at FE-0) checks only that hint and redirects to `/login` when absent. Workspace pages are therefore client-rendered after the tab obtains an access token (02 §7); only the shell, auth and public pages render on the server; the layout fetches `/v1/me` and renders 403 (designed state) if the role lacks the page capability. Never render a page skeleton for a page the user cannot access.

---

## 6. Data layer

### 6.1 Contract → code
```
contracts/openapi/sauti-api.v1.yaml
        │  pnpm codegen (orval)
        ▼
services/web/src/api/generated/
   ├── client.ts        typed fetchers (baseURL, auth header injection)
   ├── hooks/*.ts       useListContacts, useCreateBroadcast, ...
   └── schemas/*.ts     zod
```
MSW handlers are **hand-written** (`src/mocks/handlers/<feature>.ts`), because the useful ones are stateful (create → appears in list) and return curated fixtures, which no generator produces. They are typed against the generated request/response types, and `mocks.contract.test.ts` calls every handler under every scenario and parses each response with the generated zod schema, so a mock can never return a shape the contract forbids.
- `pnpm codegen` runs in CI; a diff in generated files fails the build (contract and code cannot drift).
- Generated code is never edited. Customisation lives in `src/api/client-config.ts` (auth, error mapping, retries).

### 6.2 Mock-first development
- `src/mocks/fixtures/turkana/` holds one coherent dataset derived from the prototypes: the 30-ward Geo dataset is canonical (6 constituencies × 5 wards), the 8 contacts / 8 agents / 9 issues / 7 events / 7 ledger rows / 3 unmatched payments are copied, then expanded deterministically (seeded PRNG) to realistic volumes (12,400 contacts) for paging and performance tests.
- **Frozen clock.** All mocks, unit tests and Playwright runs use `MOCK_NOW = 2026-06-28T09:30:00+03:00`. Reason: the prototypes' data is dated around 28 June (consent dates up to Jun 25, ledger Jun 24–27, "added Jun 28", mobile "28 June"), so this date keeps the most prototype text true. Fixture timestamps are stored as offsets from `MOCK_NOW` (`-2m`, `-23m`, `-2d`), so relative labels ("2m", "23m", "2 days ago") match exactly, and absolute dates are stored as the prototype's literal dates. Playwright sets the browser clock with `page.clock.setFixedTime`. One consequence: days to poll computes to **408** (election Tue 10 Aug 2027), not the prototypes' "412" (which implies 24 June). The number is computed, never faked; "412" is a listed text delta.
- **Reconciliation table.** The prototypes disagree with each other and with the calendar in places. The fixture holds one canonical value; the parity harness masks the listed text (§12.4):

| Conflict | Prototype values | Canonical fixture value | Accepted text delta on |
|---|---|---|---|
| Days to poll | "412" on every header and `/m` | 408 (computed at `MOCK_NOW`) | Header subtitle, `/m` hero |
| Weekday of 28 June | `/m` "Saturday · 28 June" (it is a **Sunday**) | "Sunday · 28 June" | `/m` greeting eyebrow |
| 2 July weekday | `/m` "Wed Jul 02" (it is a **Thursday**); Overview "Next Rally · Jul 02" | "Thu Jul 02" | `/m` next-event card |
| Schedule chips | "Today, Tomorrow, Wed Jul 02, Sat Jul 05" | Computed: Today, Tomorrow, then the dates of the next two upcoming events (fixture: Thu Jul 02, Mon Jul 06) | Messages schedule picker (weekday text) |
| CRM "logged" dates | CRM new issue logged 2026-06-29 | Logged at `MOCK_NOW` | CRM drawer for a newly logged issue |
| Events month / today | Calendar shows July 2026 with today ring on the 9th | Captured at `?month=2026-07`; no today ring (today is in June) | Events today ring |
| Kalokol naming | "Kalokol" (Geo, Agents, Events, `/m`), "Kalokol Central" (Supporters, Messages, Field Ops, Overview feed), "Kalokol Ward" (CRM) | IEBC ward name **Kalokol** | Every "Kalokol Central" / "Kalokol Ward" label |
| Rally location | Events and Overview put the constituency "Turkana Central" in the ward slot | Ward **Lodwar Township** | Events detail/list, Overview next-rally subtitle |
| Mary Ekomwa | REVOKED (Supporters, campaign) vs OPTED_IN reporter (CRM #1015) | REVOKED in the campaign workspace; separate OPTED_IN constituent in the `office` fixture (casework consent is a separate purpose and not suppressed by a campaign STOP, 02 §6.4) | none |
| Mary Ekomwa as Driver agent | Agents lists her as an active Driver | Kept: agent notices are an R-1 exception (01 §5) | none |
| Default broadcast audience | Composer computes 551 (3 wards × activist) | 551 | none |
| Last broadcast (Overview, Messages recent) | 847 sent, 99.3%, "338" KES | 847 sent, 99.3%, **KES 339** (ceil, 01 F-04 AC-5) | Overview Last Broadcast KES tile |
| Draft cost | 551 × 0.40 = 220.40, prototype rounds to 220 | KES 221 (ceil). The fixture keeps the 551-recipient default audience GSM-7 only (no ï/ë names in those three wards × activist) so the UCS-2 rule does not change this figure; a separate `ucs2-names` scenario exercises it | Messages estimate + report cost |
| Unmatched M-Pesa | "Review 6 unmatched" header vs 3 rows listed | 3 unmatched; card reads "Review 3 unmatched" | Donors reconciliation card and Daraja label |
| Agent role label | "Coordinator" | "Field coordinator" (01 F-06) | Agents chips/badges |
- `src/mocks/scenarios/`: `default` (design state), `empty` (account with no workspaces → `/start`), `mca` / `mp` / `county` (scope presets replacing the prototype's "Demo as" switcher), `office` (account with an archived campaign and no active one, so the CRM header shows the prototype's off-cycle text; `office-during-campaign` covers the other header), `archived`, `role-coordinator`, `role-viewer`, `role-finance`, `errors` (5xx, 409, 422 problem+json), `slow` (latency injection), `revoked-heavy`, `insufficient-balance`, `gateway-failover`.
- Scenario chosen by `NEXT_PUBLIC_MOCK_SCENARIO` or `?__scenario=` in dev only. Stateful handlers keep an in-memory store so create/edit/delete flows work end to end in the browser.
- **Mock layers.** Browser → api calls are mocked by MSW in the browser (service worker), including the SSE endpoint as an MSW streaming `ReadableStream` response that replays scripted events (field logs every 8 s, delivery progress curve, import progress) through the real fetch-based `useStream()` client. Browser → BFF auth routes are real Next.js route handlers; their BFF → api calls are mocked with **`msw/node` inside the Next.js server**, where the auth mock enforces refresh rotation, reuse detection and the 30 s grace. (A browser service worker cannot set httpOnly cookies, so auth cannot be mocked at the browser layer.)
- Switch-off: `src/mocks/enabled.ts` lists mocked operation IDs; as each backend endpoint ships, it is removed from the list. Staging runs with an empty list.

### 6.3 Server state conventions
- Query keys: `['ws', ws, resource, params]`. Switching workspace clears the cache (`queryClient.clear()`); no tenant data survives a switch.
- **Request budget** (rate limits, 01 §9.4): no request per keystroke. Segment counting runs client-side with `sms-codec`; the server estimate is called only when audience, channel or sender changes (and once on opening Review). Lists page at 50 rows; polling fallback is 15 s and only while SSE is down.
- Mutations: optimistic for low-risk toggles (logistics checkbox, kanban move, tag add) with rollback on error; **never optimistic** for consent changes, sends, donations, deletions, escalations.
- SSE events update caches with `setQueryData` (append field log, increment counters) and invalidate aggregates (`overview`, `stats`).
- Errors: `problem+json` `type` → i18n message map. `consent-required`, `scope-violation`, `insufficient-balance`, `stale-version` (409, offer reload with diff), `rate-limited` each have dedicated copy.
- Idempotency: mutations that cost money or send messages attach an `Idempotency-Key` generated when the review modal opens.

### 6.4 Client state conventions
- **URL** (nuqs): anything a user might share or come back to (filters, tabs, selected entity, map layer/zoom/unit, calendar month).
- **Component state**: modal open/close, form drafts, wizard step.
- **Context** (two only): `SessionContext` (user, memberships, role, capabilities) and `WorkspaceContext` (workspace, kind, status, readOnly, position, scope, scope units, election date, mode). Every area picker reads scope units from `WorkspaceContext` (R-8).
- **Drafts**: composer body/audience persisted to `sessionStorage` per workspace (wrapped in try/catch) so a refresh does not lose a message.

### 6.5 RBAC in the UI
```ts
const { can, redact } = useCapabilities();          // from packages/rbac + SessionContext
<Gate cap="messages.send"><Button>＋ Compose</Button></Gate>   // renders nothing if denied
{redact('contact.phone', c.phone)}                   // "+254 7•• ••• 118" for COORDINATOR
```
- Nav gating from `navConfig[].cap`. Action gating via `<Gate>`. Field redaction is done by the **API** (response already masked); the UI `redact` exists only for client-generated displays (e.g. previews) and as a test oracle.
- A test renders every route under every role scenario and snapshots which controls are present (§12.2).

---

## 7. Formatting and copy rules (deterministic helpers in `src/lib/format.ts`)
- Numbers `en-KE` (`12,400`); compact for tiles (`2.4M`, `1.2k`); KES as `KES 1,880`; percentages one decimal only where the design shows it (`94.1%`, `99.3%`).
- Dates: relative for ≤ 7 days (`2m`, `23m`, `2 days ago`), else `Jun 26`; mono timestamps in EAT; schedule picker shows `EAT (GMT+3)`.
- Phones displayed `+254 712 004 118` (mono), stored E.164.
- Days to poll: `ceil((electionDate - todayEAT) / 1 day)`.
- Copy keeps the design's bilingual voice (*Hujambo*, *Habari*, *Asante*, *Pamoja tunaweza*) through i18n keys.

---

## 8. Shared feature patterns
- **Gated primary buttons**: disabled until valid; label states what is missing (*Add name & date*, *Verify M-Pesa first*, *Select a route*, *Enter an email*). Implemented once in `Button gatedReason`.
- **Master-detail**: list left, sticky detail right (Supporters); or list + right drawer (Events, Agents, Donors, CRM).
- **Wizards**: `Stepper` + per-step validation + Back/Cancel; state in component, reset on close.
- **Toasts** for completed background actions (export ready with download link, invite sent).
- **Empty / loading / error** states for every list and card (§10).

---

## 9. Screen specifications

Each screen: route · data · layout · interactions · gating · edge cases · prototype deltas · acceptance tests. Endpoint paths are relative to `/v1/workspaces/{ws}` and defined in 04 §5.

### 9.1 Overview (`Sauti Dashboard.dc.html`)
**Data:** `GET /overview?layer=coverage|sms|volunteers` → `{ kpis, grid: {layer, units[]}, weakestWards[4], feed[4]?, lastBroadcast?, nextEvent? }`. Self-contained under `dashboard.view`: the server omits `feed` without `fieldops.read`, `lastBroadcast` without `messages.read`, the Raised KPI without `donors.ledger.read`, and the UI renders only what is present (FINANCE sees KPIs, grid, weakest wards, next event). SSE `field-logs` prepends to the feed when present.
**Layout:** grid `1.55fr 1fr`, gap 22. Left: green-900 coverage hero (eyebrow *Geo-Intelligence*, title *{County} Coverage Map*, layer chips Coverage / SMS rate / Density, 8-column cartogram of wards, legend with the layer's 4 bands (prototype shows 3 swatches for 4 colours; same delta as 9.7), `30 wards · 47% strong`), KPI strip ×4 (Supporters 12,400 ▲318/wk; SMS Delivery 94.1% ▲1.2 pts; Agents 45 · 22 wards; Raised 2.4M KES · M-Pesa), Weakest Wards table (Ward, Reach coloured, Agents, SMS, →). Right: Live Field Feed (pulse dot *USSD*, 4 rows, *View all 3,200 logs →*), Last Broadcast (Sent / Delivered / KES), brick Next Rally card (*Brief field agents →*).
**Interactions:** layer chips recolour the grid via `?layer=` (prototype chips were inert; Density = the Volunteers layer); grid cell click → `/geo?unit=`; weakest ward row → `/geo?unit=`; *View all logs* → `/field-ops`; Last Broadcast → its report; *Brief field agents* (shown only with `events.write`) → confirm modal ("Send the event brief to N assigned agents?", designed in §10) → `POST /events/{id}/brief`; *＋ Compose* → `/messages`.
**Gating:** each KPI tile needs its own read capability: Supporters needs `supporters.read`, SMS Delivery `messages.read`, Agents `fieldops.read`, Raised `donors.ledger.read`; missing tiles are replaced from a fallback list (Events · 30d via `events.read`, Wards covered via `geo.read`) so the strip keeps 4 tiles. Fallback list in order: Events · 30d (`events.read`), Wards covered (`geo.read`), Days to poll (always). FINANCE therefore sees Raised, Events · 30d, Wards covered and Days to poll. Compose hidden without `messages.send`; *Brief field agents* hidden without `events.write`.
**Edge cases:** new campaign workspace (onboarding checklist replaces the hero: import supporters, invite team, register agents, first broadcast); office workspaces have no Overview (rail starts at CRM); archived workspace (banner, Compose hidden); MCA scope (grid of polling stations, label *{Ward} Coverage*); KPI unavailable → `—` with stale badge.
**Prototype deltas:** working layer chips; grid driven by real units (prototype painted 48 cells with a fixed seed, title said 30 wards); Raised gated.
**Acceptance:** parity snapshot (default scenario) ≤ threshold; layer switch changes ≥ 1 cell colour per fixture; feed prepends an SSE log within 1 s of the mock event; coordinator scenario shows no Raised tile and no Compose.

### 9.2 Supporters (`Sauti Supporters.dc.html`)
**Data:** `GET /contacts/stats`; `GET /contacts?consent=&q=&tag=&ward=&removed=&cursor=`; `GET /contacts/{id}` + `/activity`; `POST /contacts`, `PATCH /contacts/{id}`, `DELETE /contacts/{id}` (remove), `POST /contacts/{id}/restore`, `POST /contacts/selection`, `POST /contacts/bulk` (`tag | untag | remove | restore`), `POST /contacts/{id}/erase`, `POST /contacts/erase` (bulk, selection + typed count), `POST /contacts/export`, `GET /tags`, `GET/POST /segments`; import endpoints (§9.2.2).
**Layout:** header actions *↑ Import CSV* (secondary) and *＋ Add Contact* (brick); stat band ×4; grid `list 1.7fr / detail 1fr`. List card: consent filter chips with counts, a *Tag* and *Ward* filter dropdown (gap fill for `?tag=`/`?ward=`), a *Recently removed* filter (restore within 30 days), "N shown", header row (☐, Contact, Phone, Ward, Consent), rows (`40px 2fr 1.4fr 1.2fr 1fr`), virtualised beyond 100 rows, infinite scroll. Bulk bar (green-900) replaces the filter row when ≥ 1 selected: `N selected` · Message · Tag · Export CSV · Delete · Clear. Detail (sticky): green-900 header (avatar, name, phone · ward, *✉ Message*, *Edit*), DPA consent profile card (a "Blocked at network" note when a telco block is active, 02 §8.5; status + icon, channel, date, source), tags, activity timeline, *Remove* / *Erase (DPA)* in an overflow menu.
**Interactions:**
- Row click selects (URL `selected`); checkbox toggles bulk selection without changing detail; select-all applies to the *visible filtered set* and offers "Select all 11,210 matching" (server-side selection token).
- Bulk **Message** → `/messages?audience=selection:<token>`; composer shows "N selected · M opted-in will receive · K skipped (pending/revoked)".
- Bulk **Tag** → popover with existing tags + create; free-text, lowercase snake_case; preset list never includes sensitive categories.
- Bulk **Export** → async job → toast with download; audit-logged.
- **Delete** splits into *Remove* (soft, undo toast 10 s calling restore, recoverable 30 days) and *Erase (DPA request)* (modal with warning, typed confirmation of the count for bulk, ≤ 24 h SLA statement) (D-02).
- Detail header *✉ Message* opens the composer with this one contact as the audience (`?audience=contact:<id>`); disabled with a reason if the contact is not opted in.
**9.2.1 Add/Edit modal:** first, last, phone (`PhoneInput`: empty hint *E.164 format, e.g. +254712004118*, valid *✓ Valid Kenyan number* green, invalid *⚠ Doesn't look like a valid +254 number* amber), ward chips from scope units (searchable combobox when > 12 units), consent basis chips *Opted-in (in person)* / *Send opt-in SMS* with the matching note; *Opted-in (in person)* requires an evidence note ("signed form at Kalokol baraza, 12 Mar") because DPA requires demonstrable consent. Editing cannot move a contact out of `REVOKED` (option hidden; explanation: only the person can re-opt-in via the public form or SMS keyword). Allowed staff transitions follow 04 §3.2. Duplicate phone → inline 409 linking to the existing contact; if that contact was removed, the modal offers *Restore contact* instead.
**9.2.2 Import wizard** (Upload → Map → Consent → Preview → Done):
1. Upload: drop zone; client parses the first 50 rows (Papa Parse in a Web Worker) to detect delimiter/encoding and columns; `POST /imports/upload-url` → PUT file to GCS.
2. Map: detected columns → fields (`Full Name → first_name + last_name`, `Mobile → phone`, `Location → ward`, `Notes → tags`), dropdown per column, unmapped warning; ward values fuzzy-matched to scope units with a review list for unmatched.
3. Consent: DPA attestation checkbox gates Continue; text states contacts start PENDING and get one double-opt-in SMS.
4. Preview: server dry-run (`POST /imports` `{dryRun:true}`) → valid / duplicates / invalid (incl. previously revoked) counts + sample rows + downloadable rejected CSV. Primary: *Import 820 contacts*.
5. Done: job progress via SSE; user may close; notification on completion.
**Gating:** whole page needs `supporters.read`; Add/Import/bulk/edit need `supporters.write`; Erase needs `supporters.erase`; coordinator sees masked phones, no bulk bar.
**Edge cases:** 0 contacts (empty state with Import + Add + public form link); filter with 0 results; contact deleted elsewhere (409 → refresh); import of a file > 50 MB rejected client-side; non-UTF-8 file → detected and converted or rejected with guidance.
**Prototype deltas:** phone normalisation to E.164 (prototype accepted `0XXXXXXXXX` without normalising); bulk Message/Tag/Export wired (no-ops in prototype); Remove vs Erase split; counts from API (prototype counted only the 8 local rows in chips while the stat band said 12,400); evidence note for in-person consent.
**Acceptance:** parity snapshot; filter chip counts equal stats endpoint; selecting 3 rows shows bulk bar with "3 selected"; import step 3 Continue disabled until attestation; revoked-heavy scenario: bulk Message reports skipped count; coordinator: phones masked, no write controls.

### 9.3 Messages (`Sauti Messages.dc.html`)
**Data:** `GET /sender-ids`, `GET /tags`, `GET /segments`, `GET /wa-templates?status=APPROVED`, `GET /scope-units?level=ward&withOptedInCounts=1`, `POST /broadcasts/estimate` (only on audience/channel/sender change and on opening Review; never per keystroke), `POST /broadcasts`, `GET /broadcasts?limit=3`, `GET /broadcasts/{id}`, `GET /broadcasts/{id}/deliveries`, `POST /broadcasts/{id}/cancel`, `GET /billing/sms-balance`, `POST /ai/draft`; SSE `broadcast:{id}` (coalesced counters only; the report refetches the visible deliveries page on each counter event, debounced 2 s, and on `resync`, 02 §8.3).
**Layout (compose):** left column: channel segmented (SMS / WhatsApp / Both), sender ID select, textarea with live counter row (`chars · N part(s) · GSM-7|UCS-2`, colour state), merge-tag quick buttons, *✦ AI rewrite* button, audience builder (*All opted-in supporters* default chip, active whenever no ward/tag/segment is chosen, matching the prototype's fallback; ward chips with opted-in counts; tag chips; *Segment* dropdown + *Save as segment*; lock badge *OPTED-IN ONLY · DPA enforced*).
**AI rewrite:** click → button shows spinner, body is untouched → a popover lists up to 3 variants, each with its part count and encoding from `sms-codec` → *Use this* replaces the body (one-step undo) → errors or timeout (> 5 s) show "AI unavailable right now" inline; the composer keeps working. Hidden when the workspace has AI disabled or D-04 keeps AI dev-only. *Prototype delta:* the prototype replaced the body with one fixed rewrite; variants + undo are added because a one-shot overwrite of a user's draft loses work. Right column (sticky): green-900 estimate card (recipients, parts, segments, KES cost, dispatch now/schedule dark segmented, *Review & Send*), phone-style preview (renders `{first_name}` etc. with a sample recipient and the STOP suffix), recent broadcasts.
**Segment counter:** `packages/sms-codec.analyze(renderedWorstCase, { optOutLine })` (the opt-out line is the workspace's rendered template with the shortcode, 02 §8.5, passed in, never hard-coded) returns `{encoding, units, parts, offendingChars[]}`. Worst case uses the max length of each merge value in the audience and whether any value is non-GSM (both returned by the estimate endpoint as `mergeStats`); the card then shows e.g. "up to 2 parts · 38 recipients UCS-2 (names with ï, ë)". Before the first estimate returns, the counter uses the sample recipient and labels itself "approx.". UCS-2 shows a hint listing offending characters with *Replace* (curly quotes → straight, en dash → hyphen; emoji can only be removed).
**WhatsApp mode:** free-text body is replaced by a **template picker** (approved templates) with variable mapping to merge tags; Both mode shows SMS body + WA template side by side and the estimate sums both channels. Audience counts show **SMS-eligible** and **WhatsApp-eligible** separately (WhatsApp needs the WhatsApp-specific opt-in, 01 F-12 AC-4).
**Send flow:** *Review & Send* → Review modal (message preview, rows: channel, sender, recipients, parts, cost, dispatch, consent reassurance) → *Send to 847* or *Schedule send*; schedule picker (date chips Today/Tomorrow/next 2 dates + calendar, time chips + custom, EAT) → back to review. On confirm: `POST /broadcasts` with the reviewed `estimateId` and an idempotency key → navigate to `/messages/{id}`. A `409 estimate-stale` (recipients or cost rose since Review, e.g. new opt-ins) reopens Review with the new numbers highlighted; the user confirms again. A `402 insufficient-balance` shows the top-up path.
**Delivery report** (`/messages/[id]`): while SENDING, *Stop remaining* cancels still-QUEUED deliveries and releases their reservation (the prototype's *Cancel dispatch*; already-sent messages cannot be recalled); status eyebrow (SCHEDULED amber / SENDING blue / SENT green), title + subtitle, progress bar with label, tiles (Recipients, Delivered, Failed, WhatsApp read when WA), per-recipient table (paged, filter by status, search), delivery by ward bars, billing card (billed KES, segments, balance after). **Scheduled state** shows the prototype's three tiles instead: Recipients (opted-in, queued), Send time (time + date, amber), Est. cost (KES + parts each); *Cancel* when scheduled (disabled within 5 min of dispatch with countdown) until 5 minutes before dispatch (scheduled sends only; immediate sends cannot be cancelled once queued, F-04 AC-9), *＋ New message*.
**Gating:** compose needs `messages.send`; others with `messages.read` land on the history list (`/messages` shows recent broadcasts table instead of composer); viewer sees aggregate tiles only.
**Edge cases:** insufficient SMS balance (estimate card turns red, Review disabled with *Top up required*, link to Settings → Messaging for account owners, who hold `billing.manage`); 0 recipients (Review disabled, *No opted-in recipients in this audience*); sender ID pending CA approval (not selectable, tooltip); gateway failover active (badge *Sending via Twilio* + cost at Twilio rate); body empty; scheduled time in the past (blocked); audience change after estimate (re-estimate before enabling Review).
**Other Messages deltas:** the prototype's compose stepper (Compose → Audience → Review) is kept as a static progress indicator above the composer; the *✦ AI assist* label is kept as designed (this doc calls the feature \"AI rewrite\"); *Cancel dispatch* while sending becomes *Stop remaining*.
**Prototype deltas (bugs fixed):**
1. Counter excluded the opt-out suffix (23 chars in the prototype's copy): a 150-char body is 173 units = **2 parts**, prototype said 1 (under-billing). The production suffix names the shortcode, so its length comes from the rendered template. The prototype's suffix copy "Reply STOP to opt out." is a text delta.
2. Unicode detected but still divided by 160/153; correct is 70/67.
3. GSM extension chars (`€ [ ] { } ^ ~ \ |`) count 2.
4. Preview replaced only the first occurrence of each merge tag.
5. Recipient count used a fixed 31.5% multiplier for tags; now from the API intersection.
6. Cost always used KES 0.40; now uses the active gateway rate from the estimate.
**Acceptance:** sms-codec property tests (shared package); parity snapshot of compose and report states; flows: compose → schedule → review → scheduled report → cancel; insufficient-balance scenario blocks review; WA template mode hides free text; SSE mock drives progress to 100%.

### 9.4 Field Ops (`Sauti Field Ops.dc.html`)
**Data:** `GET /field-stats`, `GET /field-logs?type=&channel=`, `GET /agents?status=active` (roster card), `GET /incidents?status=`, `GET /incidents/{id}`, `GET /escalation-routes`, `POST /incidents/{id}/escalate`, `POST /incidents/{id}/ack`, `POST /incidents/{id}/close`, `POST /agents/{id}/message`, `POST /agents/{id}/reset-pin`, `GET /gateways` (header USSD pill), simulator `POST /field-sandbox/ussd` and `POST /field-sandbox/whatsapp`; SSE `field-logs`, `incidents`.
**Layout:** split. Left: eyebrow *Field agent interface*, title (*USSD Logger* / *WhatsApp Field Bot*), channel toggle, phone mock (Nokia-style green LCD with keypad, Call/End/soft keys; or dark WhatsApp chat with quick replies), step hint. Right: stat band ×4 (Logs today, Active agents, Avg log time, Open incidents), Incoming Field Logs (avatar, name, type, detail, time, channel chip USSD/WA; incidents highlighted), Agent Roster (status dot, ward · role, logs), WhatsApp bot info card.
**Simulator:** the phone mock is a thin renderer. Each key press/quick reply calls the sandbox endpoint with `{sessionId, text}` and renders the returned screen text, exactly as AT would deliver it. Until the field service exists, an MSW handler interprets `contracts/field/ussd-menu.v1.json` locally with the same pure interpreter package, so behaviour matches production by construction. Sandbox sessions write nothing real and are labelled *Training mode*.
**Incidents:** the logs card has filter chips *All · Incidents (n open)*; incident rows show a status chip (OPEN brick, ESCALATED amber, ACKNOWLEDGED blue, CLOSED grey).
**Incident modal:** severity badge, channel + time, title (from incident kind: Violence / Access blocked / Supplies / Other), agent, ward, quoted detail (WhatsApp note, or "No detail (USSD). Call the agent." with a call link), route cards (from workspace config) as checkboxes, optional note, *Escalate & notify* gated until ≥ 1 route. After escalation the modal shows routes notified, then *Acknowledge* and *Close incident* (close requires a resolution note). Each action writes to the incident timeline shown in the modal.
**WhatsApp simulator:** list message for log type (4 options), typed number for contacts reached, sentiment buttons, *Share location* step (simulated with the agent's ward centroid), optional note, confirmation. *Prototype deltas:* bucket buttons ("Under 25" → "18 reached") and the 3-type menu are replaced as specified in 01 F-05.
**USSD code** shown on the phone mock and header pill comes from workspace config (prototype `*384#`, see 01 F-05).
**Agent drawer:** stats, activity, *Message agent* (SMS, transactional) and *Open in Agents*.
**Gating:** escalate needs `fieldops.escalate`; viewer read-only.
**Edge cases:** no agents yet (empty state → Register agent); AT outage banner (from gateway health); incident already escalated by someone else (409 → refresh showing who).
**Prototype deltas:** PIN must be exactly 6 digits (prototype accepted ≥ 4); simulator driven by the shared menu spec, not hardcoded strings; the campaign-select step is skipped when the agent has one assignment (`skipIfSingle`; the training scenario uses a two-assignment agent so the step stays visible for parity); incident path asks incident kind instead of contacts/sentiment; incident modal used fixed text for any incident, now uses the incident's data; incident lifecycle (ack/close) added.
**Acceptance:** USSD happy path via keypad reaches "Logged!" with fixture ward; WA path reaches confirmation with GPS ward text; escalate disabled until a route is chosen; SSE incident increments Open incidents and shows highlighted row.

### 9.5 Events (`Sauti Events.dc.html`)
**Data:** `GET /events?month=YYYY-MM`, `GET /events/{id}`, `POST /events`, `PATCH /events/{id}`, `POST /events/{id}/rsvp-invite`, `POST /events/{id}/logistics`, `PATCH /events/{id}/logistics/{itemId}`, `POST /events/{id}/attendance`, `POST /events/{id}/brief`.
**Header stats** (as designed): Planned events, Expected RSVPs, Wards covered, from `GET /events/stats?month=`. The drawer's *Map* link opens Geo at the event ward.
**Layout:** month calendar (7 columns Sun–Sat, leading/trailing blank cells, min-height 96 px, today ring brick, event pills by type colour, `▸` on rallies) with month navigation; Upcoming list (date block, title, `ward · time · type`, RSVP bar + `1.2k/2k` + %); *＋ Plan event*.
**Calendar math:** first weekday and days-in-month computed with date-fns in EAT (prototype hardcoded July 2026 offset 3, 31 days, today = 9).
**Drawer:** type eyebrow, title, date/time/ward, RSVP count / expected + bar, *📣 Send RSVP invite* (needs `events.write` + `messages.send`; COORDINATOR does not see it) → confirm modal from `POST /broadcasts/estimate` (recipients in the event ward, opted-in only; parts; KES; balance after; 402 handling) → *✓ Invite sent* (links to the broadcast report), logistics checklist (toggle, owner, strikethrough), add item, organiser card (call/SMS), **Log attendance** section after the event date (actual count, notes; attendance rate badge).
**Plan modal:** type chips (Rally, Baraza, Door-to-door, Fundraiser, Press conference), name, date, time, expected (digits), ward (scope units), organiser (agent picker), RSVP note; *Create event* gated on name + date.
**Gating:** create/edit need `events.write`.
**Edge cases:** several events same day (pill stack, *+N more*); past events read-only except attendance within 48 h (then locked with reason); RSVP invite to a ward with 0 opted-in (disabled with reason).
**Prototype deltas:** dynamic calendar; attendance capture (required by PRD, absent in design); RSVP fill vs attendance rate labelled distinctly; Upcoming starts today; logistics checklist is per event (prototype shared one state across events); Press conference type; event ward is a ward, not a constituency.
**Acceptance:** calendar renders correct offsets for Feb 2027 and Jul 2026 (unit); create gated; logistics toggle optimistic with rollback on 500 scenario.

### 9.6 Agents (`Sauti Volunteers.dc.html`, nav label "Agents")
**Data:** `GET /agents?role=`, `GET /agents/stats`, `GET /agents/coverage-gaps`, `GET /agents/leaderboard?window=7d`, `GET /agents/{id}`, `POST /agents`, `PATCH /agents/{id}` (ward reassignment).
**Layout:** stat band ×4; grid list + right column. Roster card: role filter chips with counts, rows (`1.8fr 1.2fr 1fr .9fr`: name+phone, ward, role badge, logs). Right: Coverage Gaps card (ward, have/need bar red < 40% else amber, *Assign*), green-900 Top Agents leaderboard.
**Drawer:** green-900 header with light role badge, stats trio (logs / reached / events), ward reassignment chips + note *they'll get an SMS confirmation*, onboarding checklist (invite & PIN, briefing, first log), activity.
**Register modal:** name, phone (`PhoneInput`; prototype accepted any text), role chips (Canvasser, Organiser, Field coordinator, Driver), ward chips, USSD-PIN onboarding note; *Register & send invite* gated on name + valid phone; *Assign* from a gap pre-fills ward. Out-of-scope ward → non-blocking warning.
**Gating:** `agents.write` for register/reassign.
**Edge cases:** phone already an agent (409 → open existing); phone belongs to a contact (offer to link).
**Prototype deltas:** role filter lacked Drivers chip (added); stats from API.
**Acceptance:** Assign pre-fills ward; reassign updates row ward and shows confirmation toast; parity snapshot.

### 9.7 Geo-Intelligence (`Sauti Geo-Intelligence.dc.html`) — signature screen
**Data:** `GET /geo/map?level=county|constituency|ward|station&parent=&layer=&from=&to=` → `{ units: [{id, name, abbr, q, r, value, score, display}], legend, overlay }`; `GET /geo/units/{id}/detail?from=&to=` → metrics, polling stations, logs, events; `POST /geo/export`.
**Layout:** full-height dark radial field (`radial-gradient` green-900) + 372 px white detail panel. Header (as in the prototype): zoom tabs (levels allowed by scope) and *↓ Export*. Map overlays: layer switcher (top-left), breadcrumb, legend (bottom-left: title + **4** swatches), corner metric overlay (bottom-right), date-range control (top-right, gap fill), *↓ Export* in header.
**HexMap component:** SVG, flat-top hexes from axial `(q, r)` layout returned by the API (precomputed in geo service), so any county shape works. Each hex: fill from `score` via thresholds in `contracts/geo/layers.v1.json` (70/52/38), abbreviation + display value, selection ring `3px #F2EBDC`, hover scale 1.06, focusable (`role="button"`, arrow-key navigation between neighbours, Enter to drill/select). Click: on county/constituency → drill (URL `level`, `parent`), on ward → select (URL `unit`); MCA scope: ward → stations.
**Layer contract** (`contracts/geo/layers.v1.json`, written in Sprint 3 with the Overview slice; formulas implemented once in analytics, colours applied in web):

| Layer | Score / value | Band thresholds (strong / mid / patchy / cold) | Legend labels | Overlay metric |
|---|---|---|---|---|
| `coverage` | % of registered voters reached by canvassing in range | ≥ 70 / ≥ 52 / ≥ 38 / < 38 | Strong ≥70% · Good 52–69% · Patchy 38–51% · Cold <38% | Area coverage % |
| `sms` | delivery rate % in range | ≥ 95 / ≥ 90 / ≥ 80 / < 80 | >95% · 90–95% · 80–90% · <80% | Avg delivery % |
| `fieldops` | field logs per 1,000 registered voters in range | ≥ 20 / ≥ 10 / ≥ 4 / < 4 | High · Steady · Some · Quiet | Logs in range |
| `volunteers` | active agents in unit | ≥ 5 / 3–4 / 2 / 0–1 | 5+ · 3–4 · 2 · 0–1 | Active agents |
| `events` | mean attendance rate % of events in range (no events → *No data* grey) | ≥ 90 / ≥ 75 / ≥ 60 / < 60 | ≥90% · 75–89% · 60–74% · <60% | Events in range |
| `issues` (OFFICE workspaces only; the only layer offered there) | open constituent issues per 10,000 registered voters (higher = more need, so the scale is reversed: cold colour = most issues) | < 2 / < 5 / < 10 / ≥ 10 | Few · Some · Many · Hotspot | Open issues |

Ward **status badge** in the detail panel stays three-valued as designed and is derived from the coverage bands: Strong (strong band), Patchy (mid or patchy band), Needs attention (cold). *No data* units are grey `#5E6B62` on the dark field, never "cold".

**Accessible alternative:** *Table view* toggle renders the same data as a sortable table (unit, value, status), required for screen readers and handy for export checking.
**Detail panel:** constituency eyebrow, ward name (Spectral), status badge, `N polling stations`, metric quad (Contacts, Volunteers, SMS delivery, Coverage), polling stations list (code, name, reg. voters, reach %), recent field logs, events with attendance badges, *Message this ward* → `/messages?ward=`.
**Gating:** export needs `geo.export`.
**Performance:** 1,450-hex national/party scope renders < 3 s (budget test with 1,450 fixture units); hexes memoised; layer change only updates fills (no re-layout).
**Edge cases:** ward with 0 contacts (status *No data* grey, not *cold*); date range with no data; MCA scope with a single ward (map opens at stations level).
**Polling stations list:** first 4 by lowest reach, then *+ N more stations* expands inline (paged 20).
**Export:** `POST /geo/export` is synchronous for ≤ 1,450 rows (returns CSV directly, toast "Exported ward-level coverage data to CSV"); larger (station level, party scope) becomes an async job with a notification.
**Prototype deltas:** legend shows 4 bands with the layer's real thresholds (prototype: 4 map colours, 3 legend swatches, legend thresholds that disagreed with the colouring); hex label colour per band for contrast; MCA scope renders the ward's polling stations (prototype showed the constituency's wards); layout from data instead of hardcoded pixel positions; date-range filter added; "Demo as County/MP/MCA" switcher removed from production (scope comes from the workspace; mock scenarios cover review).
**Acceptance:** parity snapshot at county/ward-level coverage layer, selected Kerio Delta; layer switch changes legend and overlay; drill county → constituency → ward via clicks and back via breadcrumb; keyboard-only selection works; axe passes with table view.

### 9.8 Donors (`Sauti Donors.dc.html`)
**Data:** `GET /donations/summary`, `GET /donations?ref=&createdBy=me&cursor=`, `GET /donations/timeline?weeks=8`, `GET /donations/top`, `GET /donors?q=`, `GET /donors/{id}`, `POST /donors`, `POST /donations`, `POST /donations/verify-mpesa`, `GET /payments/unmatched`, `POST /payments/{id}/match`, `POST /donations/export`.
**Header badge:** generated from `rbac.v1.json` (roles holding `donors.ledger.read`), replacing the prototype's hardcoded "🔒 OWNER & MANAGER ONLY", which contradicts the design's own Settings matrix (D-01).
**Layout:** header: access badge + *＋ Log Donation* (§4); summary band; contributions timeline (8 weekly bars, current week brick) + source split bars; ledger card with M-Pesa code search field (live; matching rows amber + inset bar) and rows (`1.6fr 1fr 1fr 1.1fr .9fr`); top donors card.
**Log donation modal:** donor (donor combobox over `GET /donors?q=`; *New donor* inline: person or organisation, optional link to a supporter via `contacts.lookup`), amount (digits only, KES), date (date picker, default today EAT), source chips; M-Pesa: code input + *Verify* → states `idle | checking | matched | pending | not_found | amount_mismatch | already_linked | format_invalid` (format checked client-side before calling), each with its message; `pending` offers *Check again* after 30 s; *Record donation* gated until `matched`, with the reason. Anonymous toggle for cash under the configured limit.
**Drawer:** initials, name, gifts, since, lifetime, avg gift, compliance note (corporate KYC / anonymous / individual threshold, values from workspace compliance config), history with Verified / Manual badges.
**Reconciliation card** (as designed, right column): "M-Pesa Reconciliation", match rate (e.g. 98.6% matched, from `GET /payments/unmatched` totals), *Review N unmatched →* opens the modal. *Export ledger* is the ledger card's link, as designed (the header holds only *＋ Log donation* and the access badge; this corrects the §4 table). Export shows the toast "Ledger exported to CSV" with a download link.
**Donor drawer CTA:** the prototype's *Thank donor →* sends a thank-you SMS only when the donor is linked to an `OPTED_IN` supporter (`POST /donors/{id}/thank`, consent-gated broadcast of one); otherwise the button is replaced by "Not messageable: not an opted-in supporter".
**Reconciliation modal:** unmatched payments (ref, amount, payer as Daraja provides it, usually masked, date) → *Match donor* opens the donor picker (suggestion only when Daraja's payer data is usable, 02 §8.6) or *New donor* → *✓ Matched*.
**Gating:** per 01 §4.3 / D-01: if role has `donors.log` but not `donors.ledger.read`, the page shows only *Log Donation* and the donations that user logged (all time, `GET /donations?createdBy=me`, amounts visible via the `exceptOwn` rule); summary/ledger/top donors hidden.
**Prototype deltas:** verification is a server lookup (prototype only regex-checked yet claimed a ledger match); amount must match.
**Acceptance:** save gated until `matched`; search highlights matching rows; manager-without-ledger scenario hides ledger.

### 9.9 Constituent CRM (`Sauti Constituent CRM.dc.html`)
**Data:** `GET /issues?status=&cat=&view=`, `GET /issues/stats`, `GET /issues/analytics`, `GET /issues/{id}`, `POST /issues` (creates the constituent contact when new), `PATCH /issues/{id}` (status, assignee, priority), `GET /agencies`, `POST /agencies`, `GET /issues/{id}/resolution-preview`, `POST /issues/{id}/resolve {notify:boolean}`.
**Layout:** header with off-cycle status when applicable; stat band ×5 (Open, Resolved 90d, Avg days to close, High priority, CRM adoption); view toggle Board / List / Analytics; category pills with counts (hidden in Analytics); content; detail drawer pinned right (always visible on board at ≥ 1440, else drawer).
**Board:** H1 "Casework Board"; 4 columns (New, Triaged, In Progress, Resolved) with count and a *＋ Add issue* link per column (opens Log issue with that status preselected; Resolved column has none); cards with category left border, category label, priority chip, title, ward, assignee avatar, age. Moving cards: status menu in the drawer (as designed) plus drag and drop between columns (dnd-kit) with a keyboard *Move to…* alternative (*delta:* drag is added). Moving to Resolved opens the resolve modal (never silently resolves).
**Drawer footer states** (as designed): *✓ Mark Resolved & Notify* (green, opted in, note "Sends a resolution SMS — this constituent is opted-in."), *Mark Resolved (no SMS)* (amber, not opted in, note "Constituent is not opted-in — they will not receive an SMS."), *✓ Resolved* (disabled, note "This case is closed. The constituent was notified." or "…closed. No SMS was sent.").
**List:** rows (`60px 2.4fr 1fr 1.1fr 1fr .9fr`: id, title, category, ward, assignee, status badge).
**Analytics:** avg days to close per category (horizontal bars, max 30), open-status donut (`conic-gradient`) with legend, SLA card (% within 30 days).
**Log issue modal:** category pills, summary, constituent (search constituents of the office workspace or create one), phone, ward, priority segmented, and the casework consent question "May we SMS this person about this request?" (*Yes, they agreed* records OPTED_IN with in-person evidence; *No / not asked* leaves PENDING, no SMS ever sent automatically; no double-opt-in SMS is triggered from CRM).
**Drawer edits:** assignee picker (saved agencies such as County Roads Team, Water Dept, plus office team members; *＋ Add agency*), priority segmented, status menu. Each change appends a timeline entry.
**VIEWER:** stat band + Analytics only (aggregate shape); Board/List toggles hidden.
**Resolve modal:** generated SMS preview from the workspace template, consent note, *Send SMS & Resolve* (green) or *Resolve without SMS* (amber).
**Gating:** `crm.write` for log/move/assign; `crm.resolve_notify` for resolve with SMS (coordinator can resolve without SMS only).
**Prototype deltas:** signature from workspace template (prototype hardcoded *Senator Ekusi Lore*); new issues use the constituent's real consent (prototype forced OPTED_IN); the resolve timeline says "Resolved, SMS sent" or "Resolved, no SMS (not opted in)" (prototype always claimed "SMS delivered"); assignee/priority editing added; CRM lives in the office workspace with its own rail.
**Acceptance:** opted-in vs pending scenarios produce the two different resolve buttons; drag to Resolved opens modal; analytics donut percentages sum to 100.

### 9.10 Settings (`Sauti Settings.dc.html`)
**Shell:** own header ("Settings", `{workspace name} · WORKSPACE`, "🔒 OWNER ACCESS" badge for owners), no tab strip, left sub-nav (as designed).
**Data:** `GET /members`, `POST /invites`, `POST /invites/{id}/resend`, `DELETE /invites/{id}`, `PATCH/DELETE /members/{id}`, `POST /ownership-transfer`; `GET /v1/accounts/{acc}/workspaces`, `POST /v1/accounts/{acc}/workspaces`, `GET /v1/geo/units`, `POST /v1/accounts/{acc}/workspaces/{id}/archive`, `POST /exports/campaign-report`; `GET /billing/sms-balance`, `GET /v1/accounts/{acc}/wallet`, `POST /v1/accounts/{acc}/topup-request` (account role), `GET/POST /sender-ids`, `GET /gateways`; `GET/PATCH /compliance`, `GET /audit/export`, `GET /erasure-requests`; `GET/PATCH /settings`, `GET/PUT /ward-targets`; `GET/POST/PATCH/DELETE /escalation-routes`; `GET/PUT /templates/crm-resolution`.
**Sub-nav:** Team & Roles · Campaigns · Messaging & Gateways · Compliance & Data · Field settings · Escalation routes · Message templates (last three are gap fills using existing patterns). *Message templates* edits the CRM resolution SMS (`{first_name}`, `{category}`, `{ward}`, `{office_title}`, `{candidate_name}` with live `sms-codec` count); WhatsApp templates live at `/messages/templates` and are linked from here.
- **Team & Roles:** members table (avatar, name, email, role badge, last active, row menu: change role, resend invite, revoke invite, remove), *＋ Invite member* modal (email or phone, role radio cards with descriptions), permission matrix rendered from `rbac.v1.json` (all 5 roles; the prototype omitted Coordinator; row labels come from an i18n key per capability, e.g. `cap.messages.send = "Send broadcasts"`), *Transfer ownership* (OWNER only; 2FA step-up; the target sees an *Accept ownership* banner until they accept or it expires after 72 h). Personal sessions and 2FA live in the account menu (§4), not here.
- **Campaigns:** cards for every workspace of the current **account** (mark, name, detail, contacts, team, status CURRENT/ACTIVE/ARCHIVED, *Switch to this →*), the design's isolation note ("Each campaign is an isolated workspace…"), *Account members* panel (ACCOUNT_OWNER: invite account admins, resend/revoke invites, remove), *＋ New office workspace* (office title, the seat's area, name; one per account), *＋ New campaign* → **Create Campaign wizard**:
  1. *Position*: five cards with scope badges (Governor/Senator/Woman Rep → County, MP → Constituency, MCA → Ward).
  2. *Area*: searchable picker over the national IEBC list, `GET /v1/geo/units?kind=county|constituency|ward&q=` (47 / 290 / ~1,450 options; ward search shows "Ward · Constituency · County"), with the scope note from the prototype.
  3. *Confirm*: workspace name, election date (default 2nd Tuesday of next August general election), units to load (counts from geo), and *Resume from an archived campaign?* (radio list of the account's archived workspaces with their contact/agent/event counts; default *Start fresh*).
  → *Create workspace* calls `POST /v1/accounts/{acc}/workspaces`; on success the app switches to the new workspace. A 409 `seat-already-active` explains that this position and area already has an ACTIVE workspace in the account.
  *Archive campaign* (account owner/admin; confirmation explaining permanence; offers to create the Office workspace if none exists).
- **Messaging & Gateways:** SMS balance card + *Top up via M-Pesa* (creates a top-up request and shows the paybill + account reference; the balance is credited when payments ingests the matching C2B confirmation, F-20 handles exceptions; payment details are never collected in-app), sender IDs with CA status + *Request sender ID* (form: requested ID, purpose; status tracked; the prototype's "allow 3–5 working days" copy is replaced with the real CA lead time, "several months", text delta), gateway cards with live health (status, p95, rate).
- **Compliance & Data:** toggles: double opt-in (**locked on**), auto-append STOP (**locked on**), anonymise field logs after 12 months (switchable, default on), erasure within 24 h (**locked on**) with explanations; audit-log export (date range); erasure request queue (requester, received, deadline countdown, status).
- **Field settings:** SMS opt-in keyword (`JOIN {KEYWORD}`, unique across Sauti), opt-out line template, election date, office title + candidate name (used in templates), fundraising goal (KES), per-ward agent targets (default formula shown, per-ward override table), USSD code display.
- **Escalation routes:** route cards CRUD (name, description, phone numbers, colour).
**Gating:** each section by capability; non-OWNER sees read-only Team without actions.
**Wizard labels** stay as designed: steps *Position · Scope · Confirm* (the step called "Area" above is the *Scope* step).
**Prototype deltas:** the prototype's Campaigns list shows another candidate's workspace ("Nasike MCA Run"); here Settings → Campaigns lists the current account's workspaces, and workspaces of other accounts the user belongs to appear in the header switcher instead (D-03); legal toggles locked (prototype let users disable STOP/double opt-in, violating R-2/R-3); anonymise defaults on (prototype off); Coordinator column; area picker scales to national data; resume option and election date added to the wizard (v1.0 Flow 6.1 also asked start/end dates; election date replaces them, end = archive).

### 9.11 Candidate mobile (`Sauti Candidate Mobile.dc.html`) at `/m`
**Data:** `GET /candidate/home`, `GET /candidate/briefing`, `POST /candidate/briefing/explain` (*Ask why*), `POST /events/{id}/candidate-confirm`; SSE `field-logs` (pulse). Routes are `/m/[ws]` and `/m/[ws]/briefing`.
**Prototype deltas:** two-item bottom bar and avatar menu added (the frames have no navigation between the two screens beyond the back chevron); `Saturday` → `Sunday` and `Wed Jul 02` → `Thu Jul 02` (calendar, §6.2); "412" → computed days to poll; war-chest card hidden without ledger access; View brief / Confirm wired (inert in the prototype).
**Shell:** PWA (manifest scoped to `/m`, theme `#0A3F2A`, icons from the S mark), safe-area padding, two-item bottom bar (Home, Briefing) plus *Open full app* in the avatar menu; map and events links open the responsive workspace screens. No iOS frame (design-review scaffold only).
**Home:** date eyebrow, *Habari, {title}.*, avatar; green hero (days to poll 54 px Spectral, momentum pill (deterministic rule, 01 F-17), 14-bar sparkline, caption); 2×2 tiles; Ground Strength bars (3 most notable wards) + *See full map →*; brick next-event card (*View brief* → bottom sheet with event details, logistics done/total, assigned agents, RSVP fill; *Confirm* → `POST /events/{id}/candidate-confirm`, notifies the organiser, button becomes *✓ Confirmed*); Today on the Ground pulse.
**Briefing** (dark theme): back, eyebrow *AI Daily Briefing*, *Where you stand*; "The one thing today" card with *Assign agents* (→ Agents with prefilled ward) and *Ask why* (bottom sheet with evidence: each number linked to its metric); momentum trio; weekly wins; war chest (raised, goal from Field settings, % bar; hidden without `donors.ledger.read` or when no goal is set).
**Offline:** service worker caches the last home/briefing payload; shows *Updated 06:00 · offline* when stale.
**Acceptance:** Lighthouse PWA installable; LCP < 2.5 s on Moto G profile; parity snapshot at a 402 × 874 viewport compared with the prototype frame's inner screen region (frame at `left:0` and `left:500`, cropped below the 54 px status-bar padding; the prototype has no `$preview` size, so the harness crops by those coordinates).

### 9.12 Platform admin console (`services/admin`, F-20, D-19)
**Who:** Sauti staff (`PLATFORM_ADMIN`, 2FA required, every action audited). **Not** a candidate surface: separate app, separate session cookie (`sauti_admin`), dark sidebar so staff always know which side they are on.
**Contract:** `packages/provisioning` (plans + limits, `AccountInvite`, `encodeInvite`/`decodeInvite`, wallet adjustment rules). In mock mode the invite token carries its payload (checksummed); in production it is opaque and `decodeInvite` becomes `GET /v1/invites/{token}`.
**Flow:** *＋ Provision account* (Account: name, kind, seat → suggested plan · Owner: name, email or +254 mobile · Credit & review: opening SMS credit, notes) → account `INVITED`, invite by email or SMS, link shown with *Copy* / *Open invite as owner*. The owner opens `/invite/{token}` in the candidate app → sets password → `/onboarding/2fa` (QR, confirm code, recovery codes) → `/start?account=` → Create Campaign wizard for **that** account → first workspace, wallet = opening credit.
**Screens:** Accounts (stat band: active, awaiting owner, wallet float + top-ups to apply, plan revenue; filter chips; search; table) · Account detail tabs (Overview: workspaces metadata only, usage vs plan · Invites: resend = revoke + new 7-day token, revoke, copy/open · Plan & limits: plan + contacts/seats overrides; a downgrade the account already exceeds is refused with the reason · Wallet: balance, unmatched M-Pesa top-ups to apply, adjust credit/debit with an audited reason (never below zero), ledger · Sender IDs · Audit) · Suspend/Reactivate (reason required, shown to the owner) · Sender IDs registry (record CA approval/rejection with the CA reference) · Data requests (cross-tenant erasure queue, 24 h countdown, confirm before erase) · Health (gateways, queues) · Audit log.
**Privacy:** staff see workspace metadata and counts, never supporter rows (RLS); support access to tenant data is a separate break-glass flow (not built).
**Acceptance:** provision → invite → accept → 2FA → wizard → workspace shows the opening credit as SMS units (verified in the browser 2026-11-28); edited or truncated links are refused with their own copy; every console mutation writes an audit entry (unit tests).

---

## 10. Design gaps (must be designed in-system before build)

The handoff covers 11 screens. These required surfaces are missing. Each is designed with existing tokens and components, reviewed by the critic against the nearest designed analog, then built.

| Gap | Required by | Proposed treatment | Analog to judge against |
|---|---|---|---|
| Login, 2FA, forgot/reset, invite accept | F-01 | Paper background, centred 420 px card, S mark, Spectral title, Public Sans fields, brick primary | Settings invite modal |
| Onboarding (empty workspace) | Flow 8.1 | Overview hero replaced by 4-step checklist card (green-900) with progress | Import wizard stepper |
| Empty / loading / error / 403 / 404 states | All | Skeletons matching card geometry; empty states with one primary action; problem+json-driven error card | Cards in Overview |
| Global search results | Header | Popover grouped Supporters / Wards / Agents, keyboard navigable | Supporters list rows |
| Notifications centre | F-21 | Bell in header → popover list with type dot, time | Live Field Feed |
| WhatsApp template manager | F-12 | List with status badges + submit modal with variable mapping | Settings sender IDs |
| Broadcast history list | F-04 AC-11 | Table: title, channel, sent, delivery %, cost, date | Recent broadcasts card |
| Archived workspace read-only mode | F-10 | Banner `ARCHIVED · READ-ONLY` under the header on every screen; write controls hidden via a `readOnly` flag in WorkspaceContext | Settings → Campaigns cards |
| Resume-from-archive choice | F-10 | Radio list with archive summary tiles inside wizard step 3 | Create Campaign wizard step 3 |
| Event attendance logging | F-07 | Drawer section with number input + rate badge | Events drawer RSVP block |
| Geo date-range control | F-08 | Dark segmented (7d / 30d / Campaign / Custom) | Geo layer switcher |
| Escalation routes settings | F-05 | Route cards CRUD (name, desc, phone(s), icon colour) | Incident route cards |
| Public opt-in page `/join/:ws` | F-19 | Mobile-first form with campaign mark, purpose statement, consent checkbox, SMS confirmation | Add contact modal |
| Mobile web for workspace screens (< 768) | NFR | Bottom nav + single column; drawers become full-screen sheets | Candidate mobile |
| Rail icons (D-09) | a11y | 20 px line icons, stroke 1.5, `--faint-deco` idle, cream on green-900 active, brick dot marker | Current dot rail |
| Account menu, profile, security (password, 2FA enrolment + recovery codes, sessions) | F-01, 02 §7 | Popover from rail avatar; pages reuse the Settings sub-nav layout | Settings → Team |
| `/start` (no workspaces) and forced 2FA enrolment | Flow 8.1 | Centred card like login; then the Create Campaign wizard full-page | Create Campaign wizard |
| Incident list filter, status chips, ack/close in modal | F-05 AC-5 | Chips + modal footer states | Incident escalation modal |
| *Brief field agents* confirm modal, *View brief* sheet | F-07 AC-6, F-17 | Small confirm modal; bottom sheet on `/m` | Send RSVP invite confirmation in Events drawer |
| Recently removed filter + restore | F-03 AC-9 | Filter chip + row action | Supporters filter chips |
| Sender ID request, ownership transfer | F-16, F-01 | Small modals | Invite modal |
| Field settings (targets, goal, election date) | F-06, F-16, F-17 | Form section + per-ward table | Settings → Compliance |
| Election-Day Command (Phase 3) | F-18 | Complete Direction C exploration | `design/explorations/` |

---

## 11. Folder structure (`services/web`)

```
services/web/
├── src/
│   ├── app/
│   │   ├── (auth)/login/… forgot/… reset/[token]/… invite/[token]/…
│   │   ├── (public)/join/[ws]/page.tsx
│   │   ├── (app)/w/[ws]/layout.tsx          # shell: rail, header, tabs, providers
│   │   ├── (app)/w/[ws]/overview/page.tsx
│   │   ├── (app)/w/[ws]/supporters/page.tsx
│   │   ├── (app)/w/[ws]/messages/{page.tsx,[broadcastId]/page.tsx,templates/page.tsx}
│   │   ├── (app)/w/[ws]/{field-ops,events,agents,geo,donors,crm,constituents,command}/…
│   │   ├── (app)/w/[ws]/settings/[section]/page.tsx
│   │   ├── m/{page.tsx (redirect), [ws]/{layout.tsx,page.tsx,briefing/page.tsx}}
│   │   └── api/auth/[action]/route.ts       # BFF: login, 2fa, refresh, logout
│   ├── features/                            # one folder per domain, mirrors api modules
│   │   ├── supporters/{components,hooks,lib,__tests__}
│   │   ├── messages/ field-ops/ events/ agents/ geo/ donors/ crm/ settings/ overview/ candidate/
│   ├── ui/                                  # design-system components (§3.5)
│   ├── api/{generated/,client-config.ts,stream.ts}
│   ├── lib/{format.ts,capabilities.tsx,workspace.tsx,session.tsx}
│   ├── mocks/{browser.ts,node.ts,enabled.ts,fixtures/turkana/,scenarios/,streams/}
│   ├── i18n/{config.ts,messages/en-KE.json}
│   └── styles/{globals.css,tokens.css}
├── tests/{e2e/,visual/,a11y/,perf/}
├── .storybook/
├── playwright.config.ts · vitest.config.ts · next.config.ts · README.md
```
Feature folders may import `ui/`, `lib/`, `api/` and `packages/*`; never another feature's internals (eslint `boundaries`). Cross-feature navigation goes through URLs.

---

## 12. Testing strategy

### 12.1 Gate tests (pre-commit, < 2 s for affected packages, deterministic)
- `packages/sms-codec`: table tests (GSM-7, extension chars, UCS-2, boundaries 160/161/306/307 and 70/71/134/135, STOP suffix, merge-value worst case including a non-GSM name forcing UCS-2), **split-boundary cases** (a GSM escape pair such as `€` landing on unit 153 moves whole to the next part; a UTF-16 surrogate pair such as an emoji landing on unit 67 moves whole), and property tests "parts(text) is monotonic in length" and "no part ever exceeds its unit budget".
- `packages/phone-ke`: valid/invalid KE formats, normalisation, masking.
- `packages/rbac`: every capability in matrix has a test; every `<Gate cap>` string in web exists in the matrix (static scan).
- `lib/format`: KES, compact numbers, relative time in EAT, days-to-poll across DST-free EAT boundaries.
- Calendar math, cartogram hex geometry, threshold colouring.

### 12.2 Component and integration (Vitest + Testing Library + MSW, CI on every push)
- Each screen's acceptance tests from §9, run against MSW scenarios.
- **Role matrix test:** render every route × every role scenario; assert visible nav items and write controls match `rbac.v1.json`. This is the frontend half of the tenant/role guarantee.
- Gated buttons: assert disabled + reason text for each invalid state.

### 12.3 E2E (Playwright, CI on main + nightly)
Critical flows with MSW in the browser (and against staging once the backend lands): onboarding, import, compose → send → report, schedule → cancel, USSD simulator, incident escalate, plan event + attendance, register agent from gap, geo drill + message ward, log M-Pesa donation, CRM log → resolve, invite member, create campaign.

### 12.4 Visual parity against the prototypes (the critic's evidence)
- **Captures.** Playwright serves `design/reference/` statically and captures each prototype at its `$preview` size (Overview 1440 × 960; Field Ops 1440 × 960; Geo 1440 × 900; Supporters, Messages, Events, Agents, Donors, Settings 1440 × 1000; CRM 1600 × 1000; mobile per §9.11) in its initial state plus scripted states (import step 3, review modal, scheduled and done delivery report, incident modal, each drawer). The app is captured in the same states with the `default` scenario and `MOCK_NOW`. Capture URLs are fixed in `tests/visual/states.ts` (e.g. Events `?month=2026-07`, Geo `?layer=coverage&level=ward&unit=kerio-delta`).
- **Regions, not whole pages.** Deliberate deltas change geometry (Overview grid 48 → 30 cells, new Supporters filters, Geo 4-band legend and date-range control, Settings matrix 6 → 27 rows, canonical rail, `/m` bottom bar), and masking cannot undo layout shift. So each state is split into named regions in `states.ts` (header, rail, tab strip, each card/panel, each modal). A region is classified:
  - **unchanged**: no listed delta touches it. Compared by `pixelmatch`, ≤ 2% differing pixels, after masking accepted *text* deltas (§6.2 table) by selector.
  - **changed**: a listed delta alters its geometry. Not pixel-diffed; it goes to the blind critic as a cropped A/B pair with the delta list.
  Full-page diffs are produced as evidence but never gate.
- Diffs, crops and side-by-sides are written to `/tmp/sauti-parity/critique/<screen>/` (never committed). On this Windows host that path is Git Bash's `/tmp`, i.e. `%LOCALAPPDATA%\Temp`; the harness resolves it with `os.tmpdir()` and prints the absolute path. The threshold is never raised to pass.
- The blind A/B critic step (CLAUDE.md fan-out loop) uses these images with random A/B labels.

### 12.5 Accessibility
axe on every route and open modal/drawer state; keyboard-only scripts for Supporters, Messages, Geo, CRM board; contrast check of the token table in CI (script from §3.4).

### 12.6 Performance
Lighthouse CI (mobile profile) on Overview, Supporters, Geo, `/m`; bundle budget per route (≤ 180 KB gzip initial JS); Geo 1,450-hex render < 3 s; Supporters list scroll at 60 fps with 12,400 rows (virtualised).

### 12.7 Evals
The frontend has no model calls. AI surfaces (rewrite, briefing) are evaluated in `services/llm/evals/`; the frontend tests only rendering, error and loading states with mocked responses.

---

## 13. Budgets
| Metric | Budget |
|---|---|
| LCP (Moto G Power, 4G) | < 2.5 s |
| INP | < 200 ms |
| CLS | < 0.05 |
| Initial JS per route (gzip) | ≤ 180 KB |
| Geo render, 1,450 units | < 3 s |
| SSE event → UI | < 1 s |
| Parity diff per state | ≤ 2% pixels |
| axe violations | 0 serious/critical |

---

## 14. Where this breaks (failure modes to watch)
- **Contract drift:** a hand-written mock that returns something the contract does not allow. Prevented by typing every handler against the generated types, validating every mock response with the generated zod schemas in a test that runs all handlers × all scenarios, and the CI codegen diff.
- **Estimate ≠ bill:** if the web and messaging ever use different segment code. Prevented by the single `sms-codec` package and the reconciliation alert.
- **Tenant bleed in cache:** forgetting to clear Query cache on workspace switch. Prevented by key convention + a test that switches workspace and asserts the previous workspace's data is not rendered.
- **Role gating only in UI:** the UI hides; the API must still deny. Backend isolation suite is the real guarantee (04 §12).
- **Parity overfitting:** matching pixels of a prototype bug. Deltas are listed per screen; the critic judges against the corrected target.
- **Map scale:** naive SVG with 40,899 polling stations would choke. Station level only ever renders one ward's stations (≤ ~30); national views stop at ward level (1,450).
- **SSE behind proxies:** buffering kills realtime. The BFF never proxies SSE; the browser connects to the api origin directly with a fetch-based SSE client carrying the bearer token. On reconnect it refreshes the token first and resumes from `Last-Event-ID`.
