# Session 24 — rescue teams, volunteers and assignments

Implemented in a copy of the verified Session 23 source, preserving its incident reporting, public-help integration, design system, Auth REST session, membership routing and database services. No new frontend dependencies.

## Delivered

- `/dashboard/rescue_team`: database-backed team profile, approval status, leader/member names, specializations, operating area, availability, current tasks, history and completed-activity count. Active approved team members can respond to their team's tasks; only the active rescue leader can edit the team profile. Profile controls are collapsed initially to keep field tasks prominent on mobile.
- `/dashboard/volunteer`: self-only profile, skills, service area, availability, current tasks, history and completed activities. Approved registration skills/service area initialize profiles; availability starts off-duty and requires explicit opt-in.
- `/assignments`: shared role-protected workspace for coordinators, rescue teams, volunteers and assigned field team members. Coordinators see scoped responder profiles, approve/suspend rescue teams, search and page through incidents/help requests, choose eligible responders, provide priority/instructions, offer tasks and monitor responses.
- `/response-matrix`: quick-view details embed the same assignment workspace. Task changes refresh the parent record's timestamp and controls. The older team/volunteer pickers now direct users to the shared offer/cancel workflow; resource, shelter, priority and incident workflow controls are retained.
- Assignment cards show reference, priority, location/coordinates, instructions, responder, status, progress, timestamps and history. Field controls are at least 48 px on mobile. No new navigation system was introduced; the existing sidebar/mobile navigation and route guards include the assignment route.
- Workflow: **Offered → Accepted → In progress → Completed**, with **Declined** from Offered and coordinator **Cancelled** from any active state. Decline, cancel and completion require a reason/outcome. Coordinators can revise instructions/priority and confirm completion of an in-progress task, but cannot accept on behalf of a responder.
- Every task change records actor, timestamp, status, instructions, priority, version and note. Terminal tasks remain in history. Completing a task does not automatically resolve the incident or mark a public help request fulfilled.

## Database and security

Two migrations were added, in this order:

1. `supabase/migrations/202611100003_responder_assignments.sql`
2. `supabase/migrations/202611100004_assignment_queries_and_matrix.sql`

They add `volunteer_profiles`, `operational_assignments`, `assignment_history`, team verification/availability fields, protected profile/roster queries, assignment RPCs and matrix integration. New tables have RLS enabled and no direct browser mutation grants. Access is through scoped functions with fixed search paths and explicit identity/role checks. Internal helper execution is revoked from browser roles.

Task creation checks the real incident/request community, approved active membership, team approval, responder availability and existing tasks. A team requires an active verified rescue member. One active task per rescue team or volunteer is enforced with unique database indexes. Target and responder row locks serialize conflicting operations. Stable submission IDs make confirmed retries idempotent; version checks reject stale task updates. Profile availability updates lock the same identity rows as assignment offers.

Coordinator matrix changes and task offers run in the same transaction as status/resources. If any operation fails, all changes roll back. Removing a responder through the compatibility RPC cancels its active task and retains history. Task projections supersede historical association fields, so completed/declined/cancelled tasks are not displayed as active responder assignments. Suspended accounts and suspended teams cannot act on tasks; unrelated users and other communities cannot read or modify them.

Existing association-only records are **not** converted into accepted tasks. They remain stored and visible in the matrix until explicitly offered/reviewed. Earlier acceptance, instructions and completion history cannot be reconstructed. Existing rescue teams are marked approved only where an approved rescue registration application matches the leader and community; other teams require a coordinator review. New teams also require explicit team approval before offers.

## Source changes

Created:

- `src/lib/assignmentsBackend.ts`
- `src/lib/assignmentsBackend.test.ts`
- `src/components/assignments/AssignmentWorkspace.tsx`
- `src/components/assignments/AssignmentWorkspace.test.tsx`
- `src/styles/assignments.css`
- Both migrations listed above
- `supabase/tests/session24.mjs`
- `scripts/session24-browser.mjs`
- `SESSION24-REPORT.md`

Modified:

- `src/App.tsx`
- `src/layout/navigation.ts`
- `src/pages/RoleDashboardPage.tsx`
- `src/components/matrix/LiveResponseMatrix.tsx`
- `supabase/tests/package.json`
- `supabase/tests/session23.mjs` — explicitly tests its original eight-migration baseline; Session 24's separate harness validates all ten migrations and the integrated behavior.
- `README.md`

`verification/changed-files.json` contains the exact source comparison with Session 23. Generated build, test results and screenshots are included separately. No source files were removed.

