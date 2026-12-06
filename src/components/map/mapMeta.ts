import { Ban, DoorOpen, FireExtinguisher, Flame, Hospital, House, ShieldCheck, ShieldHalf, Siren, TriangleAlert, Waves, type LucideIcon } from 'lucide-react';
import type { FeatureKind, MapFilter, MapShelter, MapTeam } from '@/data/mapTypes';
import { shelterState, type ShelterState } from '@/lib/dashboard';
import type { Status } from '@/lib/status';

/** Marker silhouette. Shape (not only color) tells feature families apart. */
export type MarkerShape = 'circle' | 'square' | 'diamond' | 'hex' | 'octagon';

export interface LayerMeta { label: string; plural: string; icon: LucideIcon; shape: MarkerShape; legend: string }

export const LAYER_META: Record<FeatureKind, LayerMeta> = {
  incident: { label: 'Incident', plural: 'Disaster incidents', icon: TriangleAlert, shape: 'circle', legend: 'Icon shows the hazard; color and ring show severity' },
  flood_zone: { label: 'Flood zone', plural: 'Flood zones', icon: Waves, shape: 'circle', legend: 'Blue area with wave hatching' },
  fire_zone: { label: 'Fire zone', plural: 'Fire zones', icon: Flame, shape: 'circle', legend: 'Orange area with cross-hatching' },
  evacuation_zone: { label: 'Evacuation zone', plural: 'Evacuation zones', icon: DoorOpen, shape: 'circle', legend: 'Dashed outline: mandatory, shelter-in-place or advised' },
  safe_zone: { label: 'Safe zone', plural: 'Safe zones', icon: ShieldCheck, shape: 'circle', legend: 'Green area with solid outline' },
  shelter: { label: 'Shelter', plural: 'Shelters', icon: House, shape: 'square', legend: 'Rounded square; color shows how full: green open, amber near capacity, red full, grey standby' },
  hospital: { label: 'Hospital', plural: 'Hospitals', icon: Hospital, shape: 'hex', legend: 'Hexagon' },
  police: { label: 'Police station', plural: 'Police stations', icon: ShieldHalf, shape: 'hex', legend: 'Hexagon' },
  fire_station: { label: 'Fire station', plural: 'Fire stations', icon: FireExtinguisher, shape: 'hex', legend: 'Hexagon' },
  team: { label: 'Response team', plural: 'Response teams', icon: Siren, shape: 'diamond', legend: 'Diamond; solid = active, outlined = staging' },
  blocked_road: { label: 'Blocked road', plural: 'Blocked roads', icon: Ban, shape: 'octagon', legend: 'Dashed road line with a stop sign' },
};

/** Display order for layer lists and the legend. */
export const KIND_ORDER: FeatureKind[] = ['incident', 'flood_zone', 'fire_zone', 'evacuation_zone', 'safe_zone', 'shelter', 'hospital', 'police', 'fire_station', 'team', 'blocked_road'];

export const FILTER_META: Record<MapFilter, { label: string; kinds: FeatureKind[]; hint: string }> = {
  all: { label: 'All', kinds: KIND_ORDER, hint: 'Everything on the map' },
  incidents: { label: 'Incidents', kinds: ['incident', 'flood_zone', 'fire_zone', 'blocked_road'], hint: 'Incidents, flood and fire zones, blocked roads' },
  shelters: { label: 'Shelters', kinds: ['shelter', 'safe_zone'], hint: 'Shelters and safe zones' },
  teams: { label: 'Teams', kinds: ['team'], hint: 'Response teams' },
  resources: { label: 'Resources', kinds: ['hospital', 'police', 'fire_station'], hint: 'Hospitals, police and fire stations' },
  evacuation: { label: 'Evacuation zones', kinds: ['evacuation_zone', 'safe_zone', 'shelter', 'blocked_road'], hint: 'Evacuation zones, safe zones, shelters, blocked roads' },
};
export const FILTER_ORDER: MapFilter[] = ['all', 'incidents', 'shelters', 'teams', 'resources', 'evacuation'];

export const SHELTER_TONE: Record<ShelterState, { status: Status; label: string }> = {
  open: { status: 'safe', label: 'Open' }, near_capacity: { status: 'warning', label: 'Near capacity' },
  full: { status: 'critical', label: 'Full' }, standby: { status: 'inactive', label: 'Standby' },
};
export const shelterTone = (s: MapShelter) => SHELTER_TONE[shelterState(s)];

export const TEAM_STATUS: Record<MapTeam['status'], { label: string; active: boolean }> = {
  responding: { label: 'Responding', active: true }, on_site: { label: 'On site', active: true }, staging: { label: 'Staging / standby', active: false },
};
export const TEAM_TYPE_LABEL: Record<MapTeam['teamType'], string> = { rescue: 'Rescue', medical: 'Medical', hazmat: 'Hazmat', public_works: 'Public works', volunteer: 'Volunteers' };
export const FACILITY_STATUS = { operational: { label: 'Operational', status: 'safe' as Status }, limited: { label: 'Limited capacity', status: 'warning' as Status }, at_capacity: { label: 'At capacity', status: 'critical' as Status } };
export const EVAC_ORDER = { mandatory: 'Mandatory evacuation', shelter_in_place: 'Shelter in place', advised: 'Be ready to leave' };
