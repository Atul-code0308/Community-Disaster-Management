/**
 * DEMO / SIMULATED DATA — every name, number and incident below is fictional.
 * Replace `getDashboardData` with an API call in the data-layer session; the DashboardData shape is the contract.
 * Timestamps are expressed as "minutes before module load" so the demo always looks current.
 */
import type { DashboardActivity, DashboardData, DashboardIncident, HazardCategory, ResponseStage, Severity } from './dashboardTypes';

const BASE = Date.now();
const ago = (minutes: number) => new Date(BASE - minutes * 60_000);

const inc = (id: number, type: string, category: HazardCategory, location: string, severity: Severity, peopleAffected: number, stage: ResponseStage, minutes: number, note: string): DashboardIncident =>
  ({ id: `INC-${id}`, type, category, location, severity, peopleAffected, stage, note, reportedAt: ago(minutes) });

/* ───────────── Riverside District — ACTIVE EMERGENCY ───────────── */
const riverside: DashboardData = {
  mode: 'emergency',
  situation: 'River is above major flood stage and still rising. Evacuation of Eastbank is under way; a chemical shelter-in-place order is active near the water treatment plant.',
  alerts: [
    { id: 'ALR-118', title: 'Flash Flood Warning', category: 'flood', severity: 'critical', location: 'Eastbank & Canal Road corridor', issuedAt: ago(38), status: 'active',
      description: 'Mill Street gauge is 0.4 m above major flood stage and still rising. Move to higher ground immediately; do not drive through floodwater.' },
    { id: 'ALR-121', title: 'Chemical Release – Shelter in Place', category: 'hazmat', severity: 'critical', location: 'Water Treatment Plant, 500 m radius', issuedAt: ago(5), status: 'active',
      description: 'Chlorine odor reported after equipment failure. Stay indoors, close windows and doors, and switch off ventilation systems.' },
    { id: 'ALR-116', title: 'Severe Thunderstorm Warning', category: 'storm', severity: 'high', location: 'Riverside District and northern hills', issuedAt: ago(52), status: 'updated',
      description: 'Heavy rain and gusts up to 70 km/h expected for another 90 minutes. Further river rises are likely.' },
    { id: 'ALR-113', title: 'Power Outage', category: 'power', severity: 'warning', location: 'Birch Lane & Hawthorn Street', issuedAt: ago(74), status: 'monitoring',
      description: 'About 4,200 customers are without power. Utility crews are working; restoration estimated in roughly 4 hours.' },
    { id: 'ALR-109', title: 'Boil-Water Advisory', category: 'water', severity: 'info', location: 'Eastbank and Mill Street zones', issuedAt: ago(110), status: 'active',
      description: 'Boil tap water for at least one minute before drinking or cooking until further notice. Bottled water is available at shelters.' },
  ],
  incidents: [
    inc(2431, 'Flood rescue', 'flood', 'Canal Road Underpass', 'critical', 6, 'reported', 3, 'Awaiting verification'),
    inc(2428, 'Trapped persons', 'rescue', 'Eastbank Apartments, Block C', 'critical', 14, 'verified', 9, 'Awaiting team assignment'),
    inc(2425, 'Medical evacuation', 'medical', "St. Mary's Care Home", 'critical', 23, 'assigned', 17, 'Ambulance 3 · dispatching'),
    inc(2422, 'Flood rescue', 'flood', 'Willow Avenue & 4th Street', 'critical', 9, 'responding', 26, 'Rescue Team 2 · ETA 6 min'),
    inc(2419, 'Hazmat release', 'hazmat', 'Water Treatment Plant', 'critical', 120, 'on_site', 41, 'Hazmat Unit 1 · containment under way'),
    inc(2416, 'Trapped persons', 'rescue', 'Linden Park Road', 'critical', 4, 'on_site', 52, 'Rescue Team 4 · extraction in progress'),
    inc(2427, 'Power line down', 'power', 'Birch Lane', 'high', 18, 'verified', 12, 'Awaiting utility crew'),
    inc(2424, 'Road blocked', 'roads', 'Mill Street Bridge approach', 'high', 40, 'assigned', 20, 'Public Works Crew 1 · en route'),
    inc(2421, 'Medical emergency', 'medical', 'Oak Terrace', 'high', 2, 'responding', 30, 'Ambulance 1 · ETA 4 min'),
    inc(2418, 'Welfare check', 'welfare', 'Riverside Senior Apartments', 'high', 11, 'responding', 38, 'Volunteer Team 6 · door-to-door'),
    inc(2430, 'Property flooding', 'flood', 'Maple Court', 'warning', 5, 'reported', 6, 'Awaiting verification'),
    inc(2429, 'Fallen tree', 'roads', 'Cedar Avenue', 'warning', 3, 'reported', 8, 'Awaiting verification'),
    inc(2420, 'Debris on road', 'roads', 'North Gate Road', 'warning', 0, 'on_site', 45, 'Public Works Crew 2 · clearing'),
    inc(2412, 'Medical emergency', 'medical', 'Riverside Elementary School', 'high', 1, 'resolved', 62, 'Patient transported · closed'),
    inc(2409, 'Power outage', 'power', 'Hawthorn Street', 'warning', 60, 'resolved', 95, 'Power restored · closed'),
    inc(2406, 'Fallen tree', 'roads', 'Elm Street', 'warning', 0, 'resolved', 120, 'Cleared · closed'),
  ],
  helpRequests: [
    { need: 'evacuation', requests: 18, people: 63, urgentRequests: 9 },
    { need: 'water_food', requests: 15, people: 38, urgentRequests: 3 },
    { need: 'medical', requests: 11, people: 22, urgentRequests: 8 },
    { need: 'shelter', requests: 7, people: 19, urgentRequests: 2 },
    { need: 'mobility', requests: 6, people: 8, urgentRequests: 5 },
  ],
  shelters: [
    { id: 'S-1', name: 'Riverside Community Center', address: '120 Main Street', capacity: 250, occupancy: 215, open: true, features: ['Medical station', 'Pets allowed'] },
    { id: 'S-2', name: 'Northgate High School Gym', address: '45 Northgate Road', capacity: 400, occupancy: 186, open: true, features: ['Accessible', 'Pets allowed', 'Kitchen'] },
    { id: 'S-3', name: 'Eastbank Recreation Hall', address: '9 Willow Avenue', capacity: 120, occupancy: 120, open: true, features: ['Accessible'] },
    { id: 'S-4', name: "St. Anne's Parish Hall", address: '300 Chapel Lane', capacity: 80, occupancy: 34, open: true, features: ['Family area', 'Kitchen'] },
    { id: 'S-5', name: 'Hillside Library', address: '2 Library Square', capacity: 60, occupancy: 0, open: false, features: ['Accessible'], standbyNote: 'Can open in about 30 min' },
    { id: 'S-6', name: 'Linden Elementary School', address: '77 Linden Road', capacity: 180, occupancy: 0, open: false, features: ['Kitchen', 'Pets allowed'], standbyNote: 'Can open in about 45 min' },
  ],
  resources: [
    { id: 'R-1', kind: 'water', name: 'Drinking water', unit: 'L', available: 8400, total: 40000, note: 'Resupply of 12,000 L expected in about 2 h' },
    { id: 'R-2', kind: 'medical', name: 'Medical supplies', unit: 'kits', available: 22, total: 150, note: 'Regional request submitted · no ETA yet' },
    { id: 'R-3', kind: 'rescue', name: 'Rescue vehicles', unit: 'units', available: 6, total: 12 },
    { id: 'R-4', kind: 'ambulance', name: 'Ambulances', unit: 'units', available: 3, total: 8 },
  ],
  activity: [
    { id: 'A-1', kind: 'incident_reported', title: 'Incident reported', detail: 'INC-2431 · Flood rescue at Canal Road Underpass', at: ago(3) },
    { id: 'A-2', kind: 'alert_issued', title: 'Alert issued', detail: 'Chemical Release – Shelter in Place near Water Treatment Plant', at: ago(5) },
    { id: 'A-3', kind: 'team_assigned', title: 'Team assigned', detail: 'Rescue Team 2 assigned to INC-2422, Willow Avenue & 4th', at: ago(8) },
    { id: 'A-4', kind: 'shelter_opened', title: 'Shelter opened', detail: "St. Anne's Parish Hall now receiving evacuees (80 spaces)", at: ago(13) },
    { id: 'A-5', kind: 'resource_deployed', title: 'Resource deployed', detail: '2,000 L drinking water delivered to Riverside Community Center', at: ago(18) },
    { id: 'A-6', kind: 'incident_resolved', title: 'Incident resolved', detail: 'INC-2412 · Medical emergency at Riverside Elementary', at: ago(25) },
    { id: 'A-7', kind: 'alert_issued', title: 'Alert issued', detail: 'Flash Flood Warning raised to critical for Eastbank', at: ago(38) },
  ],
  teams: { active: 9, total: 12 },
  volunteers: { available: 0, deployed: 0, registered: 0 }, // counted from the volunteer roster by useDashboard()
};

