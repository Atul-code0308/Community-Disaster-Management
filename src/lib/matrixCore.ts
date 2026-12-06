/**
 * Pure rules of the Response Matrix (no React, no icons): status/priority vocabulary, how coordinator changes
 * (`IncidentOps`) are layered on an incident, how they map onto the Dashboard and the citizen report tracker.
 */
import type { ReportStage } from '@/data/alertTypes';
import type { ResourceAllocation } from '@/data/resourceTypes';
import type { DashboardActivity, DashboardIncident, ResponseStage, Severity } from '@/data/dashboardTypes';
import {
  MATRIX_STATUSES, type IncidentLogEntry, type IncidentOps, type MatrixBase, type MatrixIncident, type MatrixResource, type MatrixStatus, type Priority,
} from '@/data/matrixTypes';

/** Column headings. */
export const STATUS_LABEL: Record<MatrixStatus, string> = {
  reported: 'REPORTED', verified: 'VERIFIED', prioritized: 'PRIORITIZED', team_assigned: 'TEAM ASSIGNED',
  responding: 'RESPONDING', on_site: 'ON SITE', assistance_provided: 'ASSISTANCE PROVIDED', resolved: 'RESOLVED',
};
/** Sentence-case names for messages and menus. */
export const STATUS_TITLE: Record<MatrixStatus, string> = {
  reported: 'Reported', verified: 'Verified', prioritized: 'Prioritized', team_assigned: 'Team assigned',
  responding: 'Responding', on_site: 'On site', assistance_provided: 'Assistance provided', resolved: 'Resolved',
};
/** Names used by the incident timeline (the "Responding" column is the "Dispatched" step). */
export const TIMELINE_LABEL: Record<MatrixStatus, string> = {
  reported: 'Reported', verified: 'Verified', prioritized: 'Prioritized', team_assigned: 'Team Assigned',
  responding: 'Dispatched', on_site: 'On Site', assistance_provided: 'Assistance Provided', resolved: 'Resolved',
};

export const statusRank = (s: MatrixStatus) => MATRIX_STATUSES.indexOf(s);
const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export const priorityRank = (p: Priority) => PRIORITY_RANK[p];

export const severityToPriority = (s: Severity): Priority => (s === 'critical' ? 'critical' : s === 'high' ? 'high' : s === 'warning' ? 'medium' : 'low');
export const priorityToSeverity = (p: Priority): Severity => (p === 'critical' ? 'critical' : p === 'high' ? 'high' : p === 'medium' ? 'warning' : 'info');

/* ---------- mapping to the other parts of the app ---------- */
export const toDashboardStage = (s: MatrixStatus): ResponseStage =>
  s === 'reported' ? 'reported' : s === 'verified' || s === 'prioritized' ? 'verified' : s === 'team_assigned' ? 'assigned'
    : s === 'responding' ? 'responding' : s === 'resolved' ? 'resolved' : 'on_site';
export const fromDashboardStage = (s: ResponseStage): MatrixStatus =>
  s === 'assigned' ? 'team_assigned' : s;

/** Citizen-facing tracker (Report Incident page). */
export const toReportStage = (s: MatrixStatus): ReportStage =>
  s === 'reported' ? 'reported' : s === 'verified' || s === 'prioritized' ? 'verified' : s === 'resolved' ? 'resolved' : 'response_assigned';
export const fromReportStage = (s: ReportStage): MatrixStatus =>
  s === 'reported' || s === 'under_verification' ? 'reported' : s === 'verified' ? 'verified' : s === 'response_assigned' ? 'team_assigned' : 'resolved';

/* ---------- rules ---------- */
/** A team must be assigned before an incident can be dispatched, be on site, or have assistance provided. */
export const needsTeam = (s: MatrixStatus) => statusRank(s) >= statusRank('team_assigned') && s !== 'resolved';
export type MoveCheck = { ok: true } | { ok: false; reason: 'team' };
export function checkMove(i: { team?: string }, to: MatrixStatus): MoveCheck {
  return needsTeam(to) && !i.team ? { ok: false, reason: 'team' } : { ok: true };
}
/** Team can be removed only while no team is needed (before assignment, or once resolved). */
export const canUnassign = (status: MatrixStatus) => !needsTeam(status);
/** Assigning a team to a prioritized incident moves it on to TEAM ASSIGNED. */
export const statusAfterAssign = (status: MatrixStatus): MatrixStatus => (status === 'prioritized' ? 'team_assigned' : status);

