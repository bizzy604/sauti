# Build status (handoff note)

Updated 2026-11-28. Read this first in a new session.

## Decisions taken by Amoni
- **D-03 resolved:** each campaign is an isolated workspace.
- **D-14/D-15 resolved: speed first.** In Amoni's words: "we do not have time, if we can do this before next week the better". This puts the project in compressed-delivery mode (06-DECISIONS.md, end of file):
  - typed in-process mocks instead of OpenAPI/Orval/MSW for now;
  - no variant tournaments;
  - unit tests, typecheck and the build are kept.
- Still open, defaults in use: D-01, D-02, D-04, D-05, D-07, D-09, D-12, D-13, D-16, D-17, D-18.

## Done
- Docs `01`–`06`: five critic rounds. Round 5 majors were fixed but not re-verified by a fresh critic.
- Monorepo: pnpm workspaces (`pnpm-workspace.yaml`, `.npmrc` pins `virtual-store-dir=node_modules/.pnpm`; do not remove it, see the warning below).
- `packages/sms-codec`, `packages/phone-ke`, `packages/rbac` + `contracts/rbac/rbac.v1.json`: 61 tests passing (`pnpm test`).
- `services/web` (Next.js 16.4.6, React 19.3, Tailwind 4), typechecks clean:
  - tokens and primitives in `src/app/globals.css`;
  - fixtures and store in `src/mocks/`;
  - session/RBAC in `src/lib/session.tsx`;
  - shell (rail, per-route header, tabs, switcher, account menu) in `src/components/shell.tsx`;
  - UI kit in `src/components/ui.tsx`;
  - geo layer bands in `src/lib/geo.ts`;
  - screens built: Overview (`/w/ekusi-senate-2027/overview`).
- Next.js 16 notes: middleware is now `proxy.ts`; `params` is a Promise; run `npx next typegen` before `tsc` for `PageProps`/`LayoutProps`.

## Next, in order
1. Start the dev server (`pnpm dev` from repo root, port 3000) and verify Overview in the browser.
2. Build screens per 03 §9, porting the prototypes in `design/reference/`: Supporters (with import wizard and add/edit), Messages (composer, review, schedule, delivery report, using `@sauti/sms-codec`), Geo-Intelligence (SVG hex cartogram using `src/lib/geo.ts`), Field Ops (USSD + WhatsApp simulators), Events, Agents, Donors, Constituent CRM (office workspace `office-ekusi-lore`), Settings, Candidate mobile `/m/[ws]`.
3. Auth screens and `proxy.ts`, then a production build (`pnpm build`), then commit.

## Warning
The user-level pnpm config sets `virtual-store-dir` to `C:\Users\Admin\Desktop\PataSpace\node_modules\.pnpm`. Without Sauti's `.npmrc` override, a Sauti install prunes PataSpace's packages. This happened once on 2026-11-28 and was repaired with `pnpm install --frozen-lockfile` in PataSpace.
