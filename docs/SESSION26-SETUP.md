# Session 26 setup and backend contract

## Deploy in order

1. Back up the target database and apply existing migrations through `202611100006_inventory_shelter_queries.sql`.
2. Review and apply `202611110001_alerts_notifications.sql`, then `202611110002_operational_notifications.sql`. With an already linked Supabase CLI project, inspect `supabase migration list` before running `supabase db push`. Alternatively execute each complete file in the SQL editor, in order. These files have **not** been applied to a hosted project during this task.
3. Keep the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public publishable or legacy anon key). Leave `VITE_OPERATIONAL_MODE` empty for database mode; `demo` retains the demonstration alert screen and bell. Restart Vite after changes. Never put a secret/service-role key in frontend variables. No new environment variables are needed.
4. Migration 001 adds `emergency_alerts` and `user_notifications` to `supabase_realtime` if that publication exists. Confirm both under Database → Publications. A self-hosted installation without this publication needs administrator configuration of logical replication and Realtime. Local tests verify publication membership, not a hosted Realtime service.
5. Verify with separate coordinator/member/applicant accounts in your project: draft isolation, cross-community isolation, publishing/editing/closing/expiry, acknowledgement invalidation, owned notifications, read-state persistence, reconnect and token refresh. Suspend a member and verify further reads/updates are denied. Use two browsers to verify actual delivery.

## Optional expiry sweep

Queries derive `effective_status = expired` whenever a published alert expires. Such alerts cannot be acknowledged or renewed as published. The frontend refetches every minute and on window focus, including when Realtime is unavailable.

To persist expiry and create expiration notifications automatically, configure a trusted scheduler. If Supabase Cron (`pg_cron`) is enabled, an administrator can schedule:

```sql
select cron.schedule(
  'expire-community-alerts', '* * * * *',
  'select public.expire_emergency_alerts();'
);
```

Check for an existing job before scheduling. The function is executable only by `service_role` and the database owner. No service-role key is needed in the browser. No scheduler was installed during development.

## Tables and authorization

- `emergency_alerts`: organization/community scope, title, description, category, five severities, affected-area text, optional bounded coordinate pair, authority, creator, timestamps, status and integer version. RPC writes require an active verified coordinator. UUID advisory locking serializes creation/edits; stale writes fail. Published alerts cannot become drafts; closed/expired alerts cannot republish.
- `alert_history`: immutable version snapshots, actor and timestamp; no browser table access. No history-management UI was added.
- `alert_acknowledgements`: current user, alert and version read. Edits require a fresh acknowledgement. Reading does not confirm assistance or dispatch.
- `user_notifications`: owner, scope, category, sanitized title/body, server-chosen navigation, unique event key, timestamp and `read_at`. Operational notices require current active membership and ownership. Registration decisions remain readable by their applicant without operational membership. Browsers cannot insert/delete or arbitrarily update notifications. Mark-read RPC rechecks ownership.
- `operational_messages`: private coordinator direct messages. Both participants must be active approved members of the same community; at least one must be a coordinator. UUID retries are idempotent. Only participants can read bodies. Bodies are not included in notification payloads. The existing `/messages` chat remains a separate demonstration.

Only RLS-readable alerts and sanitized owned notifications are published through Realtime. The official Supabase client uses the existing access token without persisting another Auth session. Token changes tear down the old subscription and create a new one; cleanup ignores late callbacks. A subscribed transport is not an external delivery guarantee. Minute/focus refetch covers missed events, expiry and permission changes.

## Transactional notification producers

- Assignment history: coordinators and the relevant volunteer/rescue-team members, including offer/accept/progress/completion.
- Incident inserts/meaningful updates: coordinators, reporter and assigned responders.
- Help-request inserts/stage/team updates: coordinators, authenticated owner where available and assigned team. Anonymous reporters retain their private tracking links; no anonymous inbox is invented. No tracking tokens/contact details enter notification payloads.
- Allocation/release/fulfilment history: coordinators and owning provider.
- Shelter history: coordinators and assigned manager.
- Alert publish/update/close/expire: active approved community members. Drafts create no notifications.
- Private message RPC: recipient, in the message transaction.
- Registration approval/rejection: applicant, also visible on `/application-status` before operational access.

These are mandatory operational inbox records. Existing demo/browser preferences do not suppress them; Account and Settings copy explains the boundary. Historical actions are not backfilled. All fixtures are isolated tests, not migration seeds.

## Routes and limitations

- `/alerts` and `/alerts?alert=<uuid>`: permitted list/detail, filters, coordinator editor and acknowledgement.
- `/notifications` and `/notifications?message=<uuid>`: private inbox, read/unread, filters/pagination, direct messages and related-record navigation.
- `/report-incident?incident=<uuid>` and `/response-matrix?incident=<uuid>` open incident details; `/response-matrix?help=<uuid>` opens help details.
- Legacy dashboard/map/search/community-selector/chat data remains demonstration data where previously marked. Backend pages use verified membership scope, not the header's demo community selector. The demo chat count is not displayed as a live count.
- Affected-area text and point coordinates are supported; no geographic polygon editor or anonymous alert feed was added.
- Email, SMS, push and emergency dispatch are separate services. This session configures and claims none of them. Existing public-help external hooks are preserved.

## Reproduce checks

```sh
npm ci
npm run typecheck
npm test -- --maxWorkers=1 --testTimeout=15000
npm run build
npm ci --prefix supabase/tests
npm test --prefix supabase/tests
```

`supabase/tests/session26.mjs` applies all 14 migrations in disposable PGlite with Auth/Storage test schemas. Older suites remain pinned to their original migration boundaries. `scripts/session26-postgres.mjs` starts a fresh local PostgreSQL cluster (never a remote URL), verifies publication membership and tests actual lock contention. Set `PG_MODULE` to the installed `pg` module, `PG_QA_BIN` to PostgreSQL binaries and `PG_QA_DIR` to a disposable directory. It stops its server on completion.

`scripts/session26-browser.mjs` uses Playwright REST/WebSocket fixtures. Start Vite on `127.0.0.1:5190` with `VITE_SUPABASE_URL=https://session26-test.supabase.co` and a fake public key only in that test process. Set `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_BROWSERS_PATH` for your QA installation. Tests cover 390px/1440px views, not hosted delivery. Never deploy a build made with fixture variables.

Official reference: [Supabase Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) documents RLS-filtered subscriptions, JWT authorization and publication configuration used here.
