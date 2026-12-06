# Session 28 completion report

## Implemented

Continued the Session 27 React/TypeScript application in work/session28/cdarm. Existing layout, styles, authentication, operational workflows and explicit demonstration mode remain intact. No packages were added and no existing source files were removed.

The existing /messages route now shows database conversations in backend mode. Approved supported roles can open it, while the database independently restricts every conversation to its current members. The previous demonstration chat is retained in demo mode.

- Persistent private direct conversations involving a coordinator; coordinator-created groups with up to 50 approved community members.
- Creator-controlled group membership, immediate server-side removal checks and full-history disclosure when adding members. Coordinators cannot read conversations they do not belong to.
- Existing operational_messages records preserved and linked into conversations. The Notifications composer uses the same persistent history through its compatible service entry point.
- Database-authenticated sender identity, database timestamps, stable message IDs for safe retries, 20-conversation pagination and 50-message cursor history.
- Read cursors, read receipts, explicit mark-displayed-read control, unread conversation badges and navigation counts. Reading conversation messages also marks corresponding message notifications read.
- Conversation search, sender identification, loading/error/success feedback, connection/reconnect state and mobile list/thread navigation. Incoming refreshes preserve the draft; membership management remains expanded after updates.
- One shared Supabase Realtime channel for owned notifications/signals and authorized community alerts. Private signals cause fresh authorized reads for messages, assignments, incidents, resource allocations, shelters, alerts and notification views. Signals contain no message body or operational coordinates.
- INSERT/UPDATE subscriptions only, 200 ms coalescing, refresh on rejoin, 60-second/focus fallback, identity-scoped query results and channel cleanup on logout/unmount/token or scope replacement.

## Database and setup

New migration: supabase/migrations/202611120001_conversations_realtime.sql. It adds conversations, conversation_members and user_update_signals, extends the existing operational_messages table, preserves older records, adds RLS and authorized RPCs, and extends the Realtime publication when present. No demo or fake production records are inserted by the migration.

Apply it after Session 27 and verify the publication includes emergency_alerts, user_notifications and user_update_signals. No hosted migration was applied. Reuse the existing Supabase public URL/key configuration and backend mode; there are no new required environment variables. No service-role key is used in frontend code.

See docs/SESSION28-MESSAGING-SETUP.md for the access model, deployment instructions, official Supabase references, test commands and staging checklist.

## Actual test results

- npm run typecheck: passed.
- npm test -- --maxWorkers=1 --testTimeout=15000: 126 passed across 22 files, zero failures. After adding a focused shared-query refresh/abort test, that additional file was run separately and passed (127 total passing tests across the two runs).
- npm run build: passed. The existing large main-chunk warning remains nonfatal.
- npm test --prefix supabase/tests: Session 23–28 SQL regression suites passed. The final Session 28 migration was rerun separately after tightening its private access-helper signature.
- Isolated PGlite: all 16 migrations applied; verified preservation of pre-migration messages, membership/RLS, authenticated sender identity, anonymous/nonmember/cross-community denial, suspended and removed users, group authority, idempotent retries, read receipts, pagination/search, legacy API compatibility and per-user signals for requested operational categories.
- Real local PostgreSQL 18.6 with Auth/Storage test schemas: all 16 migrations applied; two connections verified membership removal versus concurrent send (send denied, no message persisted), concurrent retry deduplication (one message), and existing inventory/shelter/alert/map transaction checks. Publication membership was checked. This was a disposable local database, not hosted Supabase.
- Playwright Chromium: four coordinator/volunteer scenarios at 390px and 1440px passed. Verified conversation creation, search, sends, explicit reads, incoming change delivery to the real Supabase SDK and UI, preservation of draft text, group controls, denial clearing history, reconnect, one WebSocket connection per scenario, logout cleanup, no page errors and no horizontal overflow. Browser screenshots were inspected.
- Browser REST and WebSocket servers were mocked. The actual Supabase SDK processed join/change/reconnect/leave messages, but hosted end-to-end delivery was not verified.

Existing navigation tests were updated to reflect intentional member access to Messages. The account test now isolates background conversation-count requests from profile requests. Verification logs, JSON and screenshots are included under verification/.

## Limitations

Hosted Supabase credentials and a running hosted Realtime service were unavailable. Deployment, real two-account delivery and hosted RLS/Realtime behavior must be verified before production use; no real connected deployment is claimed.

Adding/re-adding a group member grants access to existing history. Removed members cannot retrieve new data but previously viewed information cannot be retracted. Groups are managed by their active coordinator creator; administrative ownership transfer is not added. Membership suspension is enforced by the database even before the client reloads its account state.

Read receipts record an explicit application action, not guaranteed human attention. Attachments, typing/presence, offline queues and message edits/deletion are outside this session. No SMS, email, push delivery, end-to-end encryption or emergency dispatch is claimed. Existing demonstration functionality remains clearly separated.

## Files changed

### Created

- `SESSION28-REPORT.md`
- `docs/SESSION28-MESSAGING-SETUP.md`
- `scripts/session28-browser.mjs`
- `scripts/session28-postgres.mjs`
- `src/components/comms/LiveMessages.tsx`
- `src/components/comms/liveMessages.css`
- `src/components/logistics/useLogisticsQuery.test.tsx`
- `src/lib/messagingBackend.test.ts`
- `src/lib/messagingBackend.ts`
- `src/lib/operationalUpdates.test.tsx`
- `src/lib/operationalUpdates.ts`
- `supabase/migrations/202611120001_conversations_realtime.sql`
- `supabase/tests/session28.mjs`

### Modified

- `README.md`
- `src/App.roleRouting.test.tsx`
- `src/components/assignments/AssignmentWorkspace.tsx`
- `src/components/logistics/useLogisticsQuery.ts`
- `src/components/matrix/LiveResponseMatrix.tsx`
- `src/components/teammember/TeamMemberDashboard.test.tsx`
- `src/layout/NavList.tsx`
- `src/layout/NotificationContext.tsx`
- `src/layout/navigation.ts`
- `src/lib/alertBackend.ts`
- `src/lib/alertRealtime.test.ts`
- `src/lib/alertRealtime.ts`
- `src/lib/teamMember.test.ts`
- `src/pages/MessagesPage.tsx`
- `src/pages/NotificationsPage.tsx`
- `supabase/tests/package.json`
- `supabase/tests/session27.mjs`

Generated dist/ and verification/ files are included separately.
