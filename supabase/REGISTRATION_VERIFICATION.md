# Session 20 registration verification

## Role and screen inventory

- Existing implemented operational roles: `coordinator`, `team_member` (labelled Team member in the current dashboard; exposed as Field team member in registration).
- Existing applicant categories in the demo verification data: `volunteer`, `team_lead`, `shelter_staff`, `medical_responder`. There were no registration pages or Auth-backed applications in the supplied project.
- Registration now offers `coordinator_team`, `rescue_team`, `volunteer`, `shelter_manager`, `resource_provider`, and `team_member`. The previous demo categories map to rescue team, shelter manager, and volunteer applications. `coordinator` is intentionally absent from the public picker.
- Request Emergency Help remains available at `/request-help` without registration.

## Automated tests

`src/pages/RegistrationPage.test.tsx` exercises the five non-rescue public application paths through mocked submission, coordinator exclusion, and the rescue-specific fields/document selection control. jsdom cannot reproduce native required-file form submission reliably, so rescue Edge Function upload and private storage need the staging check below. `src/pages/ApplicationStatusPage.test.tsx` covers all five status states. The Auth test suite covers no-membership/pending access so an Auth password alone does not open operations.

## Staging checks required

The ZIP was not configured with a live Supabase project. After applying migrations 001–004, deploying the Edge Function, and setting the secrets:

1. Set an approved organization and community to `application_open=true`; approve at least one shelter; set one team `accepting_members=true`. Confirm the anonymous options RPC lists only those approved/open records and reveals no contact or private fields.
2. Submit each public role form (coordinator team, rescue team, volunteer, shelter manager, resource provider, field team member). Confirm a confirmed-email Auth user, one `submitted` application, one `submitted` history row, and private document objects/metadata for rescue applications. Try duplicate email and malformed/oversized/mismatched document files.
3. Before approval, query `memberships` as an administrator: the applicant must have no active role. A confirmed pending applicant can query only their own application/history; a different applicant sees no rows.
4. As the applicant, call `review_account_application` for their own application; expect SQLSTATE 42501. As a coordinator from another community, expect SQLSTATE 42501. As a scoped coordinator, mark `under_review`, then `more_information_required`; verify history rows and no membership. Reject and verify no membership is created.
5. As a scoped coordinator, approve each account. Verify the exact requested role is assigned by the function. Rescue approval creates a team with capabilities/operating area and joins its leader; field member approval adds only the selected team membership; shelter approval claims only the selected unassigned, approved shelter; provider stays scoped to its selected organization; coordinator-team approval stores only the responsibilities requested and explicitly granted.
6. Verify document privacy with separate JWTs: the applicant can read their own metadata/object; an unrelated applicant and anon cannot; a different authorized coordinator in the application community can review/download. Attempt direct client INSERT/UPDATE/DELETE on application, history, responsibility and document rows; expect denial.
7. Verify a public coordinator application is rejected by the UI and Edge Function. Call `bootstrap_initial_coordinator` only with the Edge/service-role secret from a trusted operator environment; a second call must fail once an active coordinator exists.
8. Call `/application-status` after email confirmation. Check all five states and history notes. Confirm pending/rejected/unsupported roles cannot open operational routes.

Run these checks through REST/Edge endpoints with separate JWTs; SQL editor owner sessions bypass RLS and cannot validate client permissions.

## Required administrator configuration

- Apply the four migrations in numeric order. Migration 003 must commit before 004 so PostgreSQL has the new role enum values.
- Deploy `supabase/functions/register-application`; it uses the project service-role key only in the Edge Function environment, never in the browser.
- Set Edge Function secrets `APP_SITE_URL`, `APP_SUPABASE_ADMIN_KEY` (the service-role/secret key, server-side only), `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, and `REGISTRATION_RATE_LIMIT_SALT`. Configure the Auth redirect allow-list to include `/auth/callback`, and configure the sender domain with the email provider.
- Trusted administrators must mark organizations/communities open for applications and mark eligible shelters approved. Teams must be deliberately marked as accepting members.
- A trusted operator must provision the first coordinator with `bootstrap_initial_coordinator`. The public registration path cannot create a coordinator.
- Live email delivery, Edge Function rate limiting, private storage behavior, and database authorization remain unverified until these checks pass in the target Supabase project.
