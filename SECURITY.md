# Database security and authorization (Session 18)

## Existing application roles

The shipped UI currently defines exactly two roles in `src/lib/roles.ts`: `coordinator` and `team_member`. The account menu's “View as” control stores a role and member ID in `sessionStorage`; neither value is an identity credential. The entire app is currently demo/in-memory and has no Supabase client or schema. Treat every UI role check and selected community/member as display-only until replaced with authenticated backend data.

The migration adds database roles `coordinator`, `team_member`, `volunteer`, `shelter_manager`, `resource_provider`, and `requester` because the requested workflows need separate authority. Existing `team_member` stays distinct. `volunteer` and `requester` are additional backend roles, not roles currently exposed in the UI. Memberships are assigned by trusted provisioning/review, never by the browser. No user can insert/update/delete memberships through the authenticated API. A coordinator verification decision can create a verified membership through `review_verification`; a coordinator cannot approve their own application.

## Trusted backend model

Apply `supabase/migrations/202611060001_security_roles_rls.sql` to a fresh Supabase project or adapt it carefully to the production schema. Identity comes from `auth.uid()`. Authorization helpers run as a locked-down database owner with an empty `search_path`; only safe boolean helpers are executable by authenticated users. The service role bypasses RLS by design and must remain server-side. Never place its key in Vite variables, browser bundles, or client logs. Keep `VITE_*` values limited to the publishable/anon key and project URL. The frontend must stop treating sessionStorage role/member values as authorization before connecting to live data.

The database intentionally gives authenticated users no general access to records across tenants. Scope comes from verified `memberships` and `team_members`. Coordinator authority is community-scoped. Team members see only assigned team incidents/requests. Shelter managers see only shelters with their user ID as manager. Resource providers see and maintain only their own inventory within an authorized organization/community. Applicants see their own applications/documents, and reviewing coordinators see documents for other applicants in their community. Precise locations, phone numbers, emergency contacts, descriptions and verification files are not available to anon.

## Policies installed

Every table created by the migration has RLS enabled, with explicit SELECT, INSERT, UPDATE and DELETE policies:

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| organizations | verified organization member | denied | denied | denied |
| communities | verified community member | denied | denied | denied |
| profiles | self | self | self (profile/contact/preferences only; no role field) | denied |
| memberships | self or scoped coordinator | denied | denied | denied |
| teams | verified community member | coordinator | coordinator | coordinator |
| team_members | self or coordinator | coordinator | coordinator | coordinator |
| incidents | reporter, assigned team, or coordinator | authenticated reporter with membership | coordinator; assigned team can progress field status only | coordinator |
| help_requests | requester, assigned team, or coordinator | authenticated requester with membership | coordinator; assigned team can progress stage only | coordinator |
| shelters | authorized manager or coordinator | coordinator | authorized manager status/occupancy or coordinator | coordinator |
| resource_inventory | provider owner or coordinator | provider owner | provider owner or coordinator | provider owner or coordinator |
| verification_applications | applicant or coordinator | applicant, undecided | different scoped coordinator, decision fields | applicant while pending |
| verification_documents | applicant or reviewing coordinator | applicant's application | denied | applicant |
| audit_log | scoped coordinator | denied | denied | denied |
| incident_notes | incident reporter/assigned team/coordinator | author on accessible incident | denied | author |
| incident_assignments | coordinator or assigned team | coordinator | denied | coordinator |

`storage.objects` in the private `verification-documents` bucket also has explicit SELECT, INSERT, UPDATE (denied), and DELETE policies. Only the applicant and a different authorized coordinator can read files.

The migration revokes `anon` table access entirely. `security definer` functions use fixed `search_path`; `review_verification` is the atomic privileged workflow for a review and membership grant. Audit triggers capture membership, incident, help request, shelter, inventory, and verification changes with `auth.uid()` as actor. Audit records are append-only from client roles.

## Verification steps

Run against a non-production Supabase project with seeded users in two organizations and at least two communities. Set a distinct JWT per session; do not test all requests as the SQL editor/service role because those bypass RLS.

1. **Cross-user record access:** as requester A, SELECT another requester's `help_requests` and incidents; expect zero rows. As a team member, query a request assigned to another team; expect zero rows. Update/delete it; expect zero affected rows or permission denied.
2. **Cross-organization access:** as an org A member, SELECT org B communities, teams, incidents, shelters and inventory; expect zero rows. Attempt writes using org B identifiers; expect RLS denial.
3. **Unauthorized role changes:** attempt INSERT/UPDATE/DELETE on `memberships`, update any profile role field (none exists), and attempt to change a membership through profile metadata; expect denial/no such writable role field. Only trusted provisioning or `review_verification` may grant memberships.
4. **Unauthorized incident updates:** as an unassigned team member, update an incident; expect no rows. As the assigned member, attempt `resolved`, `verified`, team reassignment, severity, location, or ownership changes; expect trigger rejection. Attempt legal field progression (team_assigned → responding → on_site → assistance_provided); expect success. As a coordinator outside the incident community, expect denial.
5. **Unauthorized document access:** as another applicant and as an unrelated coordinator, SELECT document metadata and download the object; expect no rows/403. Applicant and a different same-community coordinator should succeed.
6. **Anonymous access:** with the anon key and no JWT, SELECT every private table and list/download the verification bucket; expect permission denied/empty. Verify help request creation flow separately if the product intentionally permits unauthenticated submission; this migration deliberately does not permit anonymous listing or authenticated API access to private request content.
7. **Self-approval:** submit an application as user A, then call `review_verification` as A or as an unscoped coordinator; expect SQLSTATE 42501. A different same-community coordinator can approve and membership grant/audit should commit together.
8. **Audit integrity:** authenticated users cannot INSERT/UPDATE/DELETE audit rows. Perform a permitted sensitive change and verify the audit event actor matches the JWT subject and before/after payload is present.

