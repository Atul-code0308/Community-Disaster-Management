import type { HazardCategory } from './dashboardTypes';

/** Five-level scale used by the Alert Center. (The dashboard/map keep their own 4-level `Severity`.) */
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export const ALERT_SEVERITIES: AlertSeverity[] = ['critical', 'high', 'medium', 'low', 'info'];

/** Who is speaking. Always shown with an icon + text label so it is never colour-only. */
export type AlertSource = 'official' | 'community' | 'unverified';

export type AlertLifecycle = 'active' | 'updated' | 'monitoring' | 'expiring' | 'expired';

export interface AttachmentMeta { name: string; size: number; type: string }

export interface CommunityAlert {
  id: string;
  communityId: string;
  title: string;
  category: HazardCategory;
  severity: AlertSeverity;
  location: string;
  issuedAt: Date;
  expiresAt?: Date;
  description: string;
  residentInstructions?: string;
  evacuationInstructions?: string;
  source: AlertSource;
  status: AlertLifecycle;
  attachments: AttachmentMeta[];
  /** true for alerts created in this session (shown with a "New" tag). */
  isNew?: boolean;
}

/* ---------- Incident reporting ---------- */
export type IncidentReportSeverity = 'critical' | 'high' | 'medium' | 'low';
export type DamageLevel = 'none' | 'minor' | 'moderate' | 'severe';

/** Citizen-facing lifecycle: Reported → Under Verification → Verified → Response Assigned → Resolved. */
export type ReportStage = 'reported' | 'under_verification' | 'verified' | 'response_assigned' | 'resolved';
export const REPORT_STAGES: ReportStage[] = ['reported', 'under_verification', 'verified', 'response_assigned', 'resolved'];

export interface IncidentReport {
  id: string;
  communityId: string;
  incidentType: string;
  category: HazardCategory;
  location: string;
  severity: IncidentReportSeverity;
  description: string;
  peopleAffected: number;
  medicalNeeded: boolean;
  infrastructureDamage: DamageLevel;
  attachments: AttachmentMeta[];
  anonymous: boolean;
  contact?: { name?: string; phone?: string; email?: string };
  reportedAt: Date;
  stage: ReportStage;
  assignedTeam?: string;
  /** Timestamps for each stage reached, in order. */
  history: { stage: ReportStage; at: Date }[];
}
