/** Coordinator Dashboard data contract. Mock / in-memory: nothing here is connected to a real identity or dispatch system. */

/** What the applicant asked to be verified as. */
export type ApplicantRole = 'volunteer' | 'team_lead' | 'shelter_staff' | 'medical_responder';
export const APPLICANT_ROLES: ApplicantRole[] = ['volunteer', 'team_lead', 'shelter_staff', 'medical_responder'];

/** pending = waiting for a coordinator · more_info = coordinator asked the applicant for something · approved / rejected = decided. */
export type ApplicationStatus = 'pending' | 'more_info' | 'approved' | 'rejected';
export type ApplicationDecision = Exclude<ApplicationStatus, 'pending'>;

export interface ApplicationDocument { name: string; provided: boolean }

/** An account waiting to be verified. Only "pending" and "more_info" applications are still in the coordinator's queue. */
export interface VerificationApplication {
  id: string;
  communityId: string;
  name: string;
  requestedRole: ApplicantRole;
  /** Organisation or group the applicant belongs to, if any. */
  organization?: string;
  email: string;
  phone: string;
  submittedAt: Date;
  skills: string[];
  statement: string;
  documents: ApplicationDocument[];
  status: ApplicationStatus;
  decidedAt?: Date;
  /** Reason or request shown with the decision. */
  decisionNote?: string;
}

/** Why a team member escalated to the coordinator (Team Member Dashboard). */
export type EscalationReason = 'more_people' | 'resources' | 'safety' | 'access' | 'medical' | 'other';
export const ESCALATION_REASONS: EscalationReason[] = ['more_people', 'resources', 'safety', 'access', 'medical', 'other'];

/** A message from a team member that needs the coordinator's decision. In-memory (mock): nothing is sent to a real dispatcher. */
export interface Escalation {
  id: string;
  communityId: string;
  fromId: string;
  fromName: string;
  team: string;
  reason: EscalationReason;
  /** Incident this is about, if any. */
  incidentId?: string;
  details: string;
  createdAt: Date;
}
