import type { DashboardShelter, HazardCategory, ResponseStage, Severity } from './dashboardTypes';

/** Geographic position. Real lat/lng, so a Mapbox / Google / Leaflet layer can consume it unchanged. */
export interface LatLng { lat: number; lng: number }

export type FeatureKind =
  | 'incident' | 'flood_zone' | 'fire_zone' | 'evacuation_zone' | 'safe_zone'
  | 'shelter' | 'hospital' | 'police' | 'fire_station' | 'team' | 'blocked_road';

/** Top filter chips. */
export type MapFilter = 'all' | 'incidents' | 'shelters' | 'teams' | 'resources' | 'evacuation';
export type SeverityFilter = 'all' | Severity;

export interface TimelineEntry { at: Date; label: string; detail?: string }
export interface RequiredResource { name: string; quantity: number; state: 'assigned' | 'requested' | 'needed' }

export interface MapIncident {
  kind: 'incident';
  id: string;
  type: string;
  category: HazardCategory;
  severity: Severity;
  stage: ResponseStage;
  location: string;
  position: LatLng;
  reportedAt: Date;
  peopleAffected: number;
  description: string;
  /** Short status note, e.g. "Rescue Team 2 · ETA 6 min". */
  note: string;
  assignedTeam?: string;
  requiredResources: RequiredResource[];
  reporter: { name: string; channel: string };
  timeline: TimelineEntry[];
}

/** Superset of the dashboard shelter, so capacity/occupancy come from the same source as the dashboard. */
export interface MapShelter extends DashboardShelter {
  kind: 'shelter';
  position: LatLng;
  facilities: string[];
  accessibility: string[];
  medical: { level: 'none' | 'basic' | 'full'; summary: string };
}

export type ZoneKind = 'flood_zone' | 'fire_zone' | 'evacuation_zone' | 'safe_zone';
export interface MapZone {
  kind: ZoneKind;
  id: string;
  name: string;
  /** Hazard zones carry a severity (safe zones do not). */
  severity?: Severity;
  ring: LatLng[];
  summary: string;
  facts: string[];
  /** Evacuation zones only. */
  order?: 'mandatory' | 'shelter_in_place' | 'advised';
  updatedAt: Date;
}

export type FacilityKind = 'hospital' | 'police' | 'fire_station';
export interface MapFacility {
  kind: FacilityKind;
  id: string;
  name: string;
  address: string;
  position: LatLng;
  status: 'operational' | 'limited' | 'at_capacity';
  note: string;
}

export type TeamType = 'rescue' | 'medical' | 'hazmat' | 'public_works' | 'volunteer';
export interface MapTeam {
  kind: 'team';
  id: string;
  name: string;
  teamType: TeamType;
  status: 'responding' | 'on_site' | 'staging';
  position: LatLng;
  assignedIncidentId?: string;
  members: number;
  note: string;
}

export interface MapBlockedRoad {
  kind: 'blocked_road';
  id: string;
  name: string;
  severity: Severity;
  path: LatLng[];
  reason: string;
  since: Date;
  detour: string;
  incidentId?: string;
}

export type MapFeature = MapIncident | MapShelter | MapZone | MapFacility | MapTeam | MapBlockedRoad;
export interface FeatureRef { kind: FeatureKind; id: string }

/** Decorative base map (a stand-in for tiles). Everything is geographic. */
export interface BaseMap {
  water: LatLng[][];
  parks: LatLng[][];
  contours: LatLng[][];
  minorRoads: LatLng[][];
  majorRoads: { name: string; path: LatLng[]; bridge?: boolean }[];
  labels: { text: string; at: LatLng; kind: 'water' | 'district' | 'park' }[];
}

export interface MapDataset {
  communityId: string;
  center: LatLng;
  /** Extent of the demo area from the center, in metres. */
  halfWidthM: number;
  halfHeightM: number;
  base: BaseMap;
  incidents: MapIncident[];
  shelters: MapShelter[];
  zones: MapZone[];
  facilities: MapFacility[];
  teams: MapTeam[];
  roads: MapBlockedRoad[];
  /** Simulated device position used by "current location" (demo area is fictional). */
  demoUserPosition: LatLng;
}