/* ───────────── Hillcrest Neighborhood — ELEVATED ───────────── */
const hillcrestActivity: DashboardActivity[] = [
    { id: 'A-1', kind: 'alert_issued', title: 'Alert issued', detail: 'Landslide Watch for Upper Ridge Road slopes', at: ago(95) },
    { id: 'A-2', kind: 'shelter_opened', title: 'Shelter opened', detail: 'Valley Middle School opened as a precaution (300 spaces)', at: ago(80) },
    { id: 'A-3', kind: 'team_assigned', title: 'Team assigned', detail: 'Public Works Crew 3 assigned to INC-1187, Ridge Road', at: ago(34) },
    { id: 'A-4', kind: 'incident_reported', title: 'Incident reported', detail: 'INC-1187 · Road damage on Ridge Road, km 2', at: ago(36) },
    { id: 'A-5', kind: 'resource_deployed', title: 'Resource deployed', detail: 'Sandbags and barriers delivered to Terrace Court', at: ago(60) },
    { id: 'A-6', kind: 'incident_resolved', title: 'Incident resolved', detail: 'INC-1184 · Medical emergency at Hillcrest Senior Center', at: ago(130) },
];

const hillcrest: DashboardData = {
  mode: 'elevated',
  situation: 'Landslide watch in effect after two days of rain. No critical incidents; teams are pre-positioned and shelters are on standby.',
  alerts: [
    { id: 'ALR-204', title: 'Landslide Watch', category: 'landslide', severity: 'high', location: 'Upper Ridge Road slopes', issuedAt: ago(95), status: 'active',
      description: 'Saturated slopes above Ridge Road may fail. Residents of the lower terraces should be ready to leave on short notice.' },
    { id: 'ALR-201', title: 'Wildfire Smoke Advisory', category: 'wildfire', severity: 'warning', location: 'Hillcrest, all zones', issuedAt: ago(240), status: 'monitoring',
      description: 'Smoke from distant fires is reducing air quality. Sensitive groups should limit outdoor activity.' },
    { id: 'ALR-198', title: 'Heat Advisory', category: 'heat', severity: 'info', location: 'Hillcrest, all zones', issuedAt: ago(400), status: 'expiring',
      description: 'Temperatures remain high this afternoon. Check on elderly neighbors and stay hydrated.' },
  ],
  incidents: [
    inc(1187, 'Road damage', 'roads', 'Ridge Road, km 2', 'high', 25, 'responding', 34, 'Public Works Crew 3 · on route'),
    inc(1186, 'Welfare check', 'welfare', 'Terrace Court', 'high', 6, 'assigned', 48, 'Volunteer Team 2 · en route'),
    inc(1185, 'Fallen tree', 'roads', 'Pine Street', 'warning', 0, 'on_site', 70, 'Public Works Crew 1 · clearing'),
    inc(1184, 'Medical emergency', 'medical', 'Hillcrest Senior Center', 'warning', 1, 'resolved', 130, 'Patient transported · closed'),
    inc(1183, 'Power outage', 'power', 'Orchard Lane', 'warning', 40, 'resolved', 190, 'Power restored · closed'),
  ],
  helpRequests: [
    { need: 'mobility', requests: 4, people: 6, urgentRequests: 1 },
    { need: 'evacuation', requests: 3, people: 9, urgentRequests: 0 },
    { need: 'water_food', requests: 2, people: 4, urgentRequests: 0 },
  ],
  shelters: [
    { id: 'H-1', name: 'Hillcrest Community Hall', address: '10 Crest Drive', capacity: 150, occupancy: 0, open: false, features: ['Accessible', 'Pets allowed'], standbyNote: 'Can open in about 20 min' },
    { id: 'H-2', name: 'Summit Church Annex', address: '88 Summit Road', capacity: 90, occupancy: 0, open: false, features: ['Kitchen'], standbyNote: 'Can open in about 40 min' },
    { id: 'H-3', name: 'Valley Middle School', address: '5 School Lane', capacity: 300, occupancy: 12, open: true, features: ['Accessible', 'Medical station'] },
  ],
  resources: [
    { id: 'R-1', kind: 'water', name: 'Drinking water', unit: 'L', available: 21000, total: 30000 },
    { id: 'R-2', kind: 'medical', name: 'Medical supplies', unit: 'kits', available: 70, total: 100 },
    { id: 'R-3', kind: 'rescue', name: 'Rescue vehicles', unit: 'units', available: 5, total: 6 },
    { id: 'R-4', kind: 'ambulance', name: 'Ambulances', unit: 'units', available: 2, total: 3 },
  ],
  activity: hillcrestActivity,
  teams: { active: 4, total: 8 },
  volunteers: { available: 0, deployed: 0, registered: 0 }, // counted from the volunteer roster by useDashboard()
};

