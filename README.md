# Session 30 — final integration and deployment preparation

See [Session 30 report](SESSION30-REPORT.md) and the [deployment/security runbook](docs/SESSION30-DEPLOYMENT.md). Run `npm run security:check` before staging. Hosted Supabase, Realtime, storage and external notification delivery still require controlled staging verification.

# Session 29 — database analytics and UI improvements

See [Session 29 report](SESSION29-REPORT.md) and [metric definitions and deployment](docs/SESSION29-ANALYTICS.md). Apply the included migration before using backend analytics. Hosted deployment remains unverified.

# Session 28 — persistent conversations and operational updates

See [Session 28 report](SESSION28-REPORT.md) and [messaging deployment guide](docs/SESSION28-MESSAGING-SETUP.md). Existing message records are preserved. Hosted migration and Realtime delivery still require deployment verification.

# Community Disaster Alert & Response Matrix

## Session 27: real map and location services

Database mode now uses Leaflet/OpenStreetMap with authorized incident/help, shelter, resource/provider, rescue-team and alert-area records. The original SVG demonstration map remains available in demo mode. The existing incident/help/shelter forms reuse a map picker; new scoped RPCs persist permitted resource/team/area positions. Nearby searches use PostGIS if configured, otherwise a labelled great-circle estimate. Apply `202611110003_map_location_services.sql` after Session 26. See [SESSION27-REPORT.md](SESSION27-REPORT.md) and [map/provider setup](docs/SESSION27-MAP-SETUP.md). No hosted connection, GPS tracking or verified road-closure feed is claimed.

## Session 26: alerts and notifications backend

`/alerts` reads protected community alerts for approved roles; only coordinators publish or manage them. `/notifications`, the bell and unread badges use owned database notifications created transactionally by operational changes. The center also supports private coordinator direct messages, separate from demo chat. Apply `202611110001_alerts_notifications.sql` and `202611110002_operational_notifications.sql` after Session 25. See [SESSION26-REPORT.md](SESSION26-REPORT.md) for actual checks/changed files and [docs/SESSION26-SETUP.md](docs/SESSION26-SETUP.md) for deployment and optional expiry scheduling. Hosted delivery remains unverified.

## Session 25: inventory and shelter backend

`/resources`, `/shelters`, and the resource-provider/shelter-manager dashboards now use protected Supabase records. Inventory reservations, cumulative fulfilment and Response Matrix allocations share a transaction-safe ledger. Shelter managers can update their own approved shelters within coordinator-approved capacity. Apply migrations `202611100005` and `202611100006` after Session 24. See [SESSION25-REPORT.md](SESSION25-REPORT.md) for exact changed files, stock accounting, actual test results (including real local PostgreSQL concurrency), setup and remaining hosted verification. Other unchanged demonstration modules remain labelled.

## Session 24: responder dashboards and assignments

Rescue-team and volunteer dashboards now use protected database profiles and tasks. `/assignments` provides scoped coordinator offers, team approval, field acceptance/progress, availability, history and completed activities; Response Matrix details reuse these controls. Apply migrations `202611100003` and `202611100004` after Session 23. See [SESSION24-REPORT.md](SESSION24-REPORT.md) for changed files, actual checks, manual deployment steps and the boundary between local verification and hosted Supabase. Assignment records do not confirm real emergency dispatch.

## Session 23: real incidents and Response Matrix

`/report-incident` and `/response-matrix` now use protected Supabase RPCs by default, scoped to the authenticated membership. Apply the two `20261110` migrations after Session 22. Set `VITE_OPERATIONAL_MODE=demo` only to use the preserved in-memory form/board. Missing backend configuration never falls back to sample records. Other operational modules remain demonstrations. See [SESSION23-REPORT.md](SESSION23-REPORT.md) for implementation, exact checks, setup, privacy boundaries and remaining hosted verification. The historical session notes below describe their original implementation, not a claim that all modules are live.

## Session 22: public emergency help

The anonymous `/request-help` path is backed by a Supabase Edge Function and migration `202611060006_public_help_tracking.sql`. Anonymous clients can list only approved/open communities and submit requests through the function; they cannot query request records. Tracking requires the one-time reference plus a 256-bit secret, whose peppered SHA-256 hash is stored in the database. Public tracking omits contact details, exact location, narratives and photo links. Configure the live Supabase project using [PUBLIC_HELP_VERIFICATION.md](supabase/PUBLIC_HELP_VERIFICATION.md) before enabling the form.

React 19 + TypeScript + Vite. Routing: React Router. Icons: lucide-react. Styling: plain CSS with design tokens (no CSS framework).

```bash
npm install
npm run dev         # http://localhost:5173
npm run typecheck   # tsc --noEmit
npm run build
```

## Structure

