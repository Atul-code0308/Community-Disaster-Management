/**
 * Pure rules of the Team Member Dashboard (no React, no icons). A team member sees only what is assigned to their team (or to them),
 * plus the alerts that matter where they work. Everything is derived from the same lists the coordinator pages use, so the two
 * dashboards cannot disagree. Nothing here changes data; the hook in hooks/useTeamMember.ts applies the allowed actions.
 */
import type { EscalationReason } from '@/data/coordinatorTypes';
import type { DashboardActivity, DashboardAlert, DashboardShelter } from '@/data/dashboardTypes';
import type { HelpRequest } from '@/data/helpTypes';
import type { MapTeam } from '@/data/mapTypes';
import type { Message } from '@/data/commsTypes';
import type { MatrixIncident, MatrixResource, MatrixStatus } from '@/data/matrixTypes';
import type { Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { bySeverity } from '@/lib/dashboard';
import { isOpen, requestLabel, urgencyMeta, helpTypeMeta, lastUpdate, stageIndex } from '@/lib/help';
import { byPriorityThenAge, STATUS_TITLE } from '@/lib/matrixCore';
import type { Status } from '@/lib/status';
import { FIELD_STAGES, type FieldStage } from '@/lib/roles';

/* ───────────── who is the team member ───────────── */
export interface MemberContext { volunteer: Volunteer; team?: VolunteerTeam }

/** Volunteers that belong to a response team: the people this dashboard is meant for. */
export const memberOptions = (volunteers: Volunteer[], teams: VolunteerTeam[]) =>
  teams.flatMap((t) => t.memberIds.map((id) => volunteers.find((v) => v.id === id)).filter((v): v is Volunteer => !!v).map((v) => ({ volunteer: v, team: t })));

export function resolveMember(volunteers: Volunteer[], teams: VolunteerTeam[], communityId: string, preferredId?: string): MemberContext | null {
  void communityId;
  if (!preferredId) return null;
  const options = memberOptions(volunteers, teams);
  return options.find((o) => o.volunteer.id === preferredId) ?? null;
}

/* ───────────── region ───────────── */
const STOP = new Set(['road', 'street', 'avenue', 'lane', 'court', 'drive', 'district', 'neighborhood', 'town', 'north', 'south', 'east', 'west', 'near', 'area', 'with', 'from', 'zone', 'radius']);
const tokens = (text: string) => text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !STOP.has(w));

/** Words that describe where this person works: their base, their post, and the locations of their incidents. */
export function areaTokens(ctx: MemberContext, incidents: MatrixIncident[], shelter?: DashboardShelter): Set<string> {
  const parts = [ctx.volunteer.location, ctx.volunteer.assignment?.location, ctx.team?.assignment?.location, shelter?.name, shelter?.address, ...incidents.map((i) => i.location)];
  return new Set(parts.filter((p): p is string => !!p).flatMap(tokens));
}

/* ───────────── assignments ───────────── */
/**
 * Open incidents that belong to this member: the ones the Response Matrix gives to their team, plus an incident they were sent to
 * personally (when they are not on a team) or their team was sent to on the roster and the matrix has not given it to someone else.
 */
export function assignedIncidents(all: MatrixIncident[], ctx: MemberContext): MatrixIncident[] {
  const teamName = ctx.team?.name;
  const rosterRefs = new Set<string>();
  for (const a of [ctx.volunteer.assignment, ctx.team?.assignment]) if (a?.kind === 'incident') rosterRefs.add(a.refId);
  return all
    .filter((i) => i.status !== 'resolved' && ((teamName && i.team === teamName) || (rosterRefs.has(i.id) && (!i.team || i.team === teamName))))
    .sort(byPriorityThenAge);
}

export function assignedShelter(shelters: DashboardShelter[], ctx: MemberContext): DashboardShelter | undefined {
  const a = [ctx.team?.assignment, ctx.volunteer.assignment].find((x) => x?.kind === 'shelter');
  return a ? shelters.find((s) => s.id === a.refId) : undefined;
}