/** Short note shown by the Dashboard next to an incident. */
export function statusNote(status: MatrixStatus, team?: string): string {
  const t = team ?? 'Team';
  switch (status) {
    case 'reported': return 'Awaiting verification';
    case 'verified': return 'Awaiting prioritization';
    case 'prioritized': return team ? `Prioritized · ${team} pre-assigned` : 'Awaiting team assignment';
    case 'team_assigned': return `${t} · assigned`;
    case 'responding': return `${t} · dispatched`;
    case 'on_site': return `${t} · on site`;
    case 'assistance_provided': return `${t} · assistance provided`;
    case 'resolved': return 'Closed';
  }
}

/* ---------- layering ---------- */
/** Resources the coordinator can edit on an incident (inventory assignments are managed on the Resources page). */
export const editableResources = (list: MatrixResource[]) => list.filter((r) => !r.allocationId);

export function resolveIncident(base: MatrixBase, ops?: IncidentOps, allocations: ResourceAllocation[] = []): MatrixIncident {
  const status = ops?.status ?? base.status;
  const rank = statusRank(status);
  const times: MatrixIncident['times'] = {};
  for (const s of MATRIX_STATUSES) {
    if (statusRank(s) > rank) continue;
    const t = ops?.stageTimes?.[s] ?? base.stageTimes[s];
    if (t) times[s] = t;
  }
  const team = ops?.team !== undefined ? (ops.team ?? undefined) : base.team;
  const seed: IncidentLogEntry = { id: `${base.id}:reported`, at: base.reportedAt, kind: 'reported', text: `Incident reported · ${base.reporter}` };
  const log = [seed, ...(ops?.log ?? [])].sort((a, b) => b.at.getTime() - a.at.getTime());
  return {
    id: base.id, type: base.type, category: base.category, location: base.location, severity: base.severity,
    description: base.description, peopleAffected: base.peopleAffected, reportedAt: base.reportedAt, reporter: base.reporter,
    status, priority: ops?.priority ?? severityToPriority(base.severity), team,
    resources: [
      ...(ops?.resources ?? base.resources),
      ...allocations.filter((a) => a.incidentId === base.id).map((a): MatrixResource => ({ id: `alloc-${a.id}`, name: a.name, quantity: a.quantity, state: 'assigned', allocationId: a.id })),
    ],
    times, log, fromReport: base.fromReport,
  };
}

/** Dashboard view of an incident with coordinator changes applied (status, severity ← priority, note). */
export function applyOpsToDashboard(i: DashboardIncident, ops?: IncidentOps): DashboardIncident {
  if (!ops) return i;
  const status = ops.status ?? fromDashboardStage(i.stage);
  const team = ops.team !== undefined ? (ops.team ?? undefined) : teamFromNote(i.note);
  const changed = ops.status !== undefined || ops.team !== undefined;
  return {
    ...i,
    stage: toDashboardStage(status),
    severity: ops.priority ? priorityToSeverity(ops.priority) : i.severity,
    note: changed ? statusNote(status, team) : i.note,
  };
}
/** Existing dashboard notes look like "Rescue Team 2 · ETA 6 min": the team is the part before the dot. */
function teamFromNote(note: string): string | undefined {
  const head = note.split(' · ')[0];
  return /(team|unit|crew|ambulance|volunteer)/i.test(head) ? head : undefined;
}

