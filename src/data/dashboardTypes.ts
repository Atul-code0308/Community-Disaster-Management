import type { Status } from '@/lib/status';

/** Overall posture of a community. Drives the dashboard header. */
export type EmergencyMode = 'emergency' | 'elevated' | 'normal';

export type HazardCategory =
  | 'flood' | 'storm' | 'hazmat' | 'power' | 'water' | 'landslide' | 'wildfire' | 'heat'
  | 'medical' | 'structural' | 'rescue' | 'roads' | 'welfare';

/** Severity levels used by alerts and incidents (subset of the shared Status type). */
export type Severity = Extract<Status, 'critical' | 'high' | 'warning' | 'info'>;

export type AlertStatus = 'active' | 'updated' | 'monitoring' | 'expiring';

export interface DashboardAlert {
  id: string;
  title: string;
  category: HazardCategory;
  severity: Severity;
  location: string;
  issuedAt: Date;
  description: string;
  status: AlertStatus;
}

/** Incident lifecycle, in order. Mirrors the pipeline shown in Response Overview. */
export type ResponseStage = 'reported' | 'verified' | 'assigned' | 'responding' | 'on_site' | 'resolved';
export const RESPONSE_STAGES: ResponseStage[] = ['reported', 'verified', 'assigned', 'responding', 'on_site', 'resolved'];

export interface DashboardIncident {
  id: string;
  type: string;
  category: HazardCategory;
  location: string;
  severity: Severity;
  peopleAffected: number;
  stage: ResponseStage;
  /** Short human note, e.g. "Rescue Team 2 · ETA 6 min". */
  note: string;
  reportedAt: Date;
}

export type HelpNeed = 'evacuation' | 'medical' | 'water_food' | 'shelter' | 'mobility' | 'rescue' | 'missing_person' | 'other';
export interface HelpRequestGroup { need: HelpNeed; requests: number; people: number; urgentRequests: number }

export interface DashboardShelter {
  id: string;
  name: string;
  address: string;
  capacity: number;
  occupancy: number;
  /** false = on standby (not receiving people). */
  open: boolean;
  features: string[];
  standbyNote?: string;
}

export type ResourceKind = 'water' | 'medical' | 'rescue' | 'ambulance';
export interface DashboardResource {
  id: string;
  kind: ResourceKind;
  name: string;
  unit: string;
  available: number;
  total: number;
  /** Fractions of `total`. At or below `critical` => "critically low"; at or below `low` => "low stock". */
  low?: number;
  critical?: number;
  note?: string;
}

export type ActivityKind =
  | 'incident_reported' | 'alert_issued' | 'team_assigned' | 'shelter_opened' | 'resource_deployed' | 'incident_resolved'
  /** Coordinator Dashboard: a help request got a team · an account verification was decided. */
  | 'request_assigned' | 'account_reviewed'
  /** Team Member Dashboard: a field update on an assigned incident or request · an escalation sent to the coordinator. */
  | 'progress_update' | 'escalation';
export interface DashboardActivity { id: string; kind: ActivityKind; title: string; detail: string; at: Date }

export interface DashboardData {
  mode: EmergencyMode;
  /** One-sentence situation summary shown under the status. */
  situation: string;
  alerts: DashboardAlert[];
  incidents: DashboardIncident[];
  helpRequests: HelpRequestGroup[];
  shelters: DashboardShelter[];
  resources: DashboardResource[];
  activity: DashboardActivity[];
  teams: { active: number; total: number };
  volunteers: { available: number; deployed: number; registered: number };
}
