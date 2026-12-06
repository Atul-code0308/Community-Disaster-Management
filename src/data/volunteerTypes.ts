/** Volunteer Management data contract. Mock / in-memory: nothing here is connected to a real volunteer system. */

export type VolunteerSkill =
  | 'medical' | 'search_rescue' | 'first_aid' | 'logistics'
  | 'transportation' | 'communications' | 'food_distribution' | 'technical_support';
export const VOLUNTEER_SKILLS: VolunteerSkill[] = [
  'medical', 'search_rescue', 'first_aid', 'logistics', 'transportation', 'communications', 'food_distribution', 'technical_support',
];

/** AVAILABLE = ready and unassigned · ASSIGNED = has a task, not started · ON DUTY = working the task · OFFLINE = not reachable. */
export type VolunteerStatus = 'available' | 'assigned' | 'on_duty' | 'offline';
export const VOLUNTEER_STATUSES: VolunteerStatus[] = ['available', 'assigned', 'on_duty', 'offline'];

/** The window a volunteer has declared. `unavailable` always goes together with the OFFLINE status. */
export type Availability = 'all_day' | 'daytime' | 'evening' | 'on_call' | 'unavailable';
export const AVAILABILITIES: Availability[] = ['all_day', 'daytime', 'evening', 'on_call', 'unavailable'];

export type AssignmentKind = 'incident' | 'shelter';
export interface Assignment {
  kind: AssignmentKind;
  /** Incident id (INC-…) or shelter id (S-…). */
  refId: string;
  /** Short title, e.g. "INC-2418 · Welfare check" or "Riverside Community Center". */
  label: string;
  location: string;
  at: Date;
  note?: string;
}

export interface Volunteer {
  id: string;
  communityId: string;
  name: string;
  /** First entry is the primary skill. */
  skills: VolunteerSkill[];
  /** Neighbourhood or base location. */
  location: string;
  availability: Availability;
  status: VolunteerStatus;
  assignment?: Assignment;
  phone: string;
  email: string;
  languages: string[];
  certifications: string[];
  lastActive: Date;
  note?: string;
}

/** A response team groups volunteers. A volunteer can be in at most one team. */
export interface VolunteerTeam {
  id: string;
  communityId: string;
  name: string;
  focus?: string;
  leaderId: string;
  memberIds: string[];
  /** Where the team was sent (members get the same assignment). */
  assignment?: Assignment;
  createdAt: Date;
}

export interface TeamDraft { name: string; focus: string; leaderId: string; memberIds: string[] }