```
src/
  styles/tokens.css       colors (light/dark), type scale, spacing, status palette
  styles/base.css         reset, focus ring, skip link, reduced motion
  styles/components.css   styles for src/components/ui
  styles/layout.css       shell, header, sidebar, mobile nav, page, breakpoints
  lib/status.ts           Status type + label/icon per status (single source of truth)
  components/ui/          Button Card Badge StatusBadge Modal Input Select Textarea Tabs
                          Dropdown StatCard EmptyState LoadingState EmergencyBanner ErrorBoundary
  components/dashboard/   Emergency Operations Dashboard panels (StatusHeader, DashboardStats, ActiveAlertsPanel,
                          CriticalIncidentsPanel, ResponseOverview, HelpRequestsPanel, SheltersPanel, ResourcesPanel,
                          ActivityTimeline) + meta.ts (icons/labels per hazard, stage, help need, activity kind)
  data/                   dashboardTypes.ts (the data contract) + dashboardData.ts (DEMO mock data, 3 communities)
  layout/                 AppShell Sidebar MobileNav Header PageContainer navigation.ts
                          CommunityContext (selected community) UserMenu NotificationMenu SearchBox
  pages/                  one file per section (+ DesignSystemPage, NotFoundPage)
  hooks/useTheme.ts       light | dark | system (one shared value, so the header and Settings stay in sync)
  hooks/useNotifications.ts, useGlobalSearch.ts, useNotifyPrefs.ts   bell menu, header search, Settings choices
  hooks/useDashboard.ts   dashboard data for the selected community + simulated refresh; useNow.ts ticks relative times
  lib/dashboard.ts        derived stats (computeStats), stage counts, shelter state, stock level, sort rules
  lib/time.ts             relativeTime / clockTime
  styles/dashboard.css    dashboard layout (container queries, so it adapts with or without the sidebar)
```

## Conventions

- **Status**: always use `<StatusBadge status="critical|high|warning|info|safe|inactive">`.
  Never show severity with color alone; the badge includes icon + label.
- **Pages**: wrap content in `<PageContainer title description actions>`. Use `width="wide"` for map/matrix pages.
- **Adding a page**: add an entry to `layout/navigation.ts`, a file in `pages/`, and a route in `App.tsx`.
- **Colors**: use CSS variables (`var(--surface)`, `var(--s-critical-bg)` ...); don't hard-code hex in components.
- **Style guide**: the `/design-system` route shows every shared component. Add new shared components there.
- **Placeholder data to replace**: `COMMUNITIES` (layout/CommunityContext.tsx), `CURRENT_USER` (layout/UserMenu.tsx).
- Read the selected community anywhere with `useCommunity()`.

## Coordinator Dashboard (`/`)

Upgraded in the Coordinator Dashboard session (other role dashboards are not part of it):

- **New panels**: Active incidents (Critical / All active tabs), Unassigned help requests, Rescue teams (available vs deployed), Volunteer availability,
  Pending account verifications, Regional incident map (same map as Live Map), Response and resolution statistics, plus a Quick actions bar.
- **Quick actions**: report incident, create alert (opens the Alert Center form), assign team, review requests, verify accounts. Rows also have
  Verify / Assign team / Approve buttons. Decisions go through the same stores as the other pages (`ResponseStore`, `VolunteerStore`, new `CoordinatorStore`).
- **Clickable cards** link to the page that shows the item: `/response-matrix?incident=ID` (opens the incident), `/alerts?q=`, `/shelters?q=`, `/resources?q=`,
  `/volunteers?q=`. Help requests and verifications open a dialog because no coordinator detail page exists yet.
- **Statistics** (`lib/coordinator.ts#responseStats`) use the last 7 days of the demo analytics data and show a figure only with 3+ data points.
- **Loading / empty states**: a short simulated first load per community, skeleton rows, and an empty state in every panel (Harbor Town has no queue).
- **Demo data**: the help queue and verification applications are in `data/coordinatorData.ts` and labelled as demo data in the UI.

## Dashboard data notes (`/`)

- **All data is simulated.** `data/dashboardData.ts` holds fictional data for Riverside (ACTIVE EMERGENCY), Hillcrest
  (ELEVATED) and Harbor (NORMAL); switching community in the header swaps the dataset. The page shows a "Demo data"
  banner and a DEMO DATA badge. To go live, replace `getDashboardData()` with an API call returning `DashboardData`.
- **Every number is derived** from the lists via `lib/dashboard.ts#computeStats`, so stat cards, panels and the response
  pipeline cannot disagree. Change the data, not the numbers.
- **Mobile order** is controlled with CSS `order` in `dashboard.css` (critical alerts → incidents → help requests →
  shelters → response overview → resources → activity). The DOM order is the desktop reading order.
- Timestamps are "minutes before page load", so relative times keep aging while the page stays open. Refresh is simulated
  (it only re-stamps "last updated").
