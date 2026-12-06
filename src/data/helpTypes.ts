/** Resident-facing "Request Help" data contract. All requests are simulated; nothing is sent to real services. */

export type HelpType =
  | 'medical' | 'rescue' | 'evacuation' | 'food' | 'water' | 'shelter' | 'transportation' | 'missing_person' | 'other';

export type HelpUrgency = 'critical' | 'high' | 'medium' | 'low';

/** Citizen-facing lifecycle: Request Received ↓ Verified ↓ Team Assigned ↓ Help On The Way ↓ Assistance Provided. */
export type HelpStage = 'received' | 'verified' | 'team_assigned' | 'on_the_way' | 'provided';
export const HELP_STAGES: HelpStage[] = ['received', 'verified', 'team_assigned', 'on_the_way', 'provided'];

export type SpecialNeed =
  | 'mobility' | 'elderly' | 'children' | 'pregnant' | 'medication' | 'oxygen' | 'pets' | 'language' | 'sensory';

export interface HelpRequest {
  /** Numeric part of "HELP REQUEST #10482". */
  id: number;
  communityId: string;
  type: HelpType;
  location: string;
  /** true when the location came from the (simulated) "use my location" button. */
  locationFromGps: boolean;
  people: number;
  urgency: HelpUrgency;
  specialNeeds: SpecialNeed[];
  description: string;
  attachments: { name: string; size: number; type: string }[];
  createdAt: Date;
  stage: HelpStage;
  assignedTeam?: string;
  /** Timestamp for every stage reached, in order. */
  history: { stage: HelpStage; at: Date }[];
  /** true => created in this browser session. The demo clock moves these along on its own and the dashboard counts them. */
  session?: boolean;
}