/* ───────────── Harbor Town — NORMAL ───────────── */
const harbor: DashboardData = {
  mode: 'normal',
  situation: 'No active emergency. High tide is being monitored; all response teams are on standby.',
  alerts: [
    { id: 'ALR-310', title: 'King Tide Advisory', category: 'flood', severity: 'info', location: 'Harbor Front and Pier Road', issuedAt: ago(180), status: 'monitoring',
      description: 'Higher-than-usual tides this evening may cause minor street flooding near the waterfront. No action needed beyond moving parked cars.' },
  ],
  incidents: [
    inc(902, 'Fallen tree', 'roads', 'Dockside Avenue', 'warning', 0, 'resolved', 210, 'Cleared · closed'),
    inc(901, 'Medical emergency', 'medical', 'Pier Road', 'high', 1, 'resolved', 300, 'Patient transported · closed'),
  ],
  helpRequests: [],
  shelters: [
    { id: 'T-1', name: 'Harbor Town Hall', address: '1 Harbor Square', capacity: 220, occupancy: 0, open: false, features: ['Accessible', 'Pets allowed'], standbyNote: 'Can open in about 25 min' },
    { id: 'T-2', name: 'Lighthouse School Gym', address: '14 Beacon Street', capacity: 160, occupancy: 0, open: false, features: ['Kitchen'], standbyNote: 'Can open in about 40 min' },
  ],
  resources: [
    { id: 'R-1', kind: 'water', name: 'Drinking water', unit: 'L', available: 34000, total: 40000 },
    { id: 'R-2', kind: 'medical', name: 'Medical supplies', unit: 'kits', available: 110, total: 120 },
    { id: 'R-3', kind: 'rescue', name: 'Rescue vehicles', unit: 'units', available: 8, total: 8 },
    { id: 'R-4', kind: 'ambulance', name: 'Ambulances', unit: 'units', available: 4, total: 4 },
  ],
  activity: [
    { id: 'A-1', kind: 'alert_issued', title: 'Alert issued', detail: 'King Tide Advisory for Harbor Front', at: ago(180) },
    { id: 'A-2', kind: 'incident_resolved', title: 'Incident resolved', detail: 'INC-902 · Fallen tree on Dockside Avenue', at: ago(205) },
  ],
  teams: { active: 0, total: 6 },
  volunteers: { available: 0, deployed: 0, registered: 0 }, // counted from the volunteer roster by useDashboard()
};

const DATASETS: Record<string, DashboardData> = { riverside, hillcrest, harbor };

/** Simulated fetch by community id. Unknown ids fall back to Riverside. */
export function getDashboardData(communityId: string): DashboardData {
  return DATASETS[communityId] ?? riverside;
}
