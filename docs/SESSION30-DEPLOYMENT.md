# Session 30 deployment and security runbook

This runbook prepares the existing React/Vite frontend and Supabase backend for staging. It does not claim that a hosted Supabase project, email provider, map provider, Realtime transport or external emergency service has been verified.

## Architecture

The browser uses the Supabase public URL and publishable/anon key. Authentication is Supabase Auth with email confirmation and recovery callbacks. `AuthContext` refreshes the session and reads the RLS-protected active membership; `RoleGuard` is a navigation defense-in-depth check. Browser modules call typed service/RPC wrappers instead of using a service-role key. Sensitive workflows run in Postgres functions or Edge Functions.

The migrations are ordered by filename. The current chain contains 17 migrations through `202611120002_operational_analytics.sql`:

- identity, organization/community memberships, account states and profile fields;
- registration applications, private verification documents and trusted approval/bootstrap workflows;
- incident/help-request records and status histories;
- rescue teams, volunteers, assignments and assignment histories;
- resource inventory/allocations and shelter capacity;
- alerts, owned notifications and operational updates;
- map positions and authorized viewport/nearby queries;
- private conversations/messages and Realtime invalidation signals;
- coordinator-scoped operational analytics.

## Staging setup

1. Create a separate Supabase staging project and back it up before applying anything.
2. Enable Email/Password Auth with confirmation. Add the deployed origin and `/auth/callback` to Auth URL settings.
3. Enable PostGIS if the map migration is being used. Verify `supabase_realtime` exists and publish only the tables named in the alert/messaging setup docs.
4. Apply all migrations in `supabase/migrations` in filename order using the Supabase CLI or reviewed SQL editor transaction. Do not apply the local QA fixtures.
5. Deploy `supabase/functions/register-application` and `supabase/functions/public-help` with Edge secrets only: `APP_SITE_URL`, `APP_SUPABASE_ADMIN_KEY`, `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `REGISTRATION_RATE_LIMIT_SALT`, and `HELP_REQUEST_TRACKING_PEPPER` as applicable. Never prefix these with `VITE_`.
6. Create the private `verification-documents`, `incident-attachments` and `help-request-photos` buckets through their migrations. Confirm private bucket settings, MIME/size limits, signed URL expiry and retention.
7. Configure the frontend from `.env.example`:

   ```text
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
   VITE_OPERATIONAL_MODE=
   VITE_MAP_TILE_URL=
   VITE_MAP_TILE_ATTRIBUTION=
   VITE_GEOAPIFY_KEY=
   ```

   Restrict public map/geocoding keys to the deployed origins. A blank Geoapify key disables address lookup; OSM tiles remain best-effort and must retain attribution.

8. Provision the first coordinator from a trusted operator environment using the bootstrap function. Do not expose the service-role key in browser code, CI logs or Vite variables. The public registration form cannot grant coordinator access.
9. Create separate staging accounts for coordinator, coordinator team member, approved rescue team, volunteer, shelter manager, resource provider and resident/help requester. Use clearly marked `QA-SESSION30` records and delete them after verification.
10. Run the frontend checks and then the staging checks below. Record project ref, migration versions, Auth settings, bucket policies and Realtime publication configuration in the deployment change record.

## Security verification before release

Use separate JWT sessions, never a SQL editor/service-role session, for these checks:

- cross-community and cross-organization SELECT/INSERT/UPDATE/DELETE attempts return no data or permission denied;
- a user cannot create or edit memberships, change their role, approve themselves, or access another user's emergency contact or private document;
- anonymous clients can submit only through the constrained public-help function, cannot list private tables or storage objects, and can track only with the one-time reference plus secret;
- assigned responders can see only permitted precise locations and can progress their own assignments; coordinators alone can assign, publish alerts, allocate resources and change capacity limits;
- duplicate public submissions, message retries and concurrent allocations are idempotent/serialized; over-allocation and over-capacity updates fail;
- audit rows are append-only and identify the authenticated actor; storage objects are private and signed URLs expire;
- suspended/expired sessions lose access after refresh; Realtime subscriptions are removed on logout and reconnect/refetch on transport failure;
- rate limits are enforced by the Edge Functions and trusted proxy/gateway. Configure real-IP handling before internet exposure.

Photo uploads still require malware scanning, metadata stripping and retention policy before high-risk production use. The application does not provide emergency dispatch, SMS, email or push delivery unless separately configured and tested.

## Backups and recovery

Use Supabase automated backups/PITR appropriate to the response SLA and regularly restore into an isolated project. Keep migration files and a deployment manifest in source control. Test restoring database, storage objects and Auth configuration together. Before retrying a timed-out write, refresh the record: the backend uses idempotency keys, advisory/row locks and version checks, but a network timeout cannot prove whether a remote change committed. If Realtime is unavailable, views periodically refetch; this is not an offline queue.

## Frontend deployment

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run security:check`. Publish only `dist/` through the chosen static host with SPA fallback to `index.html`, HTTPS, a restrictive Content Security Policy and no source `.env` files. Configure cache invalidation for `index.html` and retain the previous build for rollback. Verify Auth callback URLs and the deployed origin after every domain change.