/** Open help requests the coordinator gave to this team, most urgent first. Requests nobody has assigned never show up here. */
export function assignedRequests(lists: HelpRequest[][], ctx: MemberContext): HelpRequest[] {
  const team = ctx.team?.name;
  if (!team) return [];
  const seen = new Set<number>(); const out: HelpRequest[] = [];
  for (const r of lists.flat()) if (isOpen(r) && r.assignedTeam === team && stageIndex(r.stage) >= stageIndex('team_assigned') && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
  return out.sort((a, b) => urgencyMeta(a.urgency).rank - urgencyMeta(b.urgency).rank || a.createdAt.getTime() - b.createdAt.getTime());
}

/* ───────────── what a team member may change ───────────── */
/** The next field stage, or undefined when the next step (resolving) belongs to the coordinator. */
export function nextFieldStage(status: MatrixStatus): FieldStage | undefined {
  const i = (FIELD_STAGES as readonly string[]).indexOf(status);
  return i >= 0 ? FIELD_STAGES[i + 1] : undefined;
}
export const NEXT_STAGE_LABEL: Record<FieldStage, string> = {
  team_assigned: 'Team assigned', responding: 'We are responding', on_site: 'We are on site', assistance_provided: 'Assistance provided',
};
/** Why a status change is not offered (shown instead of a silent missing button). */
export const stageHint = (status: MatrixStatus) =>
  status === 'assistance_provided' ? 'Assistance is recorded. The coordinator closes the incident.' : nextFieldStage(status) ? undefined : `Status “${STATUS_TITLE[status]}” is set by the coordinator.`;

export const NOTE_MIN = 5;
export const NOTE_MAX = 500;
export function validateNote(text: string): string | null {
  const t = text.trim();
  if (t.length < NOTE_MIN) return `Write at least ${NOTE_MIN} characters so the coordinator can use it.`;
  if (t.length > NOTE_MAX) return `Updates can be up to ${NOTE_MAX} characters (this one is ${t.length}).`;
  return null;
}

export const ESCALATION_LABEL: Record<EscalationReason, { label: string; hint: string }> = {
  more_people: { label: 'We need more people', hint: 'Extra volunteers or another team' },
  resources: { label: 'We need equipment or supplies', hint: 'Something is missing or running out' },
  safety: { label: 'Safety concern for the team', hint: 'Danger to responders' },
  access: { label: 'Cannot reach or enter the location', hint: 'Road, water or access blocked' },
  medical: { label: 'Medical emergency', hint: 'Someone is hurt or needs a medic' },
  other: { label: 'Something else', hint: 'Explain below' },
};
export const DETAILS_MIN = 10;
export function validateEscalation(reason: string, details: string): { reason?: string; details?: string } {
  const out: { reason?: string; details?: string } = {};
  if (!(reason in ESCALATION_LABEL)) out.reason = 'Choose what you need from the coordinator.';
  const t = details.trim();
  if (t.length < DETAILS_MIN) out.details = `Add at least ${DETAILS_MIN} characters so the coordinator knows what to do.`;
  else if (t.length > NOTE_MAX) out.details = `Up to ${NOTE_MAX} characters (this one is ${t.length}).`;
  return out;
}

/* ───────────── relevant alerts ───────────── */
export interface RelevantAlert { alert: DashboardAlert; reasons: string[] }

/** Alerts that matter to this person: in their area, about the hazard of one of their incidents, or critical for everyone. */
export function relevantAlerts(alerts: DashboardAlert[], area: Set<string>, mine: MatrixIncident[]): RelevantAlert[] {
  const categories = new Set(mine.map((i) => i.category));
  const out: RelevantAlert[] = [];
  for (const alert of alerts) {
    const reasons: string[] = [];
    if (tokens(`${alert.location} ${alert.title}`).some((w) => area.has(w))) reasons.push('In your area');
    if (categories.has(alert.category)) reasons.push('Same hazard as your incident');
    if (alert.severity === 'critical') reasons.push('Critical for the whole community');
    if (reasons.length) out.push({ alert, reasons });
  }
  return out.sort((a, b) => bySeverity(a.alert, b.alert) || b.alert.issuedAt.getTime() - a.alert.issuedAt.getTime());
}

/* ───────────── team and resources ───────────── */
export interface ResourceRow { incidentId: string; resource: MatrixResource }
export const incidentResources = (mine: MatrixIncident[]): ResourceRow[] => mine.flatMap((i) => i.resources.map((resource) => ({ incidentId: i.id, resource })));
export const RESOURCE_STATE_LABEL: Record<MatrixResource['state'], { label: string; tone: Status }> = {
  assigned: { label: 'Assigned', tone: 'safe' }, requested: { label: 'Requested', tone: 'warning' }, needed: { label: 'Still needed', tone: 'high' },
};

/** Other teams (ambulance, rescue, public works...) working on the same incidents, from the map's team list. */
export const partnerTeams = (mapTeams: MapTeam[], mine: MatrixIncident[], ownTeam?: string): MapTeam[] => {
  const ids = new Set(mine.map((i) => i.id));
  return mapTeams.filter((t) => t.assignedIncidentId && ids.has(t.assignedIncidentId) && t.name !== ownTeam);
};

/* ───────────── tasks requiring attention ───────────── */
export type TaskTarget = { type: 'incident' | 'request' | 'alert' | 'chat' | 'status'; id: string };
export interface Task { id: string; tone: Status; title: string; detail: string; at?: Date; target: TaskTarget; actionLabel: string }
const TONE_RANK: Record<Status, number> = { critical: 0, high: 1, warning: 2, info: 3, safe: 4, inactive: 5 };

/** Minutes without any update before an incident is flagged "update due". */
export const updateDueMinutes = (i: MatrixIncident) => (i.priority === 'critical' || i.priority === 'high' ? 30 : 60);
export const lastTouch = (i: MatrixIncident): Date => {
  const times = [i.reportedAt, i.times[i.status], i.log[0]?.at].filter((d): d is Date => !!d).map((d) => d.getTime());
  return new Date(Math.max(...times));
};

export interface TaskInput {
  incidents: MatrixIncident[]; requests: HelpRequest[]; alerts: RelevantAlert[]; urgentMessages: Message[]; volunteer: Volunteer; teamChatId?: string; now: number;
}
export function buildTasks({ incidents, requests, alerts, urgentMessages, volunteer, teamChatId, now }: TaskInput): Task[] {
  const tasks: Task[] = [];
  const tone = (p: MatrixIncident['priority']): Status => (p === 'critical' ? 'critical' : p === 'high' ? 'high' : 'warning');
  for (const i of incidents) {
    if (i.status === 'team_assigned') tasks.push({ id: `start-${i.id}`, tone: tone(i.priority), title: `Start ${i.id}: ${i.type}`, detail: `Your team was assigned at ${i.location}. Report when you are on the way.`, at: i.times.team_assigned ?? lastTouch(i), target: { type: 'incident', id: i.id }, actionLabel: 'Open incident' });
    const needed = i.resources.filter((r) => r.state !== 'assigned');
    if (needed.length) tasks.push({ id: `res-${i.id}`, tone: needed.some((r) => r.state === 'needed') ? 'high' : 'warning', title: `${i.id}: resources not in place`, detail: needed.map((r) => `${r.name} (${r.state === 'needed' ? 'still needed' : 'requested'})`).join(', '), target: { type: 'incident', id: i.id }, actionLabel: 'Open incident' });
    const waited = Math.floor((now - lastTouch(i).getTime()) / 60000);
    if (i.status !== 'assistance_provided' && i.status !== 'team_assigned' && waited >= updateDueMinutes(i)) tasks.push({ id: `due-${i.id}`, tone: 'warning', title: `Progress update due for ${i.id}`, detail: `Nothing has been recorded for ${waited} min. Tell the coordinator how it is going.`, at: lastTouch(i), target: { type: 'incident', id: i.id }, actionLabel: 'Post update' });
  }
  for (const r of requests) {
    const tone: Status = r.urgency === 'critical' ? 'critical' : r.urgency === 'high' ? 'high' : 'warning';
    if (r.stage === 'team_assigned') tasks.push({ id: `req-${r.id}`, tone, title: `${requestLabel(r)}: go to ${r.location}`, detail: `${helpTypeMeta(r.type).label} · ${urgencyMeta(r.urgency).label}. Mark it “on the way” when you leave.`, at: lastUpdate(r), target: { type: 'request', id: String(r.id) }, actionLabel: 'Open request' });
  }
  for (const { alert } of alerts) if (alert.severity === 'critical') tasks.push({ id: `alert-${alert.id}`, tone: 'critical', title: `Read: ${alert.title}`, detail: alert.location, at: alert.issuedAt, target: { type: 'alert', id: alert.id }, actionLabel: 'Read alert' });
  if (urgentMessages.length && teamChatId) {
    const top = urgentMessages.some((m) => m.priority === 'emergency') ? 'critical' : 'high';
    tasks.push({ id: 'chat-urgent', tone: top, title: `${urgentMessages.length} urgent team ${urgentMessages.length === 1 ? 'message' : 'messages'}`, detail: urgentMessages[urgentMessages.length - 1].body.slice(0, 110), at: urgentMessages[urgentMessages.length - 1].at, target: { type: 'chat', id: teamChatId }, actionLabel: 'Read messages' });
  }
  if (volunteer.status === 'assigned') tasks.push({ id: 'status-start', tone: 'info', title: 'Confirm you are on duty', detail: `You are assigned${volunteer.assignment ? ` to ${volunteer.assignment.label}` : ''} but have not started duty.`, target: { type: 'status', id: volunteer.id }, actionLabel: 'Start duty' });
  return tasks.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone] || (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
}

/* ───────────── recent activity ───────────── */
/** What happened on this member's incidents (their own updates included), plus community activity that names their team or incidents. */
export function memberActivity(args: { incidents: MatrixIncident[]; community: DashboardActivity[]; ctx: MemberContext }): DashboardActivity[] {
  const { incidents, community, ctx } = args;
  const ids = incidents.map((i) => i.id);
  const needles = [ctx.team?.name, ctx.volunteer.name, ...ids].filter((x): x is string => !!x);
  const fromLogs: DashboardActivity[] = incidents.flatMap((i) => i.log
    .filter((e) => e.kind === 'note' || e.kind === 'status' || e.kind === 'priority')
    .map((e): DashboardActivity => ({ id: `ML-${e.id}`, kind: 'progress_update', title: e.kind === 'note' ? 'Progress note' : e.kind === 'priority' ? 'Priority changed' : 'Status update', detail: `${i.id} · ${e.text}${e.author ? ` (${e.author})` : ''}`, at: e.at })));
  // Incident updates already appear from the incident's own log, so the coordinator-feed copy of them is left out.
  const fromCommunity = community.filter((a) => !(a.kind === 'progress_update' && /^INC-/.test(a.title)) && needles.some((n) => a.detail.includes(n) || a.title.includes(n)));
  const seen = new Set<string>();
  return [...fromLogs, ...fromCommunity].filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true))).sort((a, b) => b.at.getTime() - a.at.getTime());
}
