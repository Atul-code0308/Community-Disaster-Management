import type { HazardCategory, Severity } from './dashboardTypes';

/** The eight columns of the Response Matrix, in workflow order. */
export type MatrixStatus =
  | 'reported' | 'verified' | 'prioritized' | 'team_assigned' | 'responding' | 'on_site' | 'assistance_provided' | 'resolved';
export const MATRIX_STATUSES: MatrixStatus[] = [
  'reported', 'verified', 'prioritized', 'team_assigned', 'responding', 'on_site', 'assistance_provided', 'resolved',
];

/** Operational priority set by coordinators. Starts from the severity the incident was reported with. */
export type Priority = 'critical' | 'high' | 'medium' | 'low';
export const PRIORITIES: Priority[] = ['critical', 'high', 'medium', 'low'];

export type ResourceState = 'assigned' | 'requested' | 'needed';
export interface MatrixResource {
  id: string; name: string; quantity: number; state: ResourceState;
  /** Set when this was assigned from the Resources inventory. It is released there, not edited on the incident. */
  allocationId?: string;
}

export type LogKind = 'reported' | 'status' | 'priority' | 'team' | 'resource' | 'note' | 'resolved' | 'reopened';
export interface IncidentLogEntry {
  id: string;
  at: Date;
  kind: LogKind;
  text: string;
  author?: string;
  /** Team or resource name, used to word Dashboard activity entries. */
  subject?: string;
}

/**
 * Changes coordinators made to one incident this session (mock / in-memory, like the rest of the store).
 * Layered over the base incident: anything not set here falls back to the base value.
 */
export interface IncidentOps {
  status?: MatrixStatus;
  /** When each stage was reached by a coordinator this session. */
  stageTimes?: Partial<Record<MatrixStatus, Date>>;
  priority?: Priority;
  /** `null` = explicitly unassigned; `undefined` = no override. */
  team?: string | null;
  /** Full replacement list, written the first time resources are edited. */
  resources?: MatrixResource[];
  log?: IncidentLogEntry[];
}

/** Incident as it exists before coordinator changes (dashboard data + map details, or a session report). */
export interface MatrixBase {
  id: string;
  type: string;
  category: HazardCategory;
  location: string;
  /** Severity as reported. Never edited. */
  severity: Severity;
  description: string;
  peopleAffected: number;
  reportedAt: Date;
  reporter: string;
  status: MatrixStatus;
  team?: string;
  resources: MatrixResource[];
  stageTimes: Partial<Record<MatrixStatus, Date>>;
  /** Filed through the Report Incident form in this session. */
  fromReport: boolean;
}

/** Incident with coordinator changes applied: what the board and the detail panel display. */
export interface MatrixIncident {
  id: string;
  type: string;
  category: HazardCategory;
  location: string;
  severity: Severity;
  description: string;
  peopleAffected: number;
  reportedAt: Date;
  reporter: string;
  status: MatrixStatus;
  priority: Priority;
  team?: string;
  resources: MatrixResource[];
  /** Times for stages up to the current one (missing = reached but not recorded). */
  times: Partial<Record<MatrixStatus, Date>>;
  /** Newest first. */
  log: IncidentLogEntry[];
  fromReport: boolean;
}
