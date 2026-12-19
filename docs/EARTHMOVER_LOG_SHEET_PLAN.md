# Earthmover Log Sheet & Site Deployment — Build Spec (Phase 2)

Status: **built in code (Phase 2)** — `deployments`, `log_sheets`, and
`retention_receivables` tables (migration 015, file only), Sites / Log Sheet
core module, approval/dispute flow, and billing summary with CSV export.
Migration 015 is **not applied to production** until backup + staging
dry-run; the module shows a clear notice until then. Still open from this
spec: machine profit/utilisation report, idle/missing-log-sheet alerts,
retention release tracking UI, and invoice generation from approved hours.

## Why this is missing today

Garud AI models machines only as a vehicle type (`jcb_crane` in
`VehicleType`, `src/types.ts`). There is no site-deployment, hourly-rent,
HMR (hour-meter reading), or log-sheet flow. Earthmover owners do not run
"trips" — a machine goes to a site, works hours per day, and is billed
weekly/monthly. Forcing that into the trip module produces wrong bills and
hour disputes, which is exactly the pain this product must remove.

Target users: JCB / excavator / loader / crane owners, and construction
fleet owners (tipper, dumper, mixer, tanker) who also deploy assets to
sites. Same owner often runs own trucks + market-hired trucks + machines,
so deployment hisaab must sit beside trips and market hire, not in a
separate app.

## Workflow to build

1. **Machine master** — extend the fleet record, do not fork it:
   asset type (JCB, excavator, loader, crane, tipper, dumper, mixer,
   tanker), make/model, year, ownership (own / market-hired), default
   operator, document expiry (RC, insurance, fitness, PUC), current HMR.
2. **Site deployment (work order)** — customer, site name/location,
   machine, operator, start date, expected end date, rate type
   (hourly / daily / monthly / per-trip), rate, minimum guaranteed
   hours per day/month, diesel responsibility (owner / customer),
   operator food/allowance responsibility, shifting (transport to site)
   charge and who pays it, advance received, retention % if any.
3. **Daily log sheet** — one row per machine per day: date, deployment,
   HMR start, HMR end, working hours (auto = end − start), idle hours,
   breakdown hours, diesel filled (litres, amount, paid by), operator,
   site supervisor name, remarks. Photo of the paper log sheet / meter
   optional but supported.
4. **Approval** — log sheet states: draft → submitted → approved /
   disputed. Only approved hours are billable. Dispute keeps both the
   claimed and accepted hours with a reason; never silently overwrite.
5. **Billing** — weekly or monthly bill from approved log sheets:
   billable hours = max(working hours, minimum guarantee) per the
   deployment terms, idle/breakdown treatment per terms, shifting
   charge, diesel adjustment if owner-supplied, advance adjustment,
   retention deduction shown separately, GST/TDS fields consistent with
   existing billing. Retention release tracked as its own receivable
   with expected date.
6. **Machine profit & utilisation** — per machine per month: billed
   amount, diesel, operator cost, maintenance, shifting, idle days,
   working hours, utilisation %. Market-hired machines show hire cost
   vs billed amount = margin, same as market-hired trucks.
7. **Alerts** — machine idle 2+ days on a site, log sheet not filled
   yesterday, HMR mismatch (today's start ≠ yesterday's end), document
   expiry, retention due, payment pending beyond credit days.

## Mapping to existing code/tables

Reuse, do not duplicate:

| Need | Existing piece | Change in Phase 2 |
|---|---|---|
| Machine record | `vehicles` table, Fleet module, `jcb_crane` type | Add asset category + machine types; keep one fleet list |
| Operator | `drivers` table/module | Add operator role/licence fields, or a `person_type` flag |
| Customer / site party | `customers` | Add site as child record or deployment fields |
| Market-hired machine | `market_hires`, `vendors`, Market Hire module | Allow hire against a machine deployment, margin shared logic |
| Diesel | `fuel_entries`, Fuel module | Link entry to deployment/log sheet |
| Maintenance/breakdown | `maintenance_records`, `work_orders` | Link to deployment for downtime accounting |
| Billing | `invoices`, `invoice_trips`, Billing module | New `invoice_deployments` link or line-item source type |
| Payments/outstanding | `payments`, customers outstanding | Reuse as-is; retention as separate receivable type |
| Expenses | `expenses` | Operator allowance, shifting, site expenses |
| Permissions | `src/lib/modulePermissions.ts` | New modules registered deny-by-default, owner-only margin |
| Navigation | Sidebar core section | Add "Sites / Deployments" + "Log Sheet" to Core when live |

New tables proposed (Phase 2 migration, reviewed separately):
`deployments`, `log_sheets`, `log_sheet_approvals` (or status + audit via
`activity_log`), `retention_receivables`. All tenant-scoped with RLS in
line with existing multi-tenant patterns; no production migration without
backup, dry-run, and explicit owner approval.

## Rules that must hold

- Billable hours come only from **approved** log sheets.
- HMR end must be ≥ HMR start; next day start defaults to previous end
  and any gap is flagged, not hidden.
- Rate, minimum guarantee, diesel responsibility, and retention are
  frozen on the deployment at creation; edits create a revision, they do
  not rewrite history (same pattern as quotations).
- Market-hire rate/margin is owner-only, same visibility rule as market
  truck hire. Staff see deployment and hours, not margin.
- GST/TDS treatment must be confirmed with a CA before launch; the spec
  does not decide tax rules.

## Build order (Phase 2)

1. Migration + RLS + types for `deployments` and `log_sheets`.
2. Deployment create/list + daily log-sheet entry (mobile-friendly,
   big inputs, yesterday-copy shortcut).
3. Approval/dispute flow + HMR mismatch flags.
4. Weekly/monthly billing from approved hours + retention tracking.
5. Machine profit/utilisation report + idle/log-sheet-missing alerts.
6. Sidebar core entry, help content, tests (billing math first).

## Acceptance test (pilot)

One real JCB owner runs one machine on one site for two weeks: daily log
sheets filled by operator/staff, one dispute handled, weekly bill matches
the paper log sheet to the hour, retention and payment pending visible.
If the bill does not match paper, the feature is not done.
