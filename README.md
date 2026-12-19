# Garud AI — Transporter ERP

Garud AI is a transporter ERP for Indian fleet owners who run **their own
vehicles and also hire vehicles from the market**, including earthmovers
(JCB, excavator, loader, crane) and construction vehicles (tipper, dumper,
mixer, tanker). The goal is one clear hisaab: trip, market-hire margin,
bill, and payment pending in one place.

Live site: https://garudai.in (invite-only login; no public signup)

## Who it is for

- Transporters with roughly 5–50 own vehicles who also take market vehicles
  on hire and need to see the margin on every hired trip.
- Earthmover and construction-vehicle owners who deploy machines to sites
  (hourly/daily/monthly billing flow is specified in
  `docs/EARTHMOVER_LOG_SHEET_PLAN.md` and is not built yet).

## Core modules (default navigation)

Dashboard, Trips, Market Hire, Fleet, Drivers, Customers, Vendors,
Billing, Cash & Bank, Documents, and Doc Expiry. Everything else
(enquiries, indents, fuel, maintenance, payroll, reports, portals, etc.)
stays available under **More modules** in the sidebar. No module has been
removed; the core set is simply what a fleet owner opens every day.

## Honest status

Garud AI is a **late MVP / beta**, not a finished commercial product.

- Working today: multi-tenant auth and permissions, trips/LR, fleet and
  driver records, market hire, customers/vendors, billing, payments and
  outstanding tracking, document expiry, and a broad set of supporting
  modules (46 module folders in `src/components/modules`).
- **Not live:** GPS/telematics integration, NIC e-way-bill API integration
  (e-way bill data entry is manual), driver mobile app, and payment
  gateway. Screens for these exist as configuration/placeholder surfaces;
  do not sell them as live integrations.
- Earthmover hourly log-sheet / HMR / site-deployment flow is **not built
  yet** — see the spec in `docs/EARTHMOVER_LOG_SHEET_PLAN.md`.
- Trip profit figures still use some estimated costs; treat profitability
  reports as indicative until actual-expense capture is complete.
- Access is invite-only. There is no public signup, free trial, or
  self-serve onboarding yet. Pilot pricing is discussed with pilot
  customers directly and confirmed in writing before onboarding.

## Tech stack

React 19 + TypeScript + Vite, Supabase (Postgres, Auth, RLS, Storage),
React Router, Zustand, Tailwind CSS. A small Express server (`server.ts`)
serves the built app in production.

## Run locally

Prerequisites: Node.js 20+ and a Supabase project you control. **Never point
a local run at production data.**

```bash
npm install
cp .env.example .env.local   # fill in your own values
npm run dev
```

Environment variables (names only — see `.env.example` for the template;
never commit real values):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_PLATFORM_ADMIN_EMAIL`
- `NODE_ENV`
- `PORT`
- `ALLOWED_ORIGINS`
- `VITE_SESSION_TIMEOUT_MINUTES`

Database schema and migrations live in `supabase/`. Review
`supabase/MIGRATION_ORDER.md` and `supabase/PRODUCTION_RUNBOOK.md` before
applying anything, and take a backup first. Do not run migrations against
production without explicit owner approval.

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest unit + integration
npm run build       # vite build + server bundle
```

## Repository layout

- `src/components/modules/` — ERP modules (core set plus More modules)
- `src/components/layout/Sidebar.tsx` — navigation (core-first)
- `src/lib/modulePermissions.ts` — deny-by-default module permissions
- `src/router/routes.ts` — module-to-URL mapping (all routes preserved)
- `supabase/` — schema, migrations, RLS policies, runbooks
- `docs/` — deployment, security, and product specs
- `tests/` — unit, integration, RLS, and Playwright e2e tests
