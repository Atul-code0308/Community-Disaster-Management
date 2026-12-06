# Session 29: database analytics and UI improvements

## Deployment and architecture

Apply `supabase/migrations/202611120002_operational_analytics.sql` after Session 28. Review `supabase migration list`, then deploy pending migrations with `supabase db push` or run the complete SQL file in the Supabase SQL editor. No hosted migrations were applied during development.

No new dependency, API key or environment variable is required. Retain the existing Supabase public URL/key and operational-mode configuration. `VITE_OPERATIONAL_MODE=demo` continues to use the existing demonstration dashboard and analytics page. Backend mode never falls back to sample analytics on missing credentials, missing migrations, access denial or network failure.

`operational_analytics` is a read-only, transaction-consistent aggregate RPC over existing incident, help, assignment/history, team/membership, volunteer, inventory/allocation, shelter, alert and history tables. It grants execution to authenticated users but independently requires an active verified coordinator membership for the requested community. Organization/community restrictions apply to every source. Other roles cannot obtain coordinator-wide analytics by calling the RPC directly. Existing field queries continue to enforce their own assignment/ownership permissions.

`workspace_summary` returns the authenticated member's approved community and organization names for the header. It does not enumerate other communities or expose account/contact data. The production header replaces the demonstration community picker and sample global-search results with the verified workspace and a keyboard-accessible page finder. Each operational module retains its own authorized record search.

## Metric definitions

| Measure | Definition |
| --- | --- |
| Incident cohort | Database `created_at` within inclusive selected UTC dates; both dates blank means all time. The entered reported/occurrence time is not used to backdate submission metrics. Future-created records are excluded. |
| Active incidents | Cohort incidents whose workflow is submitted, under_review, confirmed, assigned or in_progress. |
| Resolved / closed | Separate current-status counts for the incident cohort. Closed is not silently treated as resolved. |
| Help requests | Database-created request cohort, grouped by the existing stored stage. |
| Average response time | Average minutes from incident database creation to the earliest recorded `accepted` assignment-history timestamp on that incident. Each incident contributes at most one value, including incidents with several tasks. Missing, pre-submission and future acceptance times are excluded. Sample/excluded counts are shown; no accepted samples produces null/Not available. This is time to application acceptance, not dispatch, arrival or physical rescue. |
| Rescue availability | Current approved teams marked available, with no offered/accepted/in-progress task and at least one active verified rescue-team member; matches existing offer eligibility. |
| Approved / available volunteers | Current active verified volunteer membership; available additionally requires an available profile and no active task. |
| Volunteer participation | Distinct volunteer IDs with accepted history on assignments created in the selected date cohort, regardless of subsequent account/status changes. It is not divided by today's roster. |
| Active assignments | Current offered, accepted or in-progress assignments across all dates. Assignment-status chart separately uses the creation-date cohort. |
| Resource availability | Number of inventory rows with usable remaining stock. Unavailable and UTC-expired rows are excluded. |
| Resource utilization | Allocated quantity divided by total quantity, grouped by exact category and stored unit. Different units are never summed together. Allocated includes fulfilled quantity; the table separately shows fulfilled, remaining and usable amounts. |
| Shelter occupancy | Current approved capacity/occupancy by operating status. Headline available spaces use open/limited shelters only; closed/standby capacity is excluded from intake. |
| Unassigned incidents | Currently active incidents without an offered/accepted/in-progress operational assignment. A legacy team association alone is not treated as an active task. |
| Pending help | Current received or verified help requests. |
| Stock concerns | Low stock at/below its configured threshold, unavailable stock or expired stock. |
| Critical alerts | Published critical alerts whose expiration is absent or still in the future. Draft, closed and expired alerts are excluded. |

Date ranges are limited to 366 inclusive days; invalid, reversed, partial and future ranges are rejected in both UI and SQL. All-time reporting remains available. Time charts use daily buckets for ranges up to 62 days and monthly buckets otherwise; absent periods mean zero submissions and are explicitly documented. Current availability/capacity snapshots do not change when a historical cohort is selected.

Seven chart types reuse the established horizontal bars and chart cards: incident category, severity, time, help status, resource utilization, shelter occupancy and assignment completion/status. Exact values and accessible table disclosures accompany charts; meaning does not depend on color. No estimated trends or invented comparison percentages are displayed.

## Command center and field experience

The database coordinator dashboard orders critical alerts, active incidents, pending help, unassigned incidents, rescue availability, shelter capacity, stock concerns and recent operational history. Top lists are bounded (5 critical alerts, 6 priority incidents, 6 stock concerns, 12 activity entries), with totals and links to the full existing modules. Activity includes stored response, assignment, inventory, shelter and alert history with timestamps and actor display names when available. Private reporter contacts are not projected into analytics.

Rescue/volunteer dashboards now put task cards and actions before profile editors. Location, instructions, status, Contact coordinator and emergency-contact management remain visible and actionable. The existing legacy team-member backend dashboard uses its authorized assignment service rather than demonstration counters. It does not receive the emergency-contact panel excluded from coordinator-team views.

Decline, cancellation and completion require a reason and confirmation using the existing modal system. Pending mutations remain guarded; server-side status/ownership/version validation is unchanged. Shared dialogs now handle Escape consistently. The shared emergency banner accepts structured content without invalid nested paragraphs.

Shared token-based polish covers typography, wrapping, field hints/errors, button sizing, chart tables, progress bars and responsive page actions. Mobile form text avoids automatic input zoom, headers no longer consume the viewport as a tall sticky block, assignment filters/pagination stack clearly, and touch targets stay usable. Existing reduced-motion/focus styles, navigation drawer and accessible tables are retained.

Backend command view is explicitly a display setting, not an emergency declaration. It no longer shows simulated status counts. Demonstration mode keeps the original emergency overview and its existing controls.

## Verification and limitations

See SESSION29-REPORT.md and verification/ for the exact final commands and results. SQL tests reconcile fixture totals with independent queries and test coordinator/community/account-state restrictions, empty results, UTC cohort boundaries, first acceptance, unit separation and approved capacity. PostgreSQL tests also rerun prior transaction/concurrency checks.

Browser tests use mocked REST responses and an analytics fixture produced by the isolated SQL suite. They verify mobile/tablet/desktop layouts and client behavior, not a hosted deployment. Hosted data, publication delivery and production-scale query performance still require staging verification. No real emergency dispatch is claimed.

The legacy Volunteers management page and some Settings interactions remain explicitly labeled demonstration functionality; the new Analytics and command-center values do not read those stores. Coordinator-team dashboard integration remains limited to the previously available workspace. Incoming-resident reservations, arrival-time measurement, forecast analytics, historical capacity snapshots and exports are not added. User-facing response time is acceptance time only. An automated screen-reader audit and physical-device testing were not performed; browser keyboard and layout checks are documented separately.
