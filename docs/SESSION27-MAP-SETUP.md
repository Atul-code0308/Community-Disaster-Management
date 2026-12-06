# Session 27: map and location setup

## Architecture and scope

The inspected Session 26 source contained a custom SVG demonstration map, not a Leaflet dependency. That renderer, its components and sample data remain intact for `VITE_OPERATIONAL_MODE=demo`. Database mode uses a new reusable Leaflet 1.9.4 surface within the existing application layout. No fictional operational records are substituted when a database/provider request fails.

`/live-map` is available to approved application roles. The database determines the records each account may see; displaying a layer does not grant access. The header's existing demonstration community selector does not change the verified membership scope used by map RPCs.

## Database deployment

Apply `supabase/migrations/202611110003_map_location_services.sql` after all Session 26 migrations. Inspect your linked project's migration history before deployment. With the Supabase CLI, review `supabase migration list`, then apply pending migrations using `supabase db push`; alternatively execute the complete migration in the Supabase SQL editor. No hosted migration was applied during this task.

The migration adds:

- `map_positions`: one-to-one resource or rescue-team positions, bounded WGS84 latitude/longitude, sharing consent, updating user and timestamp. Foreign keys and exclusive-target constraints prevent mismatched records. No direct browser table access is granted; all writes use an authorized RPC and source-row locks.
- `emergency_alerts.area_radius_m`: a coordinator-defined circular area, 0–100,000 metres. Zero means a point without an inferred boundary. Changing a published alert's position/radius increments its existing version and invokes its notification/history triggers.
- Coordinate indexes and protected `map_viewport`, `map_nearby`, `map_location_targets`, and `save_map_location` RPCs. Source records without coordinates are omitted rather than geocoded or assigned invented positions.

Viewport results are capped at 500 and nearby results at 50, with total counts and narrowing instructions. Longitude bounds support antimeridian crossing. Circular areas use conservative geographic bounds so areas overlapping a viewport can be returned even when their centre is outside it. This is a viewport candidate filter, not a polygon-intersection guarantee.

## Privacy and authorization

- Incidents and help-request coordinates: active verified coordinators or responders with an active offered/accepted/in-progress assignment to the record. Being its reporter alone does not grant operational map access. A reporter's existing private report view remains unchanged.
- Rescue teams: only approved teams with a saved manual position. Coordinators and authorized team members may read; coordinators or the approved team's designated leader may update. A leaderless team does not implicitly give members update rights. Public/community-wide sharing is prohibited.
- Shelters: approved facilities are visible to active community members. Unapproved facilities remain restricted to their coordinator/authorized manager. Contact details are not included in map projections. Managers continue to update their own shelter through the existing form.
- Resources/provider depots: private to the provider/coordinators by default. Explicit sharing exposes the location, provider display name and stock summary to active approved community members, not anonymous visitors. The sharing provider must still have an approved active resource-provider membership. Owners may revoke sharing by saving with the checkbox cleared.
- Emergency zones: scoped non-draft alert records. Only published, unexpired alerts render active area circles; closed/expired points are visually inactive. No polygon or hazard boundary is fabricated.
- Anonymous public-help users can select a location for their own submission, but their picker requests no operational map records. Existing private tracking tokens/contact details are never returned by map RPCs.

Cached viewport records may remain visible with an explicit refreshing label while a same-identity/filter query runs. Identity, token, scope and filter changes invalidate that display; query errors clear it. Server authorization is evaluated on every query/write. This does not promise instant erasure of information previously viewed by an authorized user.

## PostGIS and distance

If PostGIS is already configured, nearby calculations use its geography `ST_Distance` for spheroidal distances. The helper discovers the extension schema rather than assuming `public`. Administrators may enable PostGIS through Supabase Extensions if supported by their project. This migration does not assume extension-installation privileges or install PostGIS automatically.

Without PostGIS, nearby search uses a spherical great-circle calculation with mean Earth radius 6,371,008.8 metres. The response/UI identifies the selected method. Distances are straight-line distances, not travel times, accessible routes, road-safety assessments or emergency dispatch guidance. The local verification environment did not contain PostGIS; that branch still requires verification on a configured project.

## Map and geocoding providers

Existing Supabase environment variables are retained. Optional Vite variables added in `.env.example`:

