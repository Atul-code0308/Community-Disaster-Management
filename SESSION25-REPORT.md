# Session 25 — resource inventory and shelter backend

Implemented from the completed Session 24 source. Existing React/TypeScript/Vite routing, Auth REST session, membership permissions, components and CSS tokens are preserved. No frontend package or frontend lockfile changes.

## Implemented

### Inventory and allocations

- `/resources` and `/dashboard/resource_provider` load actual scoped inventory through Supabase RPCs. Providers see and edit only their own resources; coordinators see their community's resources and can select approved providers when adding stock.
- Persists resource name, category, provider, unit, total quantity, remaining quantity, storage location, expiry, availability and low-stock threshold. Allocated and fulfilled totals are derived from persisted records.
- Add/update inventory, paginated lists, search, category/status filters and sorting. Cards show stock totals, text-labelled low/out-of-stock/expiry warnings, availability, remaining-stock bars and last update.
- Coordinators review actual incident/help assistance records or approved shelters and allocate stock. Providers see allocation requests for their own inventory and can record cumulative fulfilment. Allocation/history panels paginate and display target references, delivery location, quantities, status, timestamps and responsible users.
- Allocations can be revised or released without returning fulfilled units to stock. Closed operations reject increases but allow release of unfulfilled stock. Expired/unavailable stock cannot receive increased allocations. Units cannot change while allocations exist.
- The Response Matrix uses the same allocation ledger and stock-adjustment trigger, avoiding a separate stock counter. A regression test caught and fixed double deduction in its upsert path: stock is adjusted **after** the actual insert/update/delete, not before a possible insert conflict.

### Stock accounting

The existing `resource_inventory.quantity` remains **remaining stock**. Migration backfill sets:

`total_quantity = existing remaining quantity + existing allocation quantities`

Thereafter:

`remaining = total accounted stock − allocated quantity`

Allocated quantity includes already fulfilled units. Fulfilment is a cumulative amount within an allocation; recording it does **not** deduct reserved stock a second time. Only the unfulfilled portion can be released. Total-stock edits cannot fall below allocated stock. Create separate inventory lines for batches with different expiry dates; this session does not add lot tracking.

### Shelters

- `/shelters` and `/dashboard/shelter_manager` load protected shelter records, with name, address, optional coordinates, contact person/phone, approved capacity, occupancy, facilities, accessibility and operating status.
- Managers can update only their assigned approved shelters. Coordinators can update community shelters and approved capacity. Manager reassignment and approval cannot be forged through the update payload.
- The existing occupancy bar is reused with real values. Cards show occupancy/capacity, text-labelled near-capacity/full warnings, operating status and available spaces. Closed, standby or unapproved shelters show **zero operationally available spaces**.
- Occupancy cannot exceed approved capacity; capacity cannot be reduced below current occupancy. Closing/standby requires zero occupants. Stale edits fail safely. Capacity/occupancy/status changes have an append-only client history.

## Security and transaction behavior

- RLS remains enabled. New history tables have no direct browser grants. Direct inventory updates and shelter occupancy/status updates were revoked; typed RPCs validate identity, scope, ownership and quantities before mutation.
- Allocation, release, fulfilment and inventory adjustments lock the resource row. Allocation operations use a consistent target/resource/allocation lock order. Database constraints prevent negative quantities and invalid fulfilment.
- Expected timestamps prevent lost inventory, allocation and shelter edits. Clients keep returned timestamp precision when submitting updates. Duplicate buttons are disabled while a write is pending; ambiguous failures instruct users to refresh before retrying.
- Providers cannot allocate or edit other providers' inventory. Shelter managers cannot change another manager's shelter or their own approved capacity. Coordinators remain restricted to their community.
- No production sample rows were inserted. Test fixtures run only in disposable local databases and mocked browser sessions.

## Files changed

Created:

- `src/lib/logisticsBackend.ts`
- `src/lib/logisticsBackend.test.ts`
- `src/components/logistics/useLogisticsQuery.ts`
- `src/components/logistics/LiveResources.tsx`
- `src/components/logistics/LiveResources.test.tsx`
- `src/components/logistics/LiveShelters.tsx`
- `src/styles/logistics.css`
- `supabase/migrations/202611100005_inventory_shelter_operations.sql`
- `supabase/migrations/202611100006_inventory_shelter_queries.sql`
- `supabase/tests/session25.mjs`
- `scripts/session25-browser.mjs`
- `scripts/session25-postgres.mjs`
- `SESSION25-REPORT.md`

Modified:

- `.env.example` — clarified the existing optional demo-mode comment.
- `README.md`
- `src/layout/navigation.ts`
- `src/pages/ResourcesPage.tsx`
- `src/pages/SheltersPage.tsx`
- `src/pages/RoleDashboardPage.tsx`
- `supabase/tests/package.json`
- `supabase/tests/session24.mjs` — pins its historical ten-migration baseline; the new harness tests all twelve migrations and current integration.

No source files were removed. Exact comparison: `verification/changed-files.json`. The archive includes the production build and verification artifacts, excluding dependencies, actual environment files and local database clusters.

## Actual test results

