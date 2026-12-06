# Session 21 role routing and account verification

## Approved destinations

| Backend membership role | Dashboard path | Current implementation |
|---|---|---|
| `coordinator` | `/dashboard/coordinator` | Existing coordinator dashboard (demo stores) |
| `coordinator_team` | `/dashboard/coordinator_team` | Restricted role-specific shell; no operational assignment UI yet |
| `rescue_team` | `/dashboard/rescue_team` | Restricted role-specific shell; no live team records yet |
| `volunteer` | `/dashboard/volunteer` | Restricted role-specific shell; no live assignment UI yet |
| `shelter_manager` | `/dashboard/shelter_manager` | Restricted role-specific shell; no live shelter controls yet |
| `resource_provider` | `/dashboard/resource_provider` | Restricted role-specific shell; no live inventory UI yet |
| `team_member` | `/dashboard/team_member` | Existing field-team dashboard (demo stores) |

The frontend obtains role from the confirmed user's active, verified membership query. It rejects missing/unknown roles and checks the requested dashboard path against that role. No browser role selector is used. Backend RLS remains mandatory for records and operations.

## Required setup

1. Apply migrations `202611060001` through `202611060005` in order. Migration 005 is needed for the account page's contact, emergency-contact and notification-preference profile fields.
2. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; apply existing Auth URL, email-confirmation, registration Edge Function, and service-side secret setup from `REGISTRATION_VERIFICATION.md`.
3. Provision one active, verified membership per target test role in a staging project. Do not grant roles through user metadata or browser input.

## Route tests with separate authenticated users

1. With no session, request each `/dashboard/{role}` URL and `/account`; expect login, with the original destination retained for successful sign-in.
2. With each approved role, request `/` and verify its mapped dashboard. Reload with a valid stored session and verify role is re-read before the dashboard renders. Expire the access token and confirm refresh plus membership re-check.
3. Enter another role's dashboard URL manually (especially a volunteer or field team member entering `/dashboard/coordinator`); expect Access unavailable and no coordinator dashboard content.
4. For an account with no membership, verify pending goes to `/application-status`. Seed rejected and more-information-required applications and confirm their status/notes, not operational routes, are shown.
5. Mark membership suspended and verify dashboard, account and operational routes cannot be opened. Seed a requester/unknown role and confirm access denied.
6. Sign out from the header and account page; verify local session is cleared and the user returns to `/login`.
7. Load `/account`; read and update only the authenticated user's profile, verify phone/contact/preferences persist, and attempt the same requests with another user's JWT (expect no rows/denial). Confirm organization/community/team labels match the authenticated membership scope.
8. Verify the emergency-contact panel appears for rescue, volunteer, shelter-manager and resource-provider accounts and public resident help, and is absent for coordinator/coordinator-team dashboards.

## Local verification completed

`pnpm run typecheck`, `pnpm test` (7 files, 60 tests), and `pnpm run build` pass. Tests cover all seven role destinations, wrong-role URL entry, pending/rejected/suspended/unsupported access, logout and expired-session restoration. These use mocked membership/profile responses. No live Supabase project is configured, so database RLS, refresh tokens, profile updates and account-specific memberships still require staging verification.