## Actual verification

- `npm run typecheck`: passed.
- `npm test -- --maxWorkers=1 --testTimeout=15000`: **89 tests passed across 14 files**. Ten new tests cover safe task actions, completion/decline/cancel reasons, JWT/version payloads, pagination/network errors, profile normalization, duplicate-click protection, conflict feedback and terminal controls. Existing routing/auth/public-help/incident tests remain included.
- `npm run build`: passed. The existing nonfatal main-bundle warning above 500 kB remains.
- `npm test --prefix supabase/tests`: passed for the eight-migration Session 23 baseline and all ten Session 24 migrations in local PGlite/PostgreSQL. The final Session 24 SQL harness was rerun after integration refinements.
- SQL checks execute real local transactions and roles: unapproved team rejection, coordinator-only approval, off-duty and unverified responder rejection, idempotent offers, duplicate/overlapping task rejection, self-only profile updates, foreign-task and cross-community denial, direct-write/history-forgery denial, acceptance/start/completion/decline history, stale-version rejection, completed counts, suspension, coordinator cancellation/completion, help-linked tasks, matrix reoffers and atomic rollback when inventory fails.
- Playwright, **390×900** and **1440×900**, for rescue, volunteer and coordinator roles: rendered without page horizontal overflow; profile/availability save, accept/start/complete/history, coordinator offers and embedded matrix assignment refresh. Screenshots and results are in `verification/`. Auth/REST were mocked. A test locator initially matched both an instruction paragraph and editable text; the locator was corrected and the checks rerun.

The database harness is disposable local PGlite with Auth/Storage schema test doubles. It skips only the inherited `CREATE EXTENSION pgcrypto` declaration because core UUID generation is available locally. This is not a hosted Supabase test, and the browser mocks do not verify deployment, network concurrency or real dispatch.

## Setup still required

1. Back up and use a staging copy of the existing Session 23 Supabase project. Apply the two migrations above after its eight migrations. **No migrations were applied to a hosted project in this session.**
2. Retain `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the public project key. There are no new environment variables, API keys, Edge Functions or frontend packages. Never use an admin/service-role key in Vite. Session 23's `VITE_OPERATIONAL_MODE=demo` affects its incident/matrix demonstration views; the new responder dashboards always use protected backend records.
3. Coordinators review team approval at `/assignments`. Ensure actual team leaders and `team_members` links are correct. Rescue leaders and volunteers set their availability to Available before receiving offers. Registration approval alone does not claim on-duty availability.
4. Create an offer for an actual incident or help request. With a separate eligible responder account, accept, start and complete it; reload and verify history. Try another user, community, unverified member and suspended account. Confirm simultaneous offer attempts cannot double-book a responder and stale updates fail safely. These hosted checks remain required.

Reproduce SQL tests with `npm ci --prefix supabase/tests` and `npm test --prefix supabase/tests`. Browser checks use separately installed Playwright/Chromium: set `PLAYWRIGHT_MODULE` to its module URL if not locally installed, set `PLAYWRIGHT_BROWSERS_PATH` if needed, and start Vite on port 5188 with test URL `https://session24-test.supabase.co` and a fake public key. The script intercepts that URL. Production build artifacts were checked to exclude these QA values.

## Limits

- No real Supabase credentials were provided or used. Hosted database persistence, Auth/REST integration and deployment remain unverified; local SQL and mocked browser tests passed.
- Tasks refresh explicitly after changes or with Refresh assignments. No realtime subscription, email, SMS, push notification or external dispatch integration is claimed.
- Coordinator dashboard summaries, standalone volunteer management, map and other unchanged modules retain their labelled demo stores. Live responder data is available through the new dashboards, `/assignments` and matrix task controls.
- Availability is a responder/team preference plus active-task eligibility, not GPS presence or a scheduling engine. The one-active-task limit is intentional. Team roster membership and leadership are displayed from existing trusted records; this session does not add arbitrary self-enrolment or leadership reassignment.
- Existing association-only records need coordinator review and explicit offers. Task history begins with actual task creation; no fictional acceptance/completion events were inserted.
- Backend scope follows the verified membership, not the header's demonstration community selector. The shared header's search and notification counts still refer to demo modules and are identified as such on the live pages.
- An ambiguous offer failure keeps its UUID/payload for retry. Check the assignment list before creating a different offer after a full reload. There is no offline outbox.

An assignment or completion record does **not** confirm that emergency services were contacted or dispatched.
