# Public emergency help: deployment and verification

Anonymous submissions are accepted only by the `public-help` Edge Function. The browser never receives a service-role key, tracking reads require a 256-bit secret, and the public tracking response omits requester name, phone, exact location, description, injuries and photographs.

## Supabase setup

1. Apply migrations `202611060001` through `202611060006` to the target Supabase project.
2. In the database, mark only vetted organizations as approved and set `communities.public_help_open = true` only for communities accepting requests. The default is closed.
3. Deploy `supabase/functions/public-help` with `verify_jwt = false` (CORS is constrained to the configured site origin).
4. Configure Edge Function secrets:
   - `APP_SITE_URL`: the exact HTTPS application origin (no trailing path).
   - `APP_SUPABASE_ADMIN_KEY`: server-side Supabase service-role key; never put this in Vite/frontend variables.
   - `HELP_REQUEST_RATE_LIMIT_SALT`: random secret, at least 32 bytes.
   - `HELP_REQUEST_TRACKING_PEPPER`: independent random secret, at least 32 bytes; rotating it invalidates existing tracking secrets.
   - Optional `RESEND_API_KEY` and `AUTH_EMAIL_FROM`: verified sender setup for coordinator email notifications. Database notification rows are queued without these settings; adding both enables email delivery.
   - `SUPABASE_URL` is supplied by the Supabase Edge runtime.
5. Set frontend `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project values. Configure authorized coordinator/coordinator-team memberships and responsibilities in the database.
6. Confirm private bucket `help-request-photos` is private. Keep public reads disabled. Review coordinator email recipients and deliverability before production use.

If there are no approved/open community scopes, the form cannot submit. Database notification rows are queued for authorized coordinators. Email delivery is optional and requires the Resend secrets. The app does not contact emergency services.

## Verification steps for a configured project

These are deployment checks; this workspace has no configured live project, so they have not been represented as live integration results.

1. Submit anonymously with a valid request and required phone. Confirm status is `submitted`, a unique `CAM-…` reference is returned, and the tracking secret is shown once to the requester.
2. Submit with missing/invalid phone, invalid coordinates, unsupported help type, oversized text, malformed image, or too many photos. Confirm server rejects the request and creates no help request.
3. Retry with the same idempotency key and same secret. Confirm no duplicate row. Reuse the key with a different secret and confirm a conflict.
4. Track with the correct reference/secret pair; confirm the status projection contains no name, phone, exact location, narrative or photo URL. Try a wrong secret and another request's reference; both should return the same generic not-found response.
5. Open REST and Storage as `anon`; confirm help request rows, document metadata, notifications, rate-limit rows and photo objects are inaccessible. Ensure only the narrow scope RPC and Edge Function are exposed.
6. Verify coordinator notifications are generated only for active, verified coordinator memberships and coordinator-team members with `review_applications` responsibility in the matching organization/community. Confirm emails omit phone and precise location.
7. Submit repeatedly from one test connection and confirm the configured submit limit (10/hour); repeat tracking attempts and confirm its limit (20/hour).
8. Test photo upload, then attempt anonymous URL access and confirm denial. Authorized coordinator and assigned-team access should follow the existing help-request/storage policies.
9. Check `public_help_rate_limits` cleanup/retention operationally; the migration records rate-limit windows and does not schedule a cleanup job.

## Known operational considerations

- Rate limiting uses the first available Cloudflare/real-IP/forwarded header. Configure the Edge deployment's trusted proxy behavior so clients cannot spoof the chosen address header; otherwise use an upstream gateway rate limit.
- Notification email delivery is attempted synchronously after database commit. A provider outage does not undo the submitted request; the in-app notification records failed email delivery.
- Photo size/type/signature checks are server-side. Malware scanning and image metadata stripping are not implemented; add these before accepting high-risk production uploads.
- SQL migration application, Storage RLS behavior, Edge runtime execution, email delivery and live abuse limits still require verification in the target Supabase project.
