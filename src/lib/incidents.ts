import type { DamageLevel, IncidentReport, IncidentReportSeverity, ReportStage } from '@/data/alertTypes';
import type { HazardCategory, ResponseStage } from '@/data/dashboardTypes';
import type { MatrixStatus } from '@/data/matrixTypes';

/** What the person who reported an incident sees at each operational step (same eight steps as the Response Matrix timeline). */
export const TRACKER_HINT: Record<MatrixStatus, string> = {
  reported: 'Your report has been received and logged.',
  verified: 'The verification desk confirmed the details.',
  prioritized: 'The incident has been ranked by urgency.',
  team_assigned: 'A response team has been chosen.',
  responding: 'The team has been dispatched and is on its way.',
  on_site: 'The team has arrived at the location.',
  assistance_provided: 'Help has been given; the team is finishing up.',
  resolved: 'The incident is closed.',
};

export const INCIDENT_TYPES: { value: string; label: string; category: HazardCategory; team: string }[] = [
  { value: 'flood', label: 'Flooding / rising water', category: 'flood', team: 'Rescue Team 2' },
  { value: 'trapped', label: 'Trapped or missing person', category: 'rescue', team: 'Rescue Team 4' },
  { value: 'medical', label: 'Medical emergency', category: 'medical', team: 'Ambulance 1' },
  { value: 'hazmat', label: 'Chemical / hazardous material', category: 'hazmat', team: 'Hazmat Unit 1' },
  { value: 'fire', label: 'Fire or smoke', category: 'wildfire', team: 'Fire Response Unit 3' },
  { value: 'power', label: 'Power line down / outage', category: 'power', team: 'Utility Crew 2' },
  { value: 'road', label: 'Road blocked / damaged', category: 'roads', team: 'Public Works Crew 1' },
  { value: 'landslide', label: 'Landslide / slope failure', category: 'landslide', team: 'Public Works Crew 3' },
  { value: 'structural', label: 'Building or structural damage', category: 'structural', team: 'Structural Assessment Team' },
  { value: 'welfare', label: 'Welfare check needed', category: 'welfare', team: 'Volunteer Team 6' },
  { value: 'other', label: 'Other hazard', category: 'rescue', team: 'Response Coordination Desk' },
];

export const INCIDENT_SEVERITIES: { value: IncidentReportSeverity; label: string; hint: string }[] = [
  { value: 'critical', label: 'Critical – life at immediate risk', hint: 'People are in immediate danger' },
  { value: 'high', label: 'High – serious, urgent', hint: 'Serious situation, needs fast help' },
  { value: 'medium', label: 'Medium – needs attention', hint: 'Hazard present, no one in immediate danger' },
  { value: 'low', label: 'Low – minor / for the record', hint: 'Minor issue' },
];

export const DAMAGE_OPTIONS: { value: DamageLevel; label: string }[] = [
  { value: 'none', label: 'None observed' }, { value: 'minor', label: 'Minor (cosmetic / localised)' },
  { value: 'moderate', label: 'Moderate (partly unusable)' }, { value: 'severe', label: 'Severe (collapse / impassable)' },
];

export const teamFor = (type: string) => INCIDENT_TYPES.find((t) => t.value === type)?.team ?? 'Response Coordination Desk';
export const typeLabel = (type: string) => INCIDENT_TYPES.find((t) => t.value === type)?.label ?? type;

export const toDashboardStage = (s: ReportStage): ResponseStage =>
  s === 'reported' || s === 'under_verification' ? 'reported' : s === 'verified' ? 'verified' : s === 'response_assigned' ? 'assigned' : 'resolved';

export const stageNote = (r: IncidentReport) =>
  r.stage === 'resolved' ? 'Closed' : r.stage === 'response_assigned' ? `${r.assignedTeam} · assigned` : r.stage === 'verified' ? 'Awaiting team assignment' : 'Awaiting verification';

/** Shared with the form for validation of loosely-formatted phone numbers. */
export const PHONE_RE = /^[+()\d][\d\s().-]{6,19}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