- Dashboard links to `/response-matrix` and `/alerts`. Response Matrix changes are applied to the dashboard data (see below).

## Suggested order for next sessions

1. Data layer: types (Alert, Incident, HelpRequest, Resource, Volunteer, Shelter, Message), mock data, and a small `api/` module.
2. Alerts + Dashboard
3. Report Incident + Request Help (forms)
4. Live Map
5. Response Matrix
6. Resources / Volunteers / Shelters
7. ~~Messages, Analytics~~ done · Settings still a placeholder · Emergency mode done

## Live Map (`/live-map`)

Professional emergency-management map. **All data is simulated demo data** and is labelled as such in the UI.

- **Map surface**: self-contained SVG + HTML renderer (no tile provider, API key or network needed). Pan, zoom (buttons, wheel, pinch, keyboard), fit-to-incidents, simulated/real "current location".
- **Features**: incidents, flood / fire / evacuation / safe zones, shelters, hospitals, police and fire stations, response teams, blocked roads — each with a distinct icon *and* shape / hatch pattern (never color alone).
- **Filters**: All · Incidents · Shelters · Teams · Resources · Evacuation, plus a severity filter; the Layers panel toggles individual layers and resolved incidents; a Legend explains every symbol.
- **Details**: incident panel (ID, type, severity, location, reported time, people affected, description, status, assigned team, required resources, reporter, timeline) and shelter panel (capacity, occupancy, available spaces, facilities, accessibility, medical support). Desktop = side panel; mobile = draggable bottom sheet.
- **Consistency**: map incidents and shelters are merged onto `getDashboardData()`, so IDs, severity, stage, capacity and occupancy always match the Dashboard.

### Connecting a real map / live data
- Data contract: `src/data/mapTypes.ts` (real `lat/lng`). Replace `getMapData()` in `src/data/mapData.ts` with an API call.
- Rendering: `src/components/map/MapCanvas.tsx` + `useMapView.ts` are the only files tied to the demo renderer. Swap them for Leaflet / Mapbox / Google Maps; filters, search, markers' data, panels and the page are renderer-independent.
- Filter/search rules are pure functions in `src/lib/mapFilters.ts`.

## Alert Center, Create Alert, Incident Reporting (`/alerts`, `/report-incident`)

All **mock / local state** — nothing is sent anywhere and there is no connection to real emergency services. A reload resets it.

