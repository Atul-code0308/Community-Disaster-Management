/**
 * Pure rules of the Coordinator Dashboard (no React, no icons): which help requests are still waiting for a team, which response
 * teams are free, which applications are still open, and the response / resolution figures. Everything is derived from the same
 * lists the other pages use, so the Dashboard cannot disagree with them.
 */
import { getAnalyticsData } from '@/data/analyticsData';
import type { ApplicantRole, ApplicationDecision, VerificationApplication } from '@/data/coordinatorTypes';
import type { HelpRequest } from '@/data/helpTypes';
import type { MapTeam } from '@/data/mapTypes';
import type { MatrixIncident } from '@/data/matrixTypes';
import type { Volunteer, VolunteerSkill } from '@/data/volunteerTypes';
import {
  change, computeKpis, defaultFilters, filterIncidents, previousWindow, resolveWindow, type Change, type Kpis,
} from '@/lib/analyticsCore';
import { isOpen, isUnassigned, urgencyMeta } from '@/lib/help';
import { byPriorityThenAge } from '@/lib/matrixCore';
import { VOLUNTEER_SKILLS } from '@/lib/volunteerCore';

/* ───────────── account verification ───────────── */
export const ROLE_LABEL: Record<ApplicantRole, string> = {
  volunteer: 'Volunteer', team_lead: 'Team lead', shelter_staff: 'Shelter staff', medical_responder: 'Medical responder',
};
export const DECISION_ACTIVITY: Record<ApplicationDecision, string> = {
  approved: 'Account approved', rejected: 'Account rejected', more_info: 'More information requested',
};
export const isOpenApplication = (a: VerificationApplication) => a.status === 'pending' || a.status === 'more_info';
export const missingDocuments = (a: VerificationApplication) => a.documents.filter((d) => !d.provided).map((d) => d.name);

/** Applications still needing a decision: waiting ones first (oldest first), then those waiting on the applicant. */
export function openApplications(list: VerificationApplication[]): VerificationApplication[] {
  const rank = (a: VerificationApplication) => (a.status === 'pending' ? 0 : 1);
  return list.filter(isOpenApplication).sort((a, b) => rank(a) - rank(b) || a.submittedAt.getTime() - b.submittedAt.getTime());
}

/* ───────────── unassigned help requests ───────────── */
/** Open help requests with no team yet, most urgent first, then the ones that have waited longest. */
export function unassignedRequests(...lists: HelpRequest[][]): HelpRequest[] {
  const seen = new Set<number>();
  const out: HelpRequest[] = [];
  for (const r of lists.flat()) if (isOpen(r) && isUnassigned(r) && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
  return out.sort((a, b) => urgencyMeta(a.urgency).rank - urgencyMeta(b.urgency).rank || a.createdAt.getTime() - b.createdAt.getTime());
}
export const isUrgentRequest = (r: HelpRequest) => r.urgency === 'critical' || r.urgency === 'high';

/* ───────────── response teams ───────────── */
export interface TeamRow {
  team: MapTeam;
  availability: 'available' | 'deployed';
  /** Open incidents this team is assigned to in the Response Matrix. */
  incidentIds: string[];
  /** One line on where the team is or what it is doing. */
  where: string;
}

/**
 * A team is deployed when the Response Matrix has it on an open incident, or when the map says it is out and nothing in the matrix
 * contradicts that. Resolving an incident or taking the team off it frees the team again.
 */
export function buildTeamBoard(teams: MapTeam[], incidents: MatrixIncident[]): TeamRow[] {
  const load = new Map<string, string[]>();
  for (const i of incidents) if (i.team && i.status !== 'resolved') load.set(i.team, [...(load.get(i.team) ?? []), i.id]);
  const rows = teams.map((team): TeamRow => {
    const incidentIds = load.get(team.name) ?? [];
    let deployed: boolean;
    if (incidentIds.length) deployed = true;
    else if (team.status === 'staging') deployed = false;
    else if (team.assignedIncidentId) deployed = !incidents.some((i) => i.id === team.assignedIncidentId); // matrix knows the incident: it let the team go
    else deployed = true;
    const where = incidentIds.length ? `Assigned to ${incidentIds.join(', ')}` : deployed ? team.note : team.status === 'staging' ? team.note : 'Free again after its last assignment';
    return { team, availability: deployed ? 'deployed' : 'available', incidentIds, where };
  });
  // Free teams first (that is what a coordinator is looking for), then by name.
  return rows.sort((a, b) => Number(a.availability === 'deployed') - Number(b.availability === 'deployed') || a.team.name.localeCompare(b.team.name, undefined, { numeric: true }));
}
export function teamBoardCounts(rows: TeamRow[]) {
  const available = rows.filter((r) => r.availability === 'available').length;
  return { available, deployed: rows.length - available, total: rows.length };
}

/* ───────────── incidents ───────────── */
export const isActiveIncident = (i: MatrixIncident) => i.status !== 'resolved';
export const activeIncidents = (list: MatrixIncident[]) => list.filter(isActiveIncident).sort(byPriorityThenAge);
export const criticalActive = (list: MatrixIncident[]) => activeIncidents(list).filter((i) => i.priority === 'critical');

/* ───────────── volunteers ───────────── */
export interface SkillAvailability { skill: VolunteerSkill; available: number; total: number }
/** Skills that at least one volunteer has, with how many of them are free right now. Most available first. */
export function skillAvailability(list: Volunteer[]): SkillAvailability[] {
  return VOLUNTEER_SKILLS
    .map((skill) => ({ skill, total: list.filter((v) => v.skills.includes(skill)).length, available: list.filter((v) => v.skills.includes(skill) && v.status === 'available').length }))
    .filter((s) => s.total > 0)
    .sort((a, b) => b.available - a.available || b.total - a.total);
}

/* ───────────── response & resolution statistics ───────────── */
/** A measure needs at least this many data points before it is shown as a number. */
export const MIN_SAMPLE = 3;

export interface ResponseStats {
  /** Incidents reported in the window. */
  incidents: number;
  resolved: number;
  /** Share of reported incidents that are resolved (0-1). */
  resolvedShare: number | null;
  kpis: Kpis;
  /** Change in the median against the previous window of the same length, when there is data for both. */
  verifyChange: Change | null;
  respondChange: Change | null;
  resolveChange: Change | null;
  days: number;
}

/**
 * Last-7-days response figures for one community, from the demo analytics data (the Analytics page reads the same numbers).
 * Returns null when the window holds no incidents at all, so the panel can say there is nothing to show instead of printing zeros.
 */
export function responseStats(communityId: string): ResponseStats | null {
  const data = getAnalyticsData();
  const f = { ...defaultFilters(communityId), range: '7d' as const };
  const { win } = resolveWindow(f, data);
  const list = filterIncidents(data, f, win);
  if (list.length === 0) return null;
  const kpis = computeKpis(list);
  const prevWin = previousWindow(win, data);
  const prev = prevWin ? computeKpis(filterIncidents(data, f, prevWin)) : null;
  const diff = (cur: Kpis['verify'], old: Kpis['verify'] | undefined) => (old && cur.n >= MIN_SAMPLE && old.n >= MIN_SAMPLE ? change(cur.median, old.median, true) : null);
  const resolved = list.length - kpis.open;
  return {
    incidents: list.length, resolved, resolvedShare: list.length >= MIN_SAMPLE ? resolved / list.length : null, kpis, days: win.days,
    verifyChange: diff(kpis.verify, prev?.verify), respondChange: diff(kpis.respond, prev?.respond), resolveChange: diff(kpis.resolve, prev?.resolve),
  };
}