/** Coordinator actions that belong in the Dashboard's "Recent activity" feed. */
export function opsActivity(allOps: Record<string, IncidentOps>, incidents: DashboardIncident[]): DashboardActivity[] {
  const out: DashboardActivity[] = [];
  for (const i of incidents) {
    for (const e of allOps[i.id]?.log ?? []) {
      if (e.kind === 'team') out.push({ id: `OP-${e.id}`, kind: 'team_assigned', title: 'Team assigned', detail: `${e.subject ?? 'Team'} assigned to ${i.id}, ${i.location}`, at: e.at });
      else if (e.kind === 'resolved') out.push({ id: `OP-${e.id}`, kind: 'incident_resolved', title: 'Incident resolved', detail: `${i.id} · ${i.type} at ${i.location}`, at: e.at });
      else if (e.kind === 'resource' && e.subject) out.push({ id: `OP-${e.id}`, kind: 'resource_deployed', title: 'Resource assigned', detail: `${e.subject ?? 'Resources'} assigned to ${i.id}`, at: e.at });
    }
  }
  return out.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/* ---------- board helpers ---------- */
export function summarize(list: MatrixIncident[]) {
  const n = (s: MatrixStatus) => list.filter((i) => i.status === s).length;
  return {
    total: list.length,
    critical: list.filter((i) => i.priority === 'critical' && i.status !== 'resolved').length,
    responding: n('responding'), onSite: n('on_site'), assistance: n('assistance_provided'), resolved: n('resolved'),
  };
}

/** Highest priority first, then the longest-waiting. */
export const byPriorityThenAge = (a: MatrixIncident, b: MatrixIncident) =>
  priorityRank(a.priority) - priorityRank(b.priority) || a.reportedAt.getTime() - b.reportedAt.getTime();

export function groupByStatus(list: MatrixIncident[]): Record<MatrixStatus, MatrixIncident[]> {
  const out = Object.fromEntries(MATRIX_STATUSES.map((s) => [s, [] as MatrixIncident[]])) as Record<MatrixStatus, MatrixIncident[]>;
  for (const i of [...list].sort(byPriorityThenAge)) out[i.status].push(i);
  return out;
}

export function matchesQuery(i: MatrixIncident, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || [i.id, i.type, i.location, i.team ?? '', i.description].some((x) => x.toLowerCase().includes(s));
}

export type StepState = 'done' | 'current' | 'todo';
export function timelineSteps(i: MatrixIncident): { status: MatrixStatus; label: string; at?: Date; state: StepState }[] {
  const rank = statusRank(i.status);
  return MATRIX_STATUSES.map((s) => ({
    status: s, label: TIMELINE_LABEL[s], at: i.times[s],
    state: statusRank(s) < rank ? 'done' : statusRank(s) === rank ? 'current' : 'todo',
  }));
}

/* ---------- resources ---------- */
export const RESOURCE_STATE_LABEL = { assigned: 'Assigned', requested: 'Requested', needed: 'Needed' } as const;
const resourceLabel = (r: MatrixResource) => (r.quantity > 1 ? `${r.name} ×${r.quantity}` : r.name);

/** "3 resources · 2 assigned" for cards. */
export function resourceSummary(list: MatrixResource[]): string {
  if (list.length === 0) return 'No resources';
  const assigned = list.filter((r) => r.state === 'assigned').length;
  return `${list.length} ${list.length === 1 ? 'resource' : 'resources'} · ${assigned} assigned`;
}

/** Describes what changed between two resource lists (for the activity log) and which resources were newly assigned. */
export function diffResources(prev: MatrixResource[], next: MatrixResource[]): { changed: boolean; summary: string; deployed?: string } {
  const before = new Map(prev.map((r) => [r.id, r]));
  const parts: string[] = [];
  const deployed: string[] = [];
  for (const r of next) {
    const old = before.get(r.id);
    if (!old) {
      parts.push(`added ${resourceLabel(r)} (${r.state})`);
      if (r.state === 'assigned') deployed.push(resourceLabel(r));
      continue;
    }
    if (old.state !== r.state) {
      parts.push(`${resourceLabel(r)} ${old.state} → ${r.state}`);
      if (r.state === 'assigned') deployed.push(resourceLabel(r));
    }
    if (old.quantity !== r.quantity) parts.push(`${r.name} quantity ${old.quantity} → ${r.quantity}`);
  }
  for (const r of prev) if (!next.some((n) => n.id === r.id)) parts.push(`removed ${resourceLabel(r)}`);
  return { changed: parts.length > 0, summary: parts.join('; '), deployed: deployed.length ? deployed.join(', ') : undefined };
}
