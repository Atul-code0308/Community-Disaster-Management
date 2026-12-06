# Session 28: messaging and operational Realtime

## Deployment

Apply `supabase/migrations/202611120001_conversations_realtime.sql` after the Session 27 migration. Review the target with `supabase migration list`, then apply pending migrations with `supabase db push`, or run the complete SQL file in the Supabase SQL editor. Back up existing data first. This task did not apply migrations to a hosted project.

No new packages, environment variables, provider keys or external messaging services are required. Retain `VITE_SUPABASE_URL`, the existing public/publishable `VITE_SUPABASE_ANON_KEY`, and backend operational mode. Never put a service-role key in the browser. `VITE_OPERATIONAL_MODE=demo` retains the previous explicitly labeled demonstration chat.

The migration adds `user_update_signals` to the existing `supabase_realtime` publication if it exists. Hosted Supabase normally provides this publication. Verify it contains `emergency_alerts`, `user_notifications` and `user_update_signals`. If it was absent during migration, enable these three tables through the Supabase publication settings. Do not publish conversation members, message bodies or raw private incident/help tables for this implementation.

## Data and access

- `conversations` stores organization/community, direct/group type, title, creator and timestamps. Direct pairs have a unique community-scoped key, so retrying creation opens the existing pair.
- `conversation_members` stores membership, removal time and a monotonic read cursor. RLS and RPCs require both current conversation membership and active verified community membership. A coordinator who is not a member cannot read a private conversation.
- The existing `operational_messages` table remains the persistent message store. Existing IDs, bodies, timestamps and notification deep links are preserved. The migration groups old direct messages into two-person conversations and adds an ordered identity sequence. No sample conversations are inserted.
- Sender identity comes only from `auth.uid()`. Message time is assigned by the database. Sending is append-only through an authorized RPC; ordinary users cannot write tables directly or impersonate senders.
- Direct conversations must involve an active coordinator when created. Only active coordinators create groups. Only the group's creator, while still an active coordinator and member, can add/remove members. Groups have at most 50 members including their creator. No cross-community recipients are accepted.
- Adding or re-adding a member grants access to the full conversation history; the UI discloses this. Removing someone revokes future database reads and writes, but cannot retract information they already saw. There is no coordinator-wide inbox or hidden membership bypass.
- Sending, membership edits and read-cursor changes lock the conversation row. Message UUIDs deduplicate retries. A send that waits behind a committed membership removal is rejected. New sends receive sequence numbers under the same lock, so marking displayed messages read cannot mark a concurrent later message read.

The public service RPCs are `create_conversation`, `set_conversation_member`, `send_conversation_message`, `list_conversations`, `conversation_history` and `read_conversation`. The previous `send_operational_message` entry point now uses the same conversations and message table; the Notifications composer and historical message links remain functional.

Conversation lists use 20-record pages and literal search over titles/member display names. History uses 50-message cursor pages. The UI offers Older/Latest controls and an explicit “Mark displayed messages read” action. Read receipts mean this application action, not proof that a person understood or acted on a message. Marking a notification read alone does not mark conversation messages read.

## Realtime architecture

The existing notification provider owns one Supabase client/channel per mounted authenticated application. It subscribes to INSERT/UPDATE events for the user's own notifications and update signal, plus community-filtered alerts. Server RLS is the authorization boundary; client filters are not permission checks. DELETE events are deliberately excluded.

`user_update_signals` contains only an owner UUID, random revision and timestamp. Existing transactional notification producers for assignments, incident/help updates, resource allocation, shelters and alerts now also update the owner's signal. Conversation sends, read changes and membership edits update signals for affected users. Account-membership changes also signal the affected account. Private bodies and operational coordinates are fetched only by existing authorized queries after invalidation.

Signals coalesce over 200 ms. Shared invalidation refreshes mounted logistics queries (including messages, resources, shelters, alerts and the database map), assignment workspaces and response lists. Reconnect also refreshes records. A 60-second fallback and window-focus refresh cover missed events; this is not an offline delivery guarantee. Open response edit dialogs retain their existing optimistic-version protection rather than silently replacing user edits.

Unmount/logout removes the channel and disconnects the client. Token/community changes dispose the old subscription and establish an authenticated replacement. UI data is keyed by identity, token, scope and query parameters; previous results are hidden during replacement requests or errors. The conversation draft stays intact during ordinary incoming-message refreshes.

For large deployments, assess notification fan-out and Realtime quotas. This implementation uses Postgres Changes, not a custom Broadcast service or an end-to-end encrypted messenger. Database access controls protect stored messages; no end-to-end encryption is claimed.

Official references consulted:

- [Supabase Postgres Changes: publications, RLS and DELETE limitations](https://supabase.com/docs/guides/realtime/postgres-changes)
- [Supabase Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)

## Verification and remaining deployment checks

`npm run typecheck`, `npm test` and `npm run build` validate the frontend. `npm test --prefix supabase/tests` runs isolated SQL suites. `scripts/session28-postgres.mjs` runs real multi-connection PostgreSQL checks in a disposable local cluster; its `PG_MODULE`, `PG_QA_BIN` and `PG_QA_DIR` inputs must refer to local testing tools. It never accepts a production database URL.

`scripts/session28-browser.mjs` uses Playwright Chromium and a development server at port 5193 configured with the fake QA host `https://session28-test.supabase.co`. Set `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_BROWSERS_PATH` when using separately installed QA tools. The script intercepts REST and WebSocket traffic and exercises the actual Supabase SDK's join/change/reconnect/leave protocol. This verifies client behavior, not hosted delivery.

Before production use, deploy to staging and test with separate real coordinator/member accounts: create a conversation, send across browsers, verify timestamps/persistence after reload, mark read, remove a group member, attempt direct RPC and subscription access as that removed user, and suspend an account. Verify assignment, incident, alert, resource and shelter changes refresh authorized views. Disconnect/reconnect networking and rotate/refresh authentication; verify cleanup on logout. Confirm publication configuration and hosted Realtime logs.

Hosted Supabase credentials and a running hosted Realtime service were not available for this task. Hosted end-to-end delivery remains unverified. Attachments, presence/typing, offline queues and message editing/deletion are not added by Session 28. Existing demo attachments remain demonstration-only. Email, SMS and push delivery are not configured or claimed.