- `npm run typecheck`: passed.
- `npm test -- --maxWorkers=1 --testTimeout=15000`: **99 tests passed across 16 files**. Ten new tests cover inventory validation, stock indicators, cumulative fulfilment bounds, shelter capacity/coordinates, versioned payloads, empty states and duplicate-save prevention.
- `npm run build`: passed. Vite retains the nonfatal main-bundle warning above 500 kB.
- `npm test --prefix supabase/tests`: passed for the Session 23 and 24 baselines and the Session 25 twelve-migration database. Final Session 25 SQL assertions were rerun after ledger refinements. Tests exercise persistence/read-back, provider ownership, foreign-community denial, negative/over-allocation rejection, fulfilment/release math, expired stock, direct-write denial, matrix integration, closed-target releases, shelter ownership/capacity, coordinates, stale edits and history.
- **Real PostgreSQL 18.6 concurrency test:** all twelve migrations applied in a fresh local PostgreSQL cluster, including the inherited pgcrypto extension. Two independent authenticated-role connections each attempted to allocate 7 units from 10. The second connection was observed waiting on a database lock, then rejected after the first committed. Final stock was 3 remaining / 7 allocated. A second test observed concurrent shelter updates serialize, with the later edit rejected as stale rather than overwriting the first. Result: `verification/session25-postgres.json`.
- **Browser:** Playwright at **390×900** and **1440×900**, for provider, shelter manager and coordinator. Checked rendering/no horizontal overflow, adding resources, provider fulfilment without a second deduction, coordinator allocation, manager capacity controls, over-occupancy validation and successful occupancy updates. Auth/REST responses were mocked; screenshots/results are under `verification/`.

The lightweight PGlite harness serializes simultaneous client requests; the separate real PostgreSQL test verifies actual multi-connection lock waiting. Both use Auth/Storage schema test doubles. Neither verifies hosted Supabase JWT integration or deployment.

## Deployment and setup

1. Back up and use a staging copy of the Session 24 project. Apply `202611100005_inventory_shelter_operations.sql`, then `202611100006_inventory_shelter_queries.sql`, after the previous ten migrations. **These migrations were not applied to hosted Supabase during this session.**
2. The first migration reconciles totals from actual existing inventory/allocations and replaces the old manual stock adjustment inside `app_private.manage_response_v23`. It checks the expected function definition and aborts if it differs; do not bypass that check on a customized database without reviewing the function.
3. Keep `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY`. No new environment variables, API keys, Edge Functions or frontend dependencies are needed. Never expose an admin/service-role key to Vite.
4. Ensure resource providers have active verified memberships and real profile names. Ensure actual shelters already exist with the correct `manager_id`, `is_approved` flag and coordinator-approved capacity. Existing trusted registration/administration provisions these records; this session does not add self-approval or new-shelter provisioning.
5. Leave `VITE_OPERATIONAL_MODE` unset for backend pages. Setting it to `demo` preserves the original in-memory incident/matrix/resource/shelter pages, visibly labelled as demos. Role-specific logistics dashboards always use backend records.
6. On staging, use separate coordinator, provider and shelter-manager accounts to create stock, reserve it for real test incidents/requests/shelters, fulfil/release amounts, verify after reload, and attempt forbidden writes with other accounts. Confirm totals against existing production data before rollout.

### Reproducing verification

- Frontend: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`.
- Local SQL: `npm ci --prefix supabase/tests`, then `npm test --prefix supabase/tests`. PGlite skips only the inherited extension-creation declaration; core UUID generation is available.
- Real concurrency: install PostgreSQL binaries and Node `pg` separately, set `PG_QA_BIN` to the binaries directory, `PG_QA_DIR` to an isolated writable QA directory, and optionally `PG_MODULE` to the pg module URL. Run `node scripts/session25-postgres.mjs`. It creates a fresh localhost-only cluster on port 55425 and stops it afterward. It never accepts a remote database URL. Cluster files stay in the QA directory for inspection. This session used PostgreSQL 18.6 binaries from the external QA package `embedded-postgres@18.6.0-beta.19` and `pg@8.16.3`; neither is an application dependency.
- Browser: separately installed Playwright/Chromium, optionally `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_BROWSERS_PATH`. Start Vite on port 5189 with fake URL `https://session25-test.supabase.co` and a fake public key, then run `node scripts/session25-browser.mjs`. The script intercepts this URL. Deployment builds were checked to exclude QA configuration values.

## Remaining boundaries

- No hosted Supabase credentials were supplied or used. Hosted persistence, RLS/JWT behavior and migration deployment still require staging verification.
- Dashboard overview totals, map layers, header search/notification counts and other unchanged modules retain their labelled demonstration stores. They are not silently mixed into live logistics records.
- “Requests” means existing incident/help assistance records for coordinators and actual allocation reservations for providers. No separate stock-order intake or purchasing workflow was invented.
- Updates refresh after successful writes or via Refresh; there is no realtime subscription, GPS tracking, SMS, email or push integration in this session.
- Fulfilment is an authorized user's recorded quantity, not independently verified delivery. Shelter availability is recorded capacity, not a bed reservation or placement guarantee.
- History starts when these operations are deployed. Existing allocations remain visible, but unrecorded historical fulfilment is not invented.

No real emergency dispatch or external delivery service has been contacted.