## Live Supabase checks still required

- Confirm production table names/columns, Supabase/Postgres version, extensions, grants, and whether migrations are managed by Supabase CLI. The archive has no database schema, so this is a new canonical schema, not an alteration reconciled against production tables.
- Confirm role provisioning and community/organization onboarding. The migration deliberately denies client membership creation; provision first coordinators through a trusted operator/seed process.
- Confirm actual authentication/session flows and replace `RoleContext`'s demo switch with a server-derived role query. Do not connect this demo UI to sensitive live data until that work is complete.
- Decide whether request submission must support anonymous residents. If so, use a rate-limited Edge Function or constrained `SECURITY DEFINER` intake function that derives/assigns tenant scope server-side, returns an opaque receipt, and never grants anon SELECT.
- Review whether responders should see exact request locations and which coordinators may access emergency contacts; current policy grants access to the assigned team and the community coordinator.
- Configure private storage retention, signed URL expiry, malware/content scanning, backups, and MFA for coordinators in project settings.
- Verify the service-role key is absent from frontend build artifacts, deployment variables, logs, and source control. The archive contains no Supabase credentials or client, so none were found to expose.

## Checks

This archive supplies npm `typecheck`, `build`, `test`, and `scripts/check-analytics.ts`. The SQL migration is not applied to a live database here; the verification cases above need execution against a seeded Supabase staging project. Run `npm ci`, then `npm run typecheck`, `npm run build`, `npm test`, and `npx tsx scripts/check-analytics.ts` from the project directory.

## Session 19 authentication boundary

`src/layout/AuthContext.tsx` restores and refreshes a Supabase Auth session, then reads `memberships` using the user's access token. Only confirmed email plus a verified, active membership in the known operational-role allow-list opens the operational shell. Empty membership yields pending; suspended memberships yield suspended; unsupported roles and membership lookup failures are denied. `/request-help` is outside the authenticated shell, and its public view hides request history.

The public client uses only the Supabase URL and anon/publishable key. Local session state is persisted in browser storage, as with the default Supabase JS storage strategy; keep a strong content security policy and prevent script injection. The Supabase session is still validated by refreshing and by the RLS-protected membership query. No service-role credential is present. The app's simulated operational data has not been wired to Supabase, so login is an authentication gate only; it does not make the demo stores production-safe or dispatch emergency requests.

The Session 19 migration adds `memberships.account_status` (`active`/`suspended`) and updates the trusted membership helper so a suspended role does not authorize protected RLS rows. A pending user is represented by having no approved membership. Suspension and membership provisioning require a trusted operator; client grants do not permit those changes.

## Session 20 registration boundary

Registration applications are submitted through `supabase/functions/register-application`, not direct browser writes. The function creates an email-confirmation Auth account, an application, append-only initial history and private document objects using its server-side `APP_SUPABASE_ADMIN_KEY`. This key must never be placed in any `VITE_*` variable or browser bundle. Public roles are limited to coordinator team, rescue team, volunteer, shelter manager, resource provider and field team member; public coordinator registration is rejected. A submitted application does not create membership. Only `review_account_application` can approve a scoped application and grant its requested role; the reviewer must be another authorized coordinator, coordinator-team responsibilities must be explicitly allowed, and resource, shelter and team scopes are checked by the backend.

Migrations 003–004 create the registration role types, status/history model, no-client-write application policies, private document policy, public approved/open registration-options RPC, rate limiting, review function and trusted initial-coordinator bootstrap. `supabase/REGISTRATION_VERIFICATION.md` lists policies/workflow assumptions and staging verification. The archive has no live Supabase project; actual RLS, storage, email, duplicate-email, and approval behavior still require staging execution.

## Session 21 role routing and account profile

The only accepted dashboards are coordinator, coordinator team, rescue team, volunteer, shelter manager, resource provider and field team member. The role comes from the authenticated RLS-protected membership record; `RoleContext` no longer converts unknown roles to coordinator. Root and login routes send approved users to their own destination. `/dashboard/:role` checks the requested target against the server-derived role. Pending/rejected applicants are sent to their own application status; suspended and unsupported roles are denied. Session restoration refreshes expired tokens before re-reading membership. Logout clears the browser session and route protection returns the user to login.

Migration `202611060005_account_profile.sql` adds self-profile phone, emergency-contact and notification preference fields. Existing profile RLS policies limit reads and writes to the authenticated account. The account page also reads organization/community/team labels from trusted membership scope, supports profile save, password reset and logout. Emergency contact UI is shown to rescue, volunteer, shelter and resource-provider accounts and on the public resident help interface; it is omitted for coordinator and coordinator-team dashboards. The public help notice clarifies that the demo does not collect or send resident contacts.

Only coordinator and field-team dashboard UIs already existed and both still show demo data. Other approved roles route to role-specific shells marked as not connected to live operational data. Their role permission map grants no coordinator or field-team operations. Apply migrations 001–005 and verify staging routes, refresh, profile ownership/privacy, notification preference persistence, pending/rejected/suspended gates, and cross-role dashboard URLs for every role. The frontend route gate is defense in depth; backend RLS must protect any operational records when those integrations are added.
