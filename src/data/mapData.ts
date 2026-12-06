/**
 * DEMO / SIMULATED MAP DATA — every place, coordinate, person and number is fictional.
 *
 * Consistency with the dashboard: incidents and shelters are built by *merging* geographic/detail extras onto
 * `getDashboardData()`, so IDs, severity, stage, people affected, capacity and occupancy cannot drift apart.
 * Coordinates are real lat/lng (fictional location), authored as metres east/north of the community center.
 * To go live, replace `getMapData()` with an API call returning `MapDataset` (see mapTypes.ts).
 */
import { getDashboardData } from './dashboardData';
import type { ResponseStage } from './dashboardTypes';
import type {
  BaseMap, LatLng, MapBlockedRoad, MapDataset, MapFacility, MapIncident, MapShelter, MapTeam, MapZone, RequiredResource, TimelineEntry,
} from './mapTypes';
import { makeProjection } from '@/components/map/geo';

const NOW = Date.now();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000);

type M = (e: number, n: number) => LatLng;
type XY = [number, number];

/* ───────────── geometry helpers (metres) ───────────── */
function rng(seed: number) { // mulberry32: stable "random" so the base map never changes between renders
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ring = (m: M, pts: XY[]) => pts.map(([e, n]) => m(e, n));
const line = ring;
const circle = (m: M, e: number, n: number, r: number, steps = 28) => Array.from({ length: steps }, (_, i) => { const a = (i / steps) * Math.PI * 2; return m(e + Math.cos(a) * r, n + Math.sin(a) * r); });
function blob(m: M, e: number, n: number, rx: number, ry: number, seed: number, steps = 22) {
  const r = rng(seed);
  return Array.from({ length: steps }, (_, i) => { const a = (i / steps) * Math.PI * 2; const k = 0.82 + r() * 0.36; return m(e + Math.cos(a) * rx * k, n + Math.sin(a) * ry * k); });
}
/** Band along a north–south centerline: x = center(n); `west`/`east` are offsets (negative = other side). */
function ribbon(m: M, center: (n: number) => number, n0: number, n1: number, west: number, east: number, wobble = 0, steps = 40) {
  const ns = Array.from({ length: steps + 1 }, (_, i) => n0 + ((n1 - n0) * i) / steps);
  const k = (n: number) => 1 + wobble * Math.sin(n / 310) + wobble * 0.6 * Math.sin(n / 143 + 1);
  return [...ns.map((n) => m(center(n) - west * k(n), n)), ...[...ns].reverse().map((n) => m(center(n) + east * k(n), n))];
}
function minorGrid(m: M, hw: number, hh: number, seed: number, gap = 230, angle = 0): LatLng[][] {
  const r = rng(seed), out: LatLng[][] = [];
  const rot = (e: number, n: number): XY => [e * Math.cos(angle) - n * Math.sin(angle), e * Math.sin(angle) + n * Math.cos(angle)];
  for (let n = -hh - 400; n < hh + 400; n += gap * (0.7 + r() * 0.7)) out.push(line(m, [rot(-hw - 600, n), rot(hw + 600, n + (r() - 0.5) * 60)]));
  for (let e = -hw - 400; e < hw + 400; e += gap * (0.8 + r() * 0.8)) out.push(line(m, [rot(e, -hh - 600), rot(e + (r() - 0.5) * 60, hh + 600)]));
  return out;
}

/* ───────────── shared builders (merge extras onto dashboard data) ───────────── */
interface IncExtra { at: XY; description: string; team?: string; resources: [string, number, RequiredResource['state']][]; reporter: [string, string] }

const STAGE_FRAC: Record<ResponseStage, number> = { reported: 0, verified: 0.12, assigned: 0.3, responding: 0.5, on_site: 0.75, resolved: 0.95 };
const STAGES: ResponseStage[] = ['reported', 'verified', 'assigned', 'responding', 'on_site', 'resolved'];

function timelineFor(reportedAt: Date, stage: ResponseStage, x: IncExtra): TimelineEntry[] {
  const elapsed = Math.max(0, NOW - reportedAt.getTime());
  const at = (s: ResponseStage) => new Date(reportedAt.getTime() + elapsed * STAGE_FRAC[s]);
  const team = x.team ?? 'Response team';
  const label: Record<ResponseStage, [string, string]> = {
    reported: ['Incident reported', `${x.reporter[1]} · ${x.reporter[0]}`],
    verified: ['Verified by dispatch', 'Details confirmed with the reporter'],
    assigned: ['Team assigned', `${team} assigned`],
    responding: ['Team responding', `${team} dispatched to the scene`],
    on_site: ['Team on site', `${team} arrived and is working`],
    resolved: ['Incident resolved', 'Scene cleared and incident closed'],
  };
  return STAGES.slice(0, STAGES.indexOf(stage) + 1).map((s) => ({ at: at(s), label: label[s][0], detail: label[s][1] }));
}

function buildIncidents(communityId: string, m: M, extras: Record<string, IncExtra>): MapIncident[] {
  return getDashboardData(communityId).incidents.flatMap((i): MapIncident[] => {
    const x = extras[i.id];
    if (!x) return [];
    return [{
      kind: 'incident', id: i.id, type: i.type, category: i.category, severity: i.severity, stage: i.stage, location: i.location,
      position: m(...x.at), reportedAt: i.reportedAt, peopleAffected: i.peopleAffected, description: x.description, note: i.note,
      assignedTeam: x.team, requiredResources: x.resources.map(([name, quantity, state]) => ({ name, quantity, state })),
      reporter: { name: x.reporter[0], channel: x.reporter[1] }, timeline: timelineFor(i.reportedAt, i.stage, x),
    }];
  });
}

interface ShelterExtra { at: XY; facilities: string[]; accessibility: string[]; medical: MapShelter['medical'] }
function buildShelters(communityId: string, m: M, extras: Record<string, ShelterExtra>): MapShelter[] {
  return getDashboardData(communityId).shelters.flatMap((s): MapShelter[] => {
    const x = extras[s.id];
    return x ? [{ ...s, kind: 'shelter', position: m(...x.at), facilities: x.facilities, accessibility: x.accessibility, medical: x.medical }] : [];
  });
}

const FAC = (id: string, kind: MapFacility['kind'], name: string, address: string, m: M, at: XY, status: MapFacility['status'], note: string): MapFacility =>
  ({ kind, id, name, address, position: m(...at), status, note });
const TEAM = (id: string, name: string, teamType: MapTeam['teamType'], status: MapTeam['status'], m: M, at: XY, members: number, note: string, assignedIncidentId?: string): MapTeam =>
  ({ kind: 'team', id, name, teamType, status, position: m(...at), members, note, assignedIncidentId });
const ROAD = (id: string, name: string, severity: MapBlockedRoad['severity'], m: M, pts: XY[], reason: string, minutes: number, detour: string, incidentId?: string): MapBlockedRoad =>
  ({ kind: 'blocked_road', id, name, severity, path: line(m, pts), reason, since: ago(minutes), detour, incidentId });
const ZONE = (z: Omit<MapZone, 'updatedAt'> & { minutes: number }): MapZone => { const { minutes, ...rest } = z; return { ...rest, updatedAt: ago(minutes) }; };

/* ═════════════ Riverside District — ACTIVE EMERGENCY ═════════════ */
function riverside(): MapDataset {
  const center: LatLng = { lat: 38.9072, lng: -94.3318 }; // fictional location
  const hw = 3000, hh = 2000;
  const m: M = makeProjection(center, hw, hh).fromMeters;
  const river = (n: number) => 800 + 250 * Math.sin(n / 900);
  const canal = (n: number) => river(n) + 300;
  const along = (f: (n: number) => number, ns: number[]): XY[] => ns.map((n) => [f(n), n]);

  const base: BaseMap = {
    water: [ribbon(m, river, -2300, 2300, 115, 115, 0.12, 60)],
    parks: [blob(m, -300, 1000, 330, 230, 3), blob(m, -250, 60, 190, 150, 5), blob(m, 1500, -1100, 420, 150, 8), blob(m, -2000, 1500, 260, 200, 11)],
    contours: [1, 2, 3, 4].map((k) => blob(m, -2000, 1700, 330 * k, 230 * k, 20 + k, 26)),
    minorRoads: minorGrid(m, hw, hh, 7, 240, 0.05),
    majorRoads: [
      { name: 'Main Street', path: line(m, [[-3000, -40], [-1000, -20], [0, 0], [600, 10]]) },
      { name: 'Main Street Bridge', path: line(m, [[600, 10], [800, 15], [1010, 12]]), bridge: true },
      { name: 'Main Street', path: line(m, [[1010, 12], [2000, 30], [3000, 80]]) },
      { name: 'Mill Street', path: line(m, [[-3000, 250], [-800, 250], [600, 250]]) },
      { name: 'Mill Street Bridge', path: line(m, [[600, 250], [870, 250], [1130, 250]]), bridge: true },
      { name: 'Mill Street', path: line(m, [[1130, 250], [3000, 262]]) },
      { name: 'Canal Road', path: line(m, along(canal, [-2100, -1600, -1200, -800, -400, 0, 400, 800, 1200, 1600, 2100])) },
      { name: 'Northgate Road', path: line(m, [[300, -2100], [285, 0], [330, 1000], [350, 2100]]) },
      { name: 'Willow Avenue', path: line(m, [[1300, -150], [1700, -100], [2400, -200], [3000, -210]]) },
      { name: 'Birch Lane', path: line(m, [[-1100, -900], [-700, -300], [-500, 200]]) },
      { name: 'Linden Park Road', path: line(m, [[-1000, 1500], [-300, 900], [200, 700]]) },
    ],
    labels: [
      { text: 'Mill River', at: m(river(1350) + 10, 1350), kind: 'water' }, { text: 'Mill River', at: m(river(-1500), -1500), kind: 'water' },
      { text: 'Eastbank', at: m(1700, 1000), kind: 'district' }, { text: 'Downtown', at: m(-450, -450), kind: 'district' },
      { text: 'Northgate', at: m(700, 1500), kind: 'district' }, { text: 'West End', at: m(-1800, -150), kind: 'district' },
      { text: 'Linden Park', at: m(-300, 1000), kind: 'park' },
    ],
  };

  const incidents = buildIncidents('riverside', m, {
    'INC-2431': { at: [canal(-250), -250], description: 'Vehicle stalled in rising water at the Canal Road underpass. Occupants are on the roof and water is still rising about 5 cm every 10 minutes.',
      resources: [['Inflatable rescue boat', 1, 'needed'], ['Swift-water technicians', 4, 'needed'], ['Dewatering pump', 1, 'requested']], reporter: ['Passing motorist', 'Emergency phone line (demo)'] },
    'INC-2428': { at: [1450, 150], description: 'Residents on upper floors of Block C cannot leave; the ground floor and stairwells are flooded. At least two people use wheelchairs.',
      resources: [['Rescue boats', 2, 'needed'], ['Swift-water technicians', 6, 'needed'], ['Medical team', 1, 'requested']], reporter: ['Maria Alvarez (resident)', 'Community app'] },
    'INC-2425': { at: [1250, 600], team: 'Ambulance 3', description: 'Care home with 23 residents, many bedridden, is cut off by water. Power is on a backup generator with roughly 3 hours of fuel left.',
      resources: [['Ambulances', 4, 'requested'], ['Medical transport bus', 1, 'requested'], ['Generator fuel (L)', 200, 'needed']], reporter: ['Facility manager', 'Emergency phone line (demo)'] },
    'INC-2422': { at: [1700, -100], team: 'Rescue Team 2', description: 'Nine residents are stranded on first-floor roofs along Willow Avenue. Current is moderate; a boat approach from the east is possible.',
      resources: [['Rescue boat', 2, 'assigned'], ['Life jackets', 12, 'assigned'], ['Blankets', 20, 'requested']], reporter: ['Volunteer Team 5', 'Field report'] },
    'INC-2419': { at: [440, -1330], team: 'Hazmat Unit 1', description: 'Equipment failure at the water treatment plant released chlorine gas. A 500 m shelter-in-place order is active; monitoring shows concentrations falling slowly.',
      resources: [['Hazmat unit', 1, 'assigned'], ['Gas detectors', 6, 'assigned'], ['Decontamination tent', 1, 'requested']], reporter: ['Plant operator', 'Automated alarm'] },
    'INC-2416': { at: [-300, 900], team: 'Rescue Team 4', description: 'Landslide of saturated soil blocked a car on Linden Park Road. Four people are trapped; crews are using hand tools and shoring.',
      resources: [['Rescue team', 1, 'assigned'], ['Shoring equipment', 1, 'assigned'], ['Heavy loader', 1, 'requested']], reporter: ['Resident', 'Community app'] },
    'INC-2427': { at: [-700, -300], description: 'Pole snapped in the wind and a live line is across Birch Lane. Eighteen homes are without power; a fire/ignition hazard zone is marked.',
      resources: [['Utility line crew', 1, 'needed'], ['Traffic barriers', 6, 'needed']], reporter: ['Police patrol', 'Radio report'] },
    'INC-2424': { at: [700, 250], team: 'Public Works Crew 1', description: 'Floodwater is over the western approach to Mill Street Bridge, cutting the main east–west link. Roughly 40 vehicles are diverted per hour.',
      resources: [['Road barriers', 10, 'assigned'], ['Traffic officers', 2, 'requested'], ['Signage', 6, 'assigned']], reporter: ['Public Works inspector', 'Field inspection'] },
    'INC-2421': { at: [-1200, 400], team: 'Ambulance 1', description: 'Adult with chest pain; road access is limited by debris. Neighbors are providing first aid and a defibrillator is on scene.',
      resources: [['Ambulance', 1, 'assigned'], ['Paramedic', 2, 'assigned']], reporter: ['Neighbor', 'Emergency phone line (demo)'] },
    'INC-2418': { at: [-100, -100], team: 'Volunteer Team 6', description: 'Door-to-door welfare checks for 11 older residents who have not answered phone calls. Elevators are out of service.',
      resources: [['Volunteers', 6, 'assigned'], ['Flashlights', 12, 'assigned'], ['Evacuation chairs', 2, 'requested']], reporter: ['Building manager', 'Community app'] },
    'INC-2430': { at: [1900, 800], description: 'Shallow water entering ground-floor homes on Maple Court. No one is in immediate danger; residents are moving belongings upstairs.',
      resources: [['Sandbags', 150, 'needed'], ['Pump', 1, 'needed']], reporter: ['Resident', 'Community app'] },
    'INC-2429': { at: [-1600, -700], description: 'Large tree across Cedar Avenue. One lane is passable on foot only; no injuries or property damage reported.',
      resources: [['Chainsaw crew', 1, 'needed']], reporter: ['Resident', 'Community app'] },
    'INC-2420': { at: [342, 1650], team: 'Public Works Crew 2', description: 'Branches and mud washed across North Gate Road, the evacuation route to the Northgate shelter. Crew is clearing one lane first.',
      resources: [['Loader', 1, 'assigned'], ['Dump truck', 1, 'assigned']], reporter: ['Police patrol', 'Radio report'] },
    'INC-2412': { at: [-500, 300], team: 'Ambulance 2', description: 'Student injured at school during storm closure. Patient transported; incident closed.',
      resources: [], reporter: ['School staff', 'Emergency phone line (demo)'] },
    'INC-2409': { at: [-800, -500], team: 'Utility crew 4', description: 'Neighborhood outage after a transformer fault; power restored by the utility.',
      resources: [], reporter: ['Utility alert', 'Automated alarm'] },
    'INC-2406': { at: [-1000, 900], team: 'Public Works Crew 3', description: 'Fallen tree removed from Elm Street; road reopened.',
      resources: [], reporter: ['Resident', 'Community app'] },
  });

  const shelters = buildShelters('riverside', m, {
    'S-1': { at: [-150, 100], facilities: ['Cots & blankets', 'Hot meals', 'Showers', 'Charging stations', 'Pet area', 'Wi-Fi'], accessibility: ['Step-free entrance', 'Accessible restrooms', 'Quiet room'], medical: { level: 'basic', summary: 'First-aid station staffed by 2 nurses; oxygen available' } },
    'S-2': { at: [350, 1550], facilities: ['Cots & blankets', 'Kitchen', 'Showers', 'Pet area', 'Charging stations'], accessibility: ['Step-free entrance', 'Accessible restrooms', 'Elevator'], medical: { level: 'none', summary: 'No on-site medical staff; nearest clinic 2 km' } },
    'S-3': { at: [2250, -250], facilities: ['Cots & blankets', 'Water & snacks', 'Charging stations'], accessibility: ['Step-free entrance', 'Accessible restrooms'], medical: { level: 'none', summary: 'No on-site medical staff' } },
    'S-4': { at: [-900, 150], facilities: ['Cots & blankets', 'Kitchen', 'Family area', 'Play corner'], accessibility: ['Ramp at side entrance'], medical: { level: 'none', summary: 'First-aid kit only' } },
    'S-5': { at: [-1500, 1100], facilities: ['Reading room (cots on request)', 'Wi-Fi', 'Charging stations'], accessibility: ['Step-free entrance', 'Accessible restrooms', 'Elevator'], medical: { level: 'none', summary: 'Standby; medical station can be staffed on opening' } },
    'S-6': { at: [-300, 1300], facilities: ['Gym floor space', 'Kitchen', 'Pet area'], accessibility: ['Ramp at main entrance'], medical: { level: 'none', summary: 'Standby; first-aid kit only' } },
  });

  const zones: MapZone[] = [
    ZONE({ kind: 'flood_zone', id: 'FZ-1', name: 'Mill River flood zone', severity: 'critical', ring: ribbon(m, river, -1700, 1500, 380, 1100, 0.25), minutes: 40,
      summary: 'River is 0.4 m above major flood stage and still rising.', facts: ['Depth up to 1.8 m in Eastbank', 'Expected to crest in about 3 hours', 'Do not drive through floodwater'] }),
    ZONE({ kind: 'flood_zone', id: 'FZ-2', name: 'Canal Road low-lying area', severity: 'high', ring: blob(m, 1050, -700, 380, 220, 31), minutes: 55,
      summary: 'Canal drainage is overflowing onto roads and underpasses.', facts: ['Underpass flooded to 1 m', 'Pumping crews on order'] }),
    ZONE({ kind: 'fire_zone', id: 'FR-1', name: 'Downed power line — ignition hazard', severity: 'high', ring: circle(m, -700, -300, 130), minutes: 10,
      summary: 'Live line on the ground near gas meters; fire risk until the utility isolates it.', facts: ['Stay 100 m away', 'Utility crew requested', 'Fire Station 1 on notice'] }),
    ZONE({ kind: 'evacuation_zone', id: 'EV-1', name: 'Eastbank mandatory evacuation', severity: 'critical', order: 'mandatory', ring: ribbon(m, river, -1500, 1300, -130, 950, 0.12), minutes: 35,
      summary: 'Everyone must leave. Use Willow Avenue east to the Eastbank Recreation Hall or Main Street Bridge west while it remains open.', facts: ['About 3,100 residents', 'Transport help available on request', 'Shelters: Community Center, Northgate Gym'] }),
    ZONE({ kind: 'evacuation_zone', id: 'EV-2', name: 'Water plant shelter-in-place (500 m)', severity: 'critical', order: 'shelter_in_place', ring: circle(m, 420, -1350, 500, 36), minutes: 5,
      summary: 'Stay indoors, close windows and doors, turn off ventilation until the all-clear.', facts: ['Chlorine release under control', 'Do not evacuate on foot into the plume', 'Updates every 15 minutes'] }),
    ZONE({ kind: 'evacuation_zone', id: 'EV-3', name: 'West bank — prepare to leave', severity: 'warning', order: 'advised', ring: ribbon(m, river, -600, 1300, 650, -130, 0.1), minutes: 38,
      summary: 'Be ready to leave at short notice if the river keeps rising.', facts: ['Pack medication, documents, pets', 'Check on neighbors who need help'] }),
    ZONE({ kind: 'safe_zone', id: 'SZ-1', name: 'Northgate assembly area', ring: ring(m, [[200, 1380], [520, 1380], [540, 1640], [190, 1650]]), minutes: 60, summary: 'Open field above the flood line next to Northgate High School. Registration desk and water available.', facts: ['Elevation 22 m above river', 'Toilets and drinking water', 'Walk-in and vehicle access'] }),
    ZONE({ kind: 'safe_zone', id: 'SZ-2', name: 'Riverside Common high ground', ring: circle(m, -250, 60, 190, 24), minutes: 60, summary: 'Raised public park used as a meeting point close to the Community Center.', facts: ['Elevation 14 m above river', 'Volunteer-staffed information tent'] }),
    ZONE({ kind: 'safe_zone', id: 'SZ-3', name: 'Hillside Park', ring: circle(m, -1500, 1100, 230, 24), minutes: 60, summary: 'Hilltop park beside Hillside Library; safe from flooding and landslide runoff.', facts: ['Elevation 31 m above river', 'Standby shelter next door'] }),
  ];

  const facilities: MapFacility[] = [
    FAC('H-GEN', 'hospital', 'Riverside General Hospital', '12 Hospital Way', m, [-350, 520], 'limited', 'Emergency department open · 6 beds free'),
    FAC('H-NMC', 'hospital', 'Northgate Medical Center', '300 Northgate Road', m, [600, 1300], 'operational', 'Emergency department open · 14 beds free'),
    FAC('P-CEN', 'police', 'Riverside Central Police Station', '1 Civic Plaza', m, [-200, -250], 'operational', 'Traffic and evacuation control coordinating'),
    FAC('P-NG', 'police', 'Northgate Police Substation', '88 Northgate Road', m, [-700, 1500], 'operational', 'Road closures east of Linden Park'),
    FAC('F-1', 'fire_station', 'Fire Station 1', '5 Engine Court', m, [110, 190], 'operational', '2 engines · 1 rescue unit staged'),
    FAC('F-2', 'fire_station', 'Fire Station 2', '40 West End Road', m, [-1300, -1000], 'operational', '1 engine · standing by for the downed-line zone'),
    FAC('F-3', 'fire_station', 'Fire Station 3 – Eastbank', '8 Willow Avenue', m, [2300, 700], 'limited', 'Access via Willow Avenue is flooded; crews operating from the Rec Hall'),
  ];

  const teams: MapTeam[] = [
    TEAM('RT-2', 'Rescue Team 2', 'rescue', 'responding', m, [1380, -30], 6, 'ETA 6 min by boat', 'INC-2422'),
    TEAM('RT-4', 'Rescue Team 4', 'rescue', 'on_site', m, [-270, 880], 5, 'Extraction in progress', 'INC-2416'),
    TEAM('AMB-3', 'Ambulance 3', 'medical', 'responding', m, [-100, 470], 2, 'Dispatching to St. Mary’s', 'INC-2425'),
    TEAM('AMB-1', 'Ambulance 1', 'medical', 'responding', m, [-800, 250], 2, 'ETA 4 min', 'INC-2421'),
    TEAM('HZ-1', 'Hazmat Unit 1', 'hazmat', 'on_site', m, [470, -1290], 7, 'Containment under way', 'INC-2419'),
    TEAM('PW-1', 'Public Works Crew 1', 'public_works', 'responding', m, [320, 230], 4, 'En route with barriers', 'INC-2424'),
    TEAM('PW-2', 'Public Works Crew 2', 'public_works', 'on_site', m, [372, 1620], 4, 'Clearing debris', 'INC-2420'),
    TEAM('VT-6', 'Volunteer Team 6', 'volunteer', 'responding', m, [-130, -70], 8, 'Door-to-door checks', 'INC-2418'),
    TEAM('VT-3', 'Volunteer Team 3', 'volunteer', 'on_site', m, [-110, 140], 10, 'Supporting Riverside Community Center'),
    TEAM('RT-1', 'Rescue Team 1', 'rescue', 'staging', m, [140, 160], 6, 'Staged at Fire Station 1'),
    TEAM('RT-3', 'Rescue Team 3', 'rescue', 'staging', m, [2180, 520], 6, 'Staged at Eastbank staging area'),
    TEAM('MT-1', 'Medical Team 1', 'medical', 'staging', m, [-320, 560], 5, 'Staged at Riverside General'),
  ];

  const roads: MapBlockedRoad[] = [
    ROAD('RD-1', 'Canal Road underpass', 'critical', m, along(canal, [-420, -330, -250, -170, -80]), 'Flooded to about 1 m; impassable', 3, 'Use Northgate Road via Mill Street', 'INC-2431'),
    ROAD('RD-2', 'Willow Avenue (4th St section)', 'critical', m, [[1500, -130], [1700, -100], [2000, -140]], 'Floodwater over roadway; boats only', 26, 'None — evacuate by boat or wait for crews', 'INC-2422'),
    ROAD('RD-3', 'Mill Street Bridge approach', 'high', m, [[450, 250], [700, 250], [870, 250]], 'Water over approach; bridge closed to traffic', 20, 'Main Street Bridge', 'INC-2424'),
    ROAD('RD-4', 'Birch Lane (live power line)', 'high', m, [[-800, -380], [-700, -300], [-600, -80]], 'Live line on the road', 12, 'Hawthorn Street', 'INC-2427'),
    ROAD('RD-5', 'North Gate Road (debris)', 'warning', m, [[335, 1580], [342, 1650], [348, 1740]], 'One lane blocked by mud and branches', 45, 'Single lane open, expect delays', 'INC-2420'),
    ROAD('RD-6', 'Cedar Avenue (fallen tree)', 'warning', m, [[-1700, -760], [-1600, -700], [-1500, -640]], 'Tree across both lanes', 8, 'Elm Street', 'INC-2429'),
  ];

  return { communityId: 'riverside', center, halfWidthM: hw, halfHeightM: hh, base, incidents, shelters, zones, facilities, teams, roads, demoUserPosition: m(-380, 40) };
}

/* ═════════════ Hillcrest Neighborhood — ELEVATED ═════════════ */
function hillcrest(): MapDataset {
  const center: LatLng = { lat: 38.8461, lng: -94.5215 };
  const hw = 3000, hh = 2000;
  const m: M = makeProjection(center, hw, hh).fromMeters;
  const base: BaseMap = {
    water: [blob(m, -1700, -1300, 380, 180, 41)],
    parks: [blob(m, 800, -500, 350, 220, 42), blob(m, -900, 300, 240, 180, 43)],
    contours: [1, 2, 3, 4, 5, 6].map((k) => blob(m, 300, 1250, 230 * k, 160 * k, 50 + k, 28)),
    minorRoads: minorGrid(m, hw, hh, 17, 260, -0.2),
    majorRoads: [
      { name: 'Crest Drive', path: line(m, [[-3000, -200], [-1200, -100], [0, 0], [1400, -150], [3000, -100]]) },
      { name: 'Ridge Road', path: line(m, [[0, 0], [150, 500], [300, 950], [650, 1400], [900, 1900]]) },
      { name: 'Summit Road', path: line(m, [[-2200, 1500], [-1000, 1000], [-300, 700], [0, 500]]) },
      { name: 'Pine Street', path: line(m, [[-1400, -1500], [-1000, -700], [-600, -150]]) },
    ],
    labels: [{ text: 'Upper Ridge', at: m(300, 1350), kind: 'district' }, { text: 'Terrace Court', at: m(-1000, 100), kind: 'district' }, { text: 'Hillcrest Pond', at: m(-1700, -1300), kind: 'water' }, { text: 'Valley Green', at: m(800, -500), kind: 'park' }],
  };
  const incidents = buildIncidents('hillcrest', m, {
    'INC-1187': { at: [220, 760], team: 'Public Works Crew 3', description: 'Ridge Road shoulder is cracking and sliding at km 2. One lane closed; geotechnical inspection requested before reopening.', resources: [['Barriers', 12, 'assigned'], ['Geotechnical engineer', 1, 'requested'], ['Excavator', 1, 'requested']], reporter: ['Passing driver', 'Community app'] },
    'INC-1186': { at: [-1000, 80], team: 'Volunteer Team 2', description: 'Welfare check for six residents on Terrace Court who may need help leaving if the slope moves.', resources: [['Volunteers', 4, 'assigned'], ['Evacuation chair', 1, 'needed']], reporter: ['Neighbor', 'Community app'] },
    'INC-1185': { at: [-800, -420], team: 'Public Works Crew 1', description: 'Tree fell across Pine Street after saturated soil gave way. One lane passable.', resources: [['Chainsaw crew', 1, 'assigned']], reporter: ['Resident', 'Community app'] },
    'INC-1184': { at: [700, -300], team: 'Ambulance 2', description: 'Resident taken ill at the senior center; transported and closed.', resources: [], reporter: ['Center staff', 'Emergency phone line (demo)'] },
    'INC-1183': { at: [-200, -900], team: 'Utility crew 2', description: 'Local outage on Orchard Lane; power restored.', resources: [], reporter: ['Utility alert', 'Automated alarm'] },
  });
  const shelters = buildShelters('hillcrest', m, {
    'H-1': { at: [-300, -250], facilities: ['Cots & blankets', 'Pet area', 'Charging stations'], accessibility: ['Step-free entrance', 'Accessible restrooms'], medical: { level: 'none', summary: 'Standby; first-aid kit only' } },
    'H-2': { at: [1100, 600], facilities: ['Kitchen', 'Cots & blankets'], accessibility: ['Ramp at side entrance'], medical: { level: 'none', summary: 'Standby; first-aid kit only' } },
    'H-3': { at: [650, -750], facilities: ['Gym floor space', 'Showers', 'Kitchen', 'Charging stations'], accessibility: ['Step-free entrance', 'Accessible restrooms', 'Elevator'], medical: { level: 'basic', summary: 'Nurse on duty; first-aid station' } },
  });
  const zones: MapZone[] = [
    ZONE({ kind: 'evacuation_zone', id: 'EV-H1', name: 'Lower terraces — be ready to leave', severity: 'high', order: 'advised', ring: blob(m, -900, 250, 650, 420, 61), minutes: 90, summary: 'Landslide watch: leave at short notice if you hear unusual cracking or see mud flow.', facts: ['About 140 households', 'Valley Middle School is open', 'Mobility help: 3 requests'] }),
    ZONE({ kind: 'fire_zone', id: 'FR-H1', name: 'Wildfire hazard watch — upper slopes', severity: 'warning', ring: blob(m, 900, 1350, 800, 420, 62), minutes: 240, summary: 'Watch area only. No fire is burning inside the community; smoke from distant fires is affecting air quality.', facts: ['Avoid outdoor burning', 'Air quality: unhealthy for sensitive groups'] }),
    ZONE({ kind: 'safe_zone', id: 'SZ-H1', name: 'Valley Green assembly area', ring: blob(m, 800, -500, 330, 210, 63), minutes: 120, summary: 'Open park on level ground away from slopes, next to Valley Middle School.', facts: ['Registration point', 'Drinking water on request'] }),
  ];
  const facilities: MapFacility[] = [
    FAC('H-CL', 'hospital', 'Hillcrest Community Clinic', '3 Clinic Lane', m, [200, -450], 'operational', 'Urgent care open · limited beds'),
    FAC('P-H', 'police', 'Hillcrest Police Post', '14 Crest Drive', m, [-100, 80], 'operational', 'Monitoring Ridge Road closure'),
    FAC('F-5', 'fire_station', 'Fire Station 5', '22 Summit Road', m, [-250, 640], 'operational', '1 engine · brush unit staged'),
  ];
  const teams: MapTeam[] = [
    TEAM('PW-3', 'Public Works Crew 3', 'public_works', 'responding', m, [90, 380], 4, 'On route to Ridge Road', 'INC-1187'),
    TEAM('VT-2', 'Volunteer Team 2', 'volunteer', 'responding', m, [-700, 40], 6, 'En route to Terrace Court', 'INC-1186'),
    TEAM('PW-1', 'Public Works Crew 1', 'public_works', 'on_site', m, [-760, -380], 4, 'Clearing fallen tree', 'INC-1185'),
    TEAM('VT-1', 'Volunteer Team 1', 'volunteer', 'on_site', m, [350, 1000], 5, 'Slope monitoring on Ridge Road'),
    TEAM('RT-1', 'Rescue Team 1', 'rescue', 'staging', m, [-230, 600], 6, 'Pre-positioned at Fire Station 5'),
    TEAM('RT-2', 'Rescue Team 2', 'rescue', 'staging', m, [150, -400], 6, 'Staged at the clinic'),
    TEAM('MT-1', 'Medical Team 1', 'medical', 'staging', m, [180, -470], 4, 'Staged at the clinic'),
    TEAM('PW-2', 'Public Works Crew 2', 'public_works', 'staging', m, [-100, 20], 4, 'Standing by at Crest Drive depot'),
  ];
  const roads: MapBlockedRoad[] = [
    ROAD('RD-H1', 'Ridge Road (km 2)', 'high', m, [[150, 500], [220, 760], [300, 950]], 'Shoulder failure; one lane closed', 34, 'Summit Road', 'INC-1187'),
    ROAD('RD-H2', 'Pine Street (fallen tree)', 'warning', m, [[-1000, -700], [-800, -420], [-600, -150]], 'Single lane blocked', 70, 'Crest Drive', 'INC-1185'),
  ];
  return { communityId: 'hillcrest', center, halfWidthM: hw, halfHeightM: hh, base, incidents, shelters, zones, facilities, teams, roads, demoUserPosition: m(-150, 120) };
}

/* ═════════════ Harbor Town — NORMAL ═════════════ */
function harbor(): MapDataset {
  const center: LatLng = { lat: 38.9684, lng: -94.2102 };
  const hw = 3000, hh = 2000;
  const m: M = makeProjection(center, hw, hh).fromMeters;
  const coast = (e: number) => -700 + 220 * Math.sin(e / 600) + 70 * Math.sin(e / 170);
  const sea = [...Array.from({ length: 41 }, (_, i) => -hw - 100 + (i * (2 * hw + 200)) / 40).map((e) => m(e, coast(e))), m(hw + 100, -hh - 100), m(-hw - 100, -hh - 100)];
  const base: BaseMap = {
    water: [sea],
    parks: [blob(m, -900, 200, 300, 190, 71), blob(m, 1200, 700, 360, 200, 72)],
    contours: [],
    minorRoads: minorGrid(m, hw, hh, 27, 220, 0.12),
    majorRoads: [
      { name: 'Harbor Front', path: line(m, Array.from({ length: 13 }, (_, i) => { const e = -2900 + i * 480; return [e, coast(e) + 140] as XY; })) },
      { name: 'Pier Road', path: line(m, [[-300, 1800], [-250, 800], [-200, 0], [-150, coast(-150) + 40]]) },
      { name: 'Beacon Street', path: line(m, [[-3000, 500], [-800, 450], [800, 480], [3000, 560]]) },
      { name: 'Dockside Avenue', path: line(m, [[900, coast(900) + 140], [1100, 400], [1500, 1400]]) },
    ],
    labels: [{ text: 'Harbor Bay', at: m(300, -1400), kind: 'water' }, { text: 'Old Town', at: m(-400, 150), kind: 'district' }, { text: 'Beacon Hill', at: m(1500, 1100), kind: 'district' }, { text: 'Town Green', at: m(-900, 200), kind: 'park' }],
  };
  const incidents = buildIncidents('harbor', m, {
    'INC-902': { at: [1150, 520], team: 'Public Works Crew 1', description: 'Tree removed from Dockside Avenue; road open.', resources: [], reporter: ['Resident', 'Community app'] },
    'INC-901': { at: [-210, 120], team: 'Ambulance 1', description: 'Patient transported from Pier Road; incident closed.', resources: [], reporter: ['Passer-by', 'Emergency phone line (demo)'] },
  });
  const shelters = buildShelters('harbor', m, {
    'T-1': { at: [-350, 200], facilities: ['Cots & blankets', 'Pet area', 'Charging stations', 'Hot meals'], accessibility: ['Step-free entrance', 'Accessible restrooms', 'Elevator'], medical: { level: 'basic', summary: 'First-aid station can be staffed in 25 min' } },
    'T-2': { at: [1500, 1100], facilities: ['Gym floor space', 'Kitchen'], accessibility: ['Ramp at main entrance'], medical: { level: 'none', summary: 'First-aid kit only' } },
  });
  const tideRing: XY[] = [
    ...Array.from({ length: 13 }, (_, i) => { const e = -2900 + i * 480; return [e, coast(e) + 20] as XY; }),
    ...Array.from({ length: 13 }, (_, i) => { const e = 2860 - i * 480; return [e, coast(e) + 230] as XY; }),
  ];
  const zones: MapZone[] = [
    ZONE({ kind: 'flood_zone', id: 'FZ-T1', name: 'King tide — Harbor Front', severity: 'info', ring: ring(m, tideRing), minutes: 180,
      summary: 'Higher-than-usual tide may cause minor street flooding this evening.', facts: ['Peak in about 2 hours', 'Move parked cars off Harbor Front'] }),
    ZONE({ kind: 'safe_zone', id: 'SZ-T1', name: 'Town Green', ring: blob(m, -900, 200, 300, 190, 71), minutes: 300, summary: 'Public park on higher ground, 600 m from the water.', facts: ['Elevation 9 m', 'Toilets and drinking water'] }),
  ];
  const facilities: MapFacility[] = [
    FAC('H-HB', 'hospital', 'Harbor Town Hospital', '1 Bay Road', m, [400, 300], 'operational', 'Emergency department open · normal operations'),
    FAC('P-HT', 'police', 'Harbor Town Police Station', '9 Beacon Street', m, [-600, 520], 'operational', 'Normal patrols'),
    FAC('F-HT', 'fire_station', 'Harbor Fire Station 1', '3 Dock Lane', m, [700, 100], 'operational', '2 engines · fireboat ready'),
  ];
  const teams: MapTeam[] = [
    TEAM('RT-1', 'Rescue Team 1', 'rescue', 'staging', m, [720, 60], 6, 'On standby'), TEAM('RT-2', 'Rescue Team 2', 'rescue', 'staging', m, [690, 130], 6, 'On standby'),
    TEAM('MT-1', 'Medical Team 1', 'medical', 'staging', m, [420, 270], 4, 'On standby'), TEAM('PW-1', 'Public Works Crew 1', 'public_works', 'staging', m, [-100, 650], 4, 'Depot'),
    TEAM('PW-2', 'Public Works Crew 2', 'public_works', 'staging', m, [-60, 640], 4, 'Depot'), TEAM('VT-1', 'Volunteer Team 1', 'volunteer', 'staging', m, [-340, 230], 8, 'Town Hall'),
  ];
  return { communityId: 'harbor', center, halfWidthM: hw, halfHeightM: hh, base, incidents, shelters, zones, facilities, teams, roads: [], demoUserPosition: m(-100, 80) };
}

const BUILDERS: Record<string, () => MapDataset> = { riverside, hillcrest, harbor };
const CACHE = new Map<string, MapDataset>();

/** Simulated fetch by community id. Unknown ids fall back to Riverside. */
export function getMapData(communityId: string): MapDataset {
  const id = communityId in BUILDERS ? communityId : 'riverside';
  let d = CACHE.get(id);
  if (!d) { d = BUILDERS[id](); CACHE.set(id, d); }
  return d;
}