- `store/ResponseStore.tsx` — in-memory store (alerts + incident reports) per selected community. `useDashboard` merges official alerts and reported incidents from it into the dashboard, so Dashboard stats stay consistent.
- `data/alertTypes.ts`, `data/alertData.ts` — 5-level severity (CRITICAL/HIGH/MEDIUM/LOW/INFO), alert source (OFFICIAL ALERT / COMMUNITY REPORT / UNVERIFIED REPORT), seed alerts (official ones mirror the dashboard's).
- `lib/alerts.ts` (filter/sort logic, meta), `lib/incidents.ts` (types, stage meta, validators), `lib/files.ts` (attachment validation).
- `components/alerts/` — AlertCard, AlertFilters, AlertPreview (used for the pre-publish preview AND the detail dialog), CreateAlertModal (form → preview → publish), badges.
- `components/incidents/` — IncidentForm, IncidentConfirmation, StageTracker (Reported → Under Verification → Verified → Response Assigned → Resolved; progress is simulated).
- `components/ui/FileInput.tsx` — new shared multi-file picker. `styles/alerts.css` — styles for all of the above (tokens only).

## Request Help (`/request-help`)

Simple, mobile-first assistance flow. **All simulated** — nothing is sent anywhere and there is no connection to real emergency services. A reload resets it.

- **New request** — one question per screen, large touch targets, sticky Back / Next bar: 1 Help type (Medical Assistance, Rescue, Evacuation, Food, Water, Shelter, Transportation, Missing Person, Other) → 2 Location (simulated "use my location" or typed) → 3 Number of people → 4 Urgency (CRITICAL / HIGH / MEDIUM / LOW) → 5 Special requirements (optional) → 6 Description (required only for Missing Person / Other) → 7 Photo or video (optional) → 8 Review & **SEND HELP REQUEST**.
- **Confirmation** — `HELP REQUEST #10482` (first request of a session; the next is #10483 …) with Request ID, Location, Help type, Number of people, Current status, Assigned team, Last update, and the tracker REQUEST RECEIVED ↓ VERIFIED ↓ TEAM ASSIGNED ↓ HELP ON THE WAY ↓ ASSISTANCE PROVIDED. Progress is simulated (a step every ~5 s up to "Help on the way"; a demo button completes it).
- **My requests** — previous (seeded, per community) and current requests, open ones first; tap one for the full status.
- **Dashboard link** — open help requests filed in the session are added to the dashboard's "Help requests" panel and stat cards (`HelpNeed` gained `rescue`, `missing_person`, `other`).

Files: `data/helpTypes.ts` (types), `data/helpData.ts` (seeded history), `lib/help.ts` (labels/icons, validation per step, stage logic, `HELP_STEP_MS`), `store/ResponseStore.tsx` (`helpRequests`, `submitHelp`, `advanceHelpRequest`, demo clock), `components/help/` (`HelpWizard`, `HelpRequestDetail`, `HelpTracker`, `MyRequests`, `badges`), `pages/RequestHelpPage.tsx`, `styles/help.css`. `FileInput` got optional `large` / `buttonLabel` props (defaults unchanged).

## Response Matrix (`/response-matrix`)

Kanban board for coordinating incidents. **All mock / in-memory** — nothing is sent to real responders; a reload resets it.

- **Columns**: REPORTED → VERIFIED → PRIORITIZED → TEAM ASSIGNED → RESPONDING → ON SITE → ASSISTANCE PROVIDED → RESOLVED. Cards show ID, hazard type, location, severity, people affected, assigned team, resources and time since report. Critical priority = heavy red edge + tinted card + CRITICAL badge (never colour alone).
- **Moving incidents**: drag and drop (pointer) **or** the "Move to…" menu on every card **or** Update status in the detail panel. TEAM ASSIGNED / RESPONDING / ON SITE / ASSISTANCE PROVIDED need an assigned team; if none, the incident opens on the team form and choosing a team completes the move. Assigning a team to a PRIORITIZED incident moves it to TEAM ASSIGNED.
- **Detail panel** (shared `Modal size="drawer"`): actions (assign team, assign resources, change priority, add note, update status, resolve), incident details, 8-step timeline + activity log, related live alerts (same hazard type). Resolved incidents can be reopened with Update status.
- **Responsive**: ≥768px horizontal board (scrolls sideways when narrower than 8 columns); <768px tabs, one status at a time.
- **Board summary**: total, critical (open, critical priority), responding, on site, resolved — whole community, not affected by the search/priority filters.

### Shared state (no duplicate incident data)
- Base incidents are the Dashboard's (`getDashboardData`), enriched with Live Map details (`getMapData`: description, team, resources, reporter, stage times) and incidents filed on Report Incident — see `lib/matrixBuild.ts`. They are never copied into a second store.
- Coordinator changes are one layer in `store/ResponseStore.tsx`: `incidentOps[id]` (`IncidentOps` in `data/matrixTypes.ts`) with actions `moveIncident`, `setIncidentPriority`, `assignTeam`, `unassignTeam`, `setIncidentResources`, `addIncidentNote`.
- `mergeIntoDashboard` applies them: stage, severity (← priority), note, and "Recent activity" entries (team assigned, resolved, resources assigned). Report Incident's tracker follows the matrix (stage + assigned team), and the demo tracker's forward steps move the matrix.
- `lib/matrixCore.ts` is pure (no React/icons): vocabulary, status↔dashboard/report mappings, move rules, layering, summary. `lib/matrixBuild.ts` builds base incidents; `hooks/useMatrix.ts` combines them for the page.
- **Priority vs severity**: severity is what was reported (never edited); priority starts equal to it and is what coordinators change. The Dashboard displays priority as the incident's severity.

### Not connected yet
- The **Live Map** still reads its own static dataset, so it does not reflect Matrix changes (it would need the same `incidentOps` layer; its `[data]` reset effect should first be keyed on community id).
- Assigning resources does not draw down Dashboard stock levels; teams are a name list (no availability model).

## Resources (`/resources`) and Shelters (`/shelters`)

Both are **mock / in-memory** (a reload resets them) and both reuse the data the Dashboard and Live Map already use.

### Resources
- **Inventory** (`data/resourceData.ts`, per community): ambulances, rescue vehicles, medical supplies, food, drinking water, rescue equipment, emergency personnel. Each line has Quantity, Available, Deployed, Status and Location.
- **Numbers**: *Quantity* = held; *Available* = quantity − out of service − reserved; *Deployed* = out in the field; *Remaining* = available − deployed (what can still be assigned). Water example: 3,240 L available, 1,820 L deployed, 1,420 L remaining.
- **Status** (derived in `lib/resourceCore.ts`): OUT OF SERVICE (all units), DEPLOYED (nothing remaining, some deployed), RESERVED (nothing remaining, all held back), LOW STOCK (remaining ≤ 25% of in-service quantity, per-line `lowAt`), otherwise AVAILABLE.
- **Visuals/warnings**: stacked utilization bar (deployed | reserved | out of service | remaining, repeated as text), category tiles (double as filters), low-stock banner + per-card warnings.
- **Interactions**: assign to an open incident (validated against remaining stock), release an assignment, update quantity / reserved / out of service (validated), search + category + status filters.
- **Shared state**: edits and assignments live in `ResponseStore` (`resourceAdjust`, `allocations`). The Dashboard's four "Critical resources" are totals of the same inventory lines (a test checks they match for every community). An assignment also appears on the incident in the Response Matrix ("From inventory", released on the Resources page) and in the Dashboard's activity.

### Shelters
- Same shelters as the Dashboard and Live Map (same ids). The page combines the Dashboard's shelter data (so changes are already applied) with the map's details (facilities, accessibility, medical support) and contacts from `data/shelterData.ts`.
- **Status**: OPEN, NEAR CAPACITY (≥ 85%), FULL, CLOSED (the Dashboard/Live Map call a closed shelter "Standby").
- **Interactions**: check people in/out (validated against spaces/occupants), open a closed shelter, close an empty one, filters (status, accessibility, medical support, facilities, only-with-space, search). On phones the filters sit behind a Filters button.
- **Shared state**: `shelterOps` in `ResponseStore`. The Dashboard (shelter list, stats, activity) and the **Live Map** (markers and detail panel) show the changes. "View on map" opens `/live-map?shelter=<id>` with that shelter selected; the map's shelter panel links back to Shelters.
- The Dashboard's "people needing shelter" (help requests) is compared with available spaces in the Shelters summary.

### Not covered
- Resources are not tied to the Live Map; personnel here are headcounts, separate from the Volunteers roster.

## Volunteers (`/volunteers`)

**Mock / in-memory** (a reload resets it). Nobody is contacted or dispatched.

- **Roster** (`data/volunteerData.ts`, per community: Riverside 30, Hillcrest 14, Harbor 10). Each volunteer has name, skills (first = primary), location, **availability**, **status** and current assignment. Skills: Medical, Search & Rescue, First Aid, Logistics, Transportation, Communications, Food Distribution, Technical Support.
- **Status** — AVAILABLE (ready, unassigned) · ASSIGNED (has a task) · ON DUTY (working it) · OFFLINE. **Availability** — All day, Daytime shift, Evening & overnight, On call, Unavailable. `Unavailable` and OFFLINE always go together.
- **Search + filters**: free text (name, skill, location, assignment, team), status, availability, and skill tiles (multi-select, match any; each tile shows free/total).
- **Actions** on every card: **Assign** (any open incident from the Response Matrix or open shelter from the Dashboard; reassign allowed; ON DUTY / OFFLINE volunteers are blocked with the reason shown), **Contact** (message into the Communication Center, or a simulated call), **Availability** menu, **View details** (profile, certifications, status actions: Start duty / Release / Mark offline / Bring online).
- **Teams** tab: create / edit / disband response teams (2–12 members, one team per volunteer, leader required, unique names), **assign a whole team** (ready members are sent; ON DUTY and OFFLINE members are skipped and listed), release, and open the **team chat**. Seeded Riverside teams use the same names as the Live Map (Volunteer Team 6 → INC-2418, Volunteer Team 3 → Riverside Community Center).
- `lib/volunteerCore.ts` holds every rule as pure functions returning `{ state, result }`; `store/VolunteerStore.tsx` applies them and returns the result synchronously (state mirrored in a ref).
- **Shared with the rest of the app**: assigning to an incident writes a note on that incident in the Response Matrix; the Dashboard's *Volunteers available* card moves with roster changes (`volunteerDelta` — the Dashboard's totals are larger than the demo roster, so changes are applied as a delta in `hooks/useDashboard.ts`).

## Messages — Emergency Communication Center (`/messages`)

**Mock / in-memory.** No SMS, radio, e-mail or push; attachments are not uploaded.

- **Conversations**: Broadcasts, Team chats (one per volunteer team), Incident chats (open incidents of the Response Matrix) and direct Volunteer chats. List with search, type filters, unread counts, last message preview and highest unread priority; conversations with an unread EMERGENCY sort first and are tinted. Desktop = list + thread; <900px = one pane with a Back button.
- **Priority**: NORMAL / IMPORTANT / URGENT / EMERGENCY, chosen per message (icon + word, never colour alone). EMERGENCY messages get a red header strip, a 3 px border and larger text; sending one needs a confirmation step (a checkbox in the broadcast dialog).
- **Broadcast**: audience = all volunteers, available, on duty, team leaders (recipient counts come from the roster); delivered into the Broadcasts thread.
- **Attachments** (images, PDF, Word, Excel, text, CSV; up to 5 files, 10 MB — validated with `lib/files.ts`, chips only) and **location sharing** (current position, open incidents, shelters; same coordinates as the Live Map; shelters link to `/live-map?shelter=<id>`).
- Direct chats get a simulated reply ~2 s later (none if the volunteer is OFFLINE; a delivery notice is shown instead).
- Deep link: `/messages?c=<id>` where id is `broadcast:<community>`, `team:<teamId>`, `incident:<INC-id>` or `dm:<volunteerId>`. The sidebar shows an unread badge on Messages.
- Files: `data/commsTypes.ts`, `data/commsData.ts` (seeds), `lib/commsCore.ts` (pure rules), `lib/commsPlaces.ts`, `store/CommsStore.tsx`, `components/comms/`, `styles/messages.css`.

### Not connected yet
- Volunteer assignments are not released when an incident is resolved, and the Live Map does not show volunteer positions.
- Volunteers cannot be added/removed (roster is seed data); team chats disappear when a team is disbanded.
- The Dashboard's *Response teams active* card is unchanged by volunteer teams.

## Analytics (`/analytics`)

**Simulated data, labelled DEMO DATA** (badge + banner). Nothing is stored; the dataset is generated deterministically on first visit (~140 ms).

- **KPIs** (with change vs the previous period of equal length): incidents, average verification / response / resolution time (median and 90th percentile shown), people assisted, volunteer deployments. Wording carries the meaning ("11% slower than the previous 30 days"); arrows are never the only signal.
- **Charts** (all SVG/HTML, no chart library): incidents over time (stacked by severity), verification + response time, resolution time, people assisted (by type of help), volunteer deployment (by role), resource utilization, shelter occupancy (+ per shelter), incident types, severity mix (donut), geographic hotspots (schematic density map + ranked areas). Series are told apart by colour **and** fill pattern, labelled in a legend and in tooltips; every chart has a **View as table** disclosure with the exact values.
- **Filters**: date range (7 / 30 / 90 days or custom, validated), disaster type, location (community) + area, severity. All charts and KPIs respond. The location follows the header community selector. Shelter occupancy follows only date + location (it is a state, not a count of incidents). Time buckets switch from days to weeks above 45 days.
- **Definitions**: verification = report → verified; response = report → first team on site; resolution = report → resolved (open incidents are not averaged). Resource utilization = share of inventory out in the field, measured per hour from first arrival to resolution; bar = average of each day's busiest hour, tick = busiest hour, 85% marks high strain. Volunteer deployment counts one volunteer sent to one incident.
- **Consistency**: shelters and inventory sizes come from the same data as the Shelters/Resources pages, and today's total shelter occupancy equals the Dashboard's.
- Files: `data/analyticsTypes.ts` (contract), `data/analyticsData.ts` (generator), `lib/analyticsCore.ts` (pure rules), `components/analytics/` (+ `charts/`), `pages/AnalyticsPage.tsx`, `styles/analytics.css`, new shared `components/ui/Segmented.tsx`.
- Self-check: `npx tsx scripts/check-analytics.ts` verifies that every chart total reconciles with the KPIs across 240 filter combinations.
- **Not connected yet**: the historical dataset is separate from incidents created in the Response Matrix during a session; no export.

## Emergency mode (global)

A header switch (**Emergency mode OFF/ON**, `role="switch"`) and a "Switch to emergency mode" button on the Dashboard when the community is in emergency or elevated status. Turning it **on is one tap**; turning it **off asks for confirmation**. The choice is remembered in `localStorage` (`cdarm-emergency-mode`). It only changes how information is shown; it does not send alerts or contact anyone.

When on (`<html data-emergency="on">`):
- A **persistent status bar** on every page: COMMUNITY STATUS / ACTIVE EMERGENCY, the community, four live counts (critical alerts, critical incidents, people needing help, shelter spaces free) and an exit button. If the community's declared status is not an emergency, the bar says it was turned on manually.
- `/` shows the **Emergency overview**, in priority order: 1 Critical alerts, 2 People needing help, 3 Live map (the real map renderer, filtered to incidents / shelters / teams), 4 Response teams, 5 Shelters, 6 Resources, 7 Communications. One column on phones, same order left-to-right on wide screens.
- Navigation is re-ordered by priority with the other pages under **More tools**; every route still works. The search box is hidden.
- Stronger contrast (text and borders; banner is white on dark red, all pairs >= 6:1), slightly larger type, thicker borders and focus rings.
- **No flashing or pulsing**: pulsing dots and map markers become static rings; nothing animates in a loop.
- When off, the app is exactly the normal interface (the Dashboard's "Emergency mode" pill reads OFF, or STANDBY for elevated communities, and offers the switch).
- Files: `layout/EmergencyModeContext.tsx`, `components/emergency/` (`EmergencyToggle`, `EmergencyStatusBar`, `EmergencyOverview`, `EmergencySections`, `EmergencyMap`), `styles/emergency.css` + the emergency block at the end of `tokens.css`.


## Integration, quality and shared state (final pass)

**One source of truth.** Pages do not keep their own copies of incidents, shelters, resources or volunteers. Base demo data
lives in `data/*` and everything a user changes lives in a store (`ResponseStore`, `VolunteerStore`, `CommsStore`):

| Change | Where it shows up |
| --- | --- |
| New alert (Alerts) | Alert Center, Dashboard (active alerts, critical panel), bell menu, search |
| Incident status / priority / team (Response Matrix) | Dashboard (counts, critical panel, activity), Report Incident tracker, notifications |
| Report an incident | Response Matrix card, Dashboard, search; the citizen tracker uses the same 8 steps as the matrix |
| Help request stage | Dashboard "people needing help" (counts open requests), My requests |
| Shelter check-in / open / close | Dashboard, Live Map markers and panel, notifications |
| Resource assignment / stock edit | Resources, the incident's resource list, Dashboard "critical resources" and activity |
| Volunteer changes | Dashboard volunteer totals are counted from the same roster as the Volunteers page |

**Incident workflow (8 steps)** Reported → Verified → Prioritized → Team Assigned → Dispatched → On Site → Assistance Provided → Resolved.
The Response Matrix, the Report Incident tracker and the Dashboard all read `MatrixStatus` (`lib/matrixCore.ts`). The demo desk moves a new
report up to Team Assigned by itself; later steps are advanced in the Response Matrix (or with the demo button on the tracker).
Moving an incident to Resolved always asks for confirmation (with an optional note).

**Help request workflow (5 stages)** Request received → Verified → Team assigned → Help on the way → Assistance provided.

**Header.** Search finds alerts, incidents, shelters, resources and volunteers and opens the page with `?q=` pre-filled. The bell menu is built
from live state (critical alerts, critical incidents without a team, unread messages, low stock, shelters near capacity); Settings chooses what appears.

**Settings** (`/settings`): theme, community, emergency mode, notification choices (stored in this browser), reset of demo data (with confirmation).

**Robustness.** `ErrorBoundary` wraps every page (and the whole app): a page that throws, or a page chunk that fails to load, shows an error state
with retry instead of a blank screen, and the error clears when you navigate. Pages have loading (Suspense), empty (no matches), error (form validation,
failed send) and confirmation states for risky actions (resolve, close shelter, disband team, exit emergency mode, reset demo data, broadcasts).

**Accessibility.** Skip link is the first focus stop; focus moves to the page only on later navigations; every control has a name; status is always icon + text;
modals use native `<dialog>` (focus trap, Esc, focus return); heading levels do not skip; reduced motion is respected.

**Demo data.** Every page says its data is simulated; nothing contacts real services. State is in memory (a reload resets it), except theme,
emergency mode and notification choices.

### Checks
```bash
npm run typecheck         # tsc --noEmit
npm run build
npx tsx scripts/check-analytics.ts   # analytics consistency (34k checks)
```

## Team Member Dashboard (`/`, role "Team member")

Added in the Team Member Dashboard session. The Coordinator Dashboard is unchanged.

- **Role framework**: `lib/roles.ts` (roles + permissions, `can()`), `layout/RoleContext.tsx`, `layout/RoleGuard.tsx`. Roles now come from approved Supabase memberships; the account menu does not switch roles.
- **Route `/`** renders `components/teammember/TeamMemberDashboard.tsx` for team members (always, also in emergency mode), the coordinator dashboards otherwise.
- **Shows only what is assigned to the member's team**: region and post, incidents (Response Matrix), help requests the coordinator gave to the team, relevant alerts (with the reason),
  team members / partner teams / resources, team chat (own team only + latest broadcast), progress updates and recent activity, and a "Needs your attention" task list. Rules are pure in `lib/teamMember.ts`; state in `hooks/useTeamMember.ts` (same stores as the coordinator pages).
- **Allowed actions**: post a note, move an own incident ONE field step (responding → on site → assistance provided, never to resolved), mark an own request on the way / provided, chat (no EMERGENCY priority),
  start duty / go offline, escalate to the coordinator (activity feed + team chat, `CoordinatorStore.escalate`). Each action re-checks role and assignment.
- **Not allowed (coordinator-only)**: assign teams, priority, resolve, create alerts, verify, broadcast, resources, roster. Coordinator-only pages (Alerts, Response Matrix, Resources, Volunteers, Shelters, Messages, Analytics) are hidden and blocked for team members; edit `roles` in `navigation.ts` to change that.
- **Demo vs live**: `lib/dataSource.ts` (`DATA_SOURCE`). Demo = info banner, DEMO DATA badges, dashed panels. Set `'live'` once a backend exists.
- **Navigation is URL-driven**: `?incident=ID`, `?request=ID`, `?alert=ID`, `?escalate=1[&for=ID]`. Items not assigned to the member open nothing and show a notice.
- **Demo members**: the sample roster is fictional. The application no longer selects a demo volunteer for an authenticated user; until backend user-to-team assignment is connected, unmapped accounts see an empty team state.
- **Tests**: `npm test` (vitest + Testing Library): role rules, assignment filtering, tasks, click-through navigation/actions, authentication adapter and login-first routing.

## Database security (Session 18)

The archive remains a demo with no live Supabase connection. A first-pass Supabase schema, trusted membership model, explicit RLS policies, private verification-document bucket rules, audit triggers, and deployment verification checklist are in [`SECURITY.md`](./SECURITY.md) and [`supabase/migrations/202611060001_security_roles_rls.sql`](./supabase/migrations/202611060001_security_roles_rls.sql). Review the production assumptions before applying the migration.

## Login-first authentication (Session 19)

The site now opens at `/login`. Approved operational routes render only after Supabase Auth restores/signs in a session **and** an active, verified backend membership is read under RLS. The client never accepts a role choice. `/request-help` remains public and hides request history. The role routing and dashboard integration boundary are documented below.

### Supabase setup

1. Create a Supabase project and enable email/password authentication with email confirmation. In Auth URL configuration, allow the deployed origin plus `/auth/callback` for password reset and email verification.
2. Apply migrations `202611060001_security_roles_rls.sql` through `202611060005_account_profile.sql` in numeric order. The enum migration must commit before the registration migration. Review all migrations against the target project first.
3. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project's URL and publishable/anon key. Restart the dev server after changing environment values. Never use a `service_role` key in any `VITE_*` variable.
4. A trusted operator must create the organization/community, then provision the first coordinator through the service-side bootstrap function or a trusted database operator workflow. Never call it from the browser. Users without active, verified membership cannot enter role dashboards.
5. Deploy `supabase/functions/register-application` and configure server secrets `APP_SITE_URL`, `APP_SUPABASE_ADMIN_KEY` (service-role/secret key, Edge Function only), `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, and `REGISTRATION_RATE_LIMIT_SALT`. Configure verified email sending and the `/auth/callback` redirect.
6. Trusted administrators must approve/open organizations, communities, and shelters, mark teams accepting members, and bootstrap the first coordinator from a trusted environment. Run `npm ci`, `npm run typecheck`, `npm run build`, and `npm test`. Run cross-tenant/registration RLS checks against staging with separate JWT users.

Password reset sends a recovery email to `/auth/callback`; the callback updates the password and returns to sign-in. Supabase email confirmation callback tokens are accepted and the membership gate still applies. Invalid credentials, expired refresh sessions, missing configuration, unverified email, pending approval and suspension have separate user-facing states.

Session 19 verification in this workspace: `pnpm typecheck` passed; `pnpm build` passed; `pnpm test` passed (4 test files, 34 tests). Session 20 registration tests and checks are described in `supabase/REGISTRATION_VERIFICATION.md`. They use mocked Auth/REST responses; no live project is configured, so they do not confirm credentials, email delivery, redirects, storage access, or database policies against a deployed Supabase project.

## Role applications and role routing (Sessions 20–21)

The public registration page now submits `coordinator_team`, `rescue_team`, `volunteer`, `shelter_manager`, `resource_provider`, and existing `team_member` (labelled Field team member). Public coordinator registration is intentionally unavailable. Applicants create an email-confirmation account and an application through a server-side Edge Function; approval history and private supporting documents are database/storage-backed. The application status page is available to authenticated applicants, including those without an approved membership. `/request-help` remains public and does not require registration.

The public form does not grant an operational role. A scoped coordinator must review the application through the database function, or a trusted operator must use the one-time bootstrap path for the first coordinator. Authenticated routing reads a verified active membership and routes each approved role to its own dashboard path. A manually entered dashboard path for another role is denied. Pending and rejected applicants see their private status, suspended and unsupported roles are denied, and the account page reads/writes self-only profile details under RLS.

The existing coordinator and field-team dashboards remain demos. Coordinator-team, rescue-team, volunteer, shelter-manager, and provider routes currently render restricted role-specific shells; their live operational records and assignment tools have not yet been built or connected. The account profile fields added in Session 21 store phone, emergency contact, and notification preferences in the self-only profile row. See `supabase/REGISTRATION_VERIFICATION.md` and the Session 21 section in `SECURITY.md` for administrator setup and staging checks. Nothing should be treated as live dispatch until the Supabase project, Edge Function secrets, email provider, approved scopes, policies, and role-specific data integrations are configured and verified.

### Current integration boundary

This archive has no Supabase project URL/key and was not tested against a live project. Auth endpoints use Supabase Auth REST and the membership query uses the Session 18/19 schema. The existing operational stores are still simulated and are not connected to protected Supabase records. Team member demo assignments do not yet map to authenticated user UUIDs. The no-login emergency form is reachable but still stores demo data in memory; do not present it as a live dispatch channel until a server-side, rate-limited public intake endpoint is deployed and tested.