| Variable | Behavior |
| --- | --- |
| `VITE_MAP_TILE_URL` | Blank uses `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. Set a custom HTTPS XYZ template to use an approved tile provider, or `disabled` for a coordinate-only map. |
| `VITE_MAP_TILE_ATTRIBUTION` | Required plain-text credit/license attribution for custom tiles. Default OSM attribution links to its copyright page. |
| `VITE_GEOAPIFY_KEY` | Public browser Geoapify key. Blank disables address search/reverse lookup while manual coordinates/map selection remain available. |

Restart Vite after configuration changes. Restrict browser keys to your deployment origins in the provider console, monitor quotas, and use an approved gateway for organization-wide rate enforcement where needed. Vite variables are publicly bundled: never place private credentials or Supabase service-role keys in them.

Address search and reverse lookup are explicit user actions, not automatic batch processing of incident/help records. The UI discloses that the entered address or selected point goes to Geoapify. Requests are throttled to at least 1.1 seconds apart per browser module, cached in memory (up to 50 queries), timed out and cancellable. HTTP 429 applies at least a one-minute cooldown and honors a longer `Retry-After`. These client controls cannot enforce a shared account quota across every device; configure provider/gateway limits for your deployment.

OSM standard raster tiles use the documented HTTPS URL, visible attribution, browser HTTP caching and an origin Referer. There is no bulk/offline download, prefetch, cache bypass or automatic tile retry loop. Leaflet requests visible tiles after movement, with no offscreen retention buffer. Standard OSM tiles are best-effort and offer no emergency-service availability guarantee; choose an appropriate provider for operational deployment.

Tile providers receive viewport tile requests, and explicit geocoding submits the chosen query/point to the geocoding provider. For confidential deployments, use an organization-approved/self-hosted basemap and disable external geocoding if those disclosures are unacceptable. Map records themselves are not sent to tile or geocoding providers.

Provider references checked for this integration:

- [OSMF raster tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
- [Leaflet 1.9.4 reference](https://leafletjs.com/reference.html)
- [Geoapify geocoding](https://apidocs.geoapify.com/docs/geocoding/)
- [Geoapify reverse geocoding](https://apidocs.geoapify.com/docs/geocoding/reverse-geocoding/)
- [Geoapify API-key configuration](https://myprojects.geoapify.com/help/api-keys/)

## Location workflows

1. Search an address, explicitly request browser geolocation, enter coordinates, or click/tap the map. Geolocation never runs on mount; denial/timeouts produce an error without a simulated fallback.
2. Confirm the selected point. Manual coordinate edits invalidate the prior selection until “Use entered coordinates” is chosen.
3. On the operational map, choose a permitted resource/team/alert target and explicitly save. New/manual updates use optimistic timestamps and transaction locks. No GPS watch or movement simulation runs.
4. Incident, public-help and shelter forms reuse the picker; their existing validated submit/update operations persist latitude/longitude. Selecting a point alone saves nothing. Shelter/incident address text changes only when an address result is explicitly chosen.
5. Nearby searches return available authorized shelters with free space, or usable non-expired resources with stock. Select a result to inspect its current record details.

Layers, filters, legend, keyboard-accessible record list, marker popups, last-update times, zoom/pan controls and a collapsible panel are available on desktop/mobile. Map records refresh every minute or through the refresh button; there is no claim of live rescue-team GPS movement.

## Remaining external setup

- Deploy the migration and verify permissions using real coordinator/responder/provider/member accounts in the hosted project.
- Configure a permitted geocoding key if address services are wanted; verify actual provider responses, quotas and deployment-origin restrictions.
- Verify PostGIS calculations if enabling that extension.
- No reliable road-closure feed was supplied or configured. The production view explicitly shows this as unavailable and includes no demonstration road closures.
- No emergency dispatch, route-safety verification, public GPS tracking, external notifications or provider SLA is claimed.

## Verification tools

Run `npm run typecheck`, `npm test`, `npm run build`, and `npm test --prefix supabase/tests`. `supabase/tests/session27.mjs` applies all 15 migrations to disposable PostgreSQL/PGlite with Auth/Storage test schemas. Earlier suites remain pinned to their original migration boundaries.

`scripts/session27-postgres.mjs` uses `PG_MODULE`, `PG_QA_BIN` and `PG_QA_DIR` to start/stop an isolated local PostgreSQL cluster and test actual concurrent position writes. It does not accept a remote database URL.

`scripts/session27-browser.mjs` uses Playwright against two local Vite processes: port 5191 has fake Supabase/Geoapify test configuration; port 5192 has a blank geocoding key and disabled tiles. Set `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_BROWSERS_PATH` for the installed QA runtime. REST/geocoder/tile responses are fixtures, while Leaflet rendering and browser interactions are real. Screenshots are test fixtures, not proof of hosted connectivity. Do not deploy builds containing those test variables.
