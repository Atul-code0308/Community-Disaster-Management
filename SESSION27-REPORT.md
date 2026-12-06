# Session 27 completion report

## Implemented

Preserved the existing application, routes, authentication, design system and demonstration map. Inspection found an SVG demonstration renderer in Session 26; database mode now uses Leaflet 1.9.4 within the existing /live-map route. Demonstration records remain explicitly separated from database mode, with no fabricated fallback markers.

- Authorized database projections for incidents, help requests, approved rescue teams, shelters, resource inventory/provider locations and published emergency areas.
- Layer toggles, status/severity/category filters, viewport queries, distinct markers, safe detail popups, compact legend, collapsible panel, record list, timestamps and unavailable/empty states.
- Explicit address/reverse search through optional Geoapify, map selection, manual coordinates and user-triggered browser geolocation. No background location tracking.
- Nearby shelters/resources with availability, distance ordering and limits; antimeridian support. Optional PostGIS distance queries with a tested great-circle fallback.
- Existing incident, public-help and shelter forms reuse a coordinate picker and their existing persistence workflows. Authorized map editors can save resource/team positions and emergency-area locations with stale-write protection.
- Private incident/help positions restricted to coordinators or actively assigned responders. Team positions require approved teams; resource sharing is explicit and private by default. Anonymous public-help pickers do not fetch operational map records.
- Mobile controls, wrapped record buttons, persistent popups during viewport refresh, provider errors and explicit geolocation-denial feedback.

## Database and packages

Created supabase/migrations/202611110003_map_location_services.sql. It adds protected map_positions, alert area radius, indexes and authorized map_viewport, map_nearby, map_location_targets and save_map_location RPCs. Source-row locking prevents concurrent initial-position overwrites. No production seed records were added and no hosted migration was applied.

Added leaflet 1.9.4 and development @types/leaflet 1.9.21 (including transitive GeoJSON types). Existing dependencies and operational workflows were preserved.

## Configuration and deployment

Apply the new migration after Session 26 migrations. Retain the existing Supabase public URL/key configuration and select backend operational mode as documented. Never supply a service-role key to Vite.

Optional new variables:

- VITE_MAP_TILE_URL: blank uses standard OpenStreetMap tiles; disabled selects coordinate-only mode; custom HTTPS XYZ endpoints are supported.
- VITE_MAP_TILE_ATTRIBUTION: required plain-text attribution for custom tiles.
- VITE_GEOAPIFY_KEY: public, domain-restricted Geoapify key for explicit forward/reverse search. Missing credentials disable search gracefully; manual selection still works.

See docs/SESSION27-MAP-SETUP.md for full setup, privacy, provider terms, rate limits and testing commands. Respect provider quotas and use an approved/self-hosted tile service for sensitive deployments. External tile requests reveal viewport locations; explicit geocoding sends the entered query or selected point to the provider.

## Actual verification

- npm run typecheck: passed.
- npm test -- --maxWorkers=1 --testTimeout=15000: 120 passed, 0 failed, across 20 test files. Includes new coordinate, distance, provider configuration/error, geolocation and authenticated map-save tests.
- npm run build: passed. The existing large main-chunk warning remains nonfatal.
- npm test --prefix supabase/tests: Session 23–27 suites passed. Session 27 applied all 15 migrations in isolated PGlite and checked ownership, cross-community privacy, assignment grants/revocation, suspended accounts, sharing, stale versions, nearby queries, filters and antimeridian bounds.
- Local PostgreSQL 18.6: all 15 migrations applied with Auth/Storage test schemas. Two actual connections verified lock contention and stale-write rejection for initial map-position saves; existing resource allocation, shelter and alert concurrency checks also passed. Persisted coordinates and distance fallback were checked.
- Playwright Chromium: six coordinator/volunteer/provider scenarios at 390px and 1440px plus one missing-provider anonymous picker scenario passed. Exercised actual Leaflet rendering, selection, filters, nearby results, permitted saves, zoom/viewport requests, popups, panel collapse, explicit geolocation, denial, unavailable/retry and no horizontal overflow or page errors.
- Browser REST, geocoder and tile responses were mocked. Screenshots therefore do not establish successful external map-provider delivery. Backend authorization was separately exercised by database tests.

Two existing tests were made deterministic by isolating background notification requests from their authentication/application fetch counters. No production behavior changed for that adjustment. Verification JSON, logs and screenshots are included under verification/.

## Remaining limitations

Hosted Supabase deployment, hosted RLS behavior and real external geocoder/tile delivery require configured deployment verification. No hosted connection is claimed. The PostGIS branch is implemented but was not executed locally because that extension was absent; the fallback was verified. Provider-wide rate limiting across users requires provider/account or gateway controls beyond the local client throttle. Standard OSM tiles have no emergency-service availability guarantee.

No reliable road-closure feed was configured, so no road-closure markers are invented. Rescue-team positions are manually updated records, not GPS movement. Existing demonstration modules outside this scope remain labeled and preserved. No real emergency dispatch, SMS, email or push delivery is claimed.

## Exact source files changed

### Created

- `SESSION27-REPORT.md`
- `docs/SESSION27-MAP-SETUP.md`
- `scripts/session27-browser.mjs`
- `scripts/session27-postgres.mjs`
- `src/components/map/LeafletSurface.tsx`
- `src/components/map/LiveDatabaseMap.tsx`
- `src/components/map/LocationControls.tsx`
- `src/components/map/LocationPicker.tsx`
- `src/components/map/liveMap.css`
- `src/lib/locationServices.test.ts`
- `src/lib/locationServices.ts`
- `src/lib/mapBackend.test.ts`
- `src/lib/mapBackend.ts`
- `supabase/migrations/202611110003_map_location_services.sql`
- `supabase/tests/session27.mjs`

### Modified

- `.env.example`
- `README.md`
- `package-lock.json`
- `package.json`
- `src/App.roleRouting.test.tsx`
- `src/components/help/PublicHelpExperience.tsx`
- `src/components/incidents/LiveIncidentForm.tsx`
- `src/components/logistics/LiveShelters.tsx`
- `src/layout/navigation.ts`
- `src/pages/ApplicationStatusPage.test.tsx`
- `src/pages/LiveMapPage.tsx`
- `supabase/tests/package.json`
- `supabase/tests/session26.mjs`

No existing source files were removed. Generated dist/ and verification/ artifacts are also included.
