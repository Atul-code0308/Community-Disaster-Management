import { describe, expect, it } from 'vitest';
import { getSeedRoster } from '@/data/volunteerData';
import { getSeedQueue } from '@/data/coordinatorData';
import type { MatrixIncident, MatrixStatus } from '@/data/matrixTypes';
import { can, ROLE_PERMISSIONS } from '@/lib/roles';
import { navItemsFor } from '@/layout/navigation';
import {
  assignedIncidents, assignedRequests, buildTasks, nextFieldStage, relevantAlerts, resolveMember, validateEscalation, validateNote, areaTokens,
} from '@/lib/teamMember';
import { getDashboardData } from '@/data/dashboardData';

const NOW = Date.now();
const inc = (over: Partial<MatrixIncident> & { id: string }): MatrixIncident => ({
  type: 'Welfare check', category: 'welfare', location: 'Riverside Senior Apartments', severity: 'high', description: '', peopleAffected: 3,
  reportedAt: new Date(NOW - 5 * 60_000), reporter: 'x', status: 'team_assigned', priority: 'high', resources: [], times: {}, log: [], fromReport: false, ...over,
});
const seed = getSeedRoster('riverside');
const member = resolveMember(seed.volunteers, seed.teams, 'riverside', 'rv-06')!;

describe('roles', () => {
  it('team members have none of the coordinator controls', () => {
    for (const p of ['incident.assign', 'incident.priority', 'incident.resolve', 'alert.create', 'request.assign', 'account.verify', 'broadcast.send', 'resources.allocate', 'roster.manage'] as const) {
      expect(can('team_member', p), p).toBe(false);
      expect(can('coordinator', p), p).toBe(true);
    }
    expect(ROLE_PERMISSIONS.team_member).toEqual(expect.arrayContaining(['incident.note', 'escalate', 'team.chat']));
  });
  it('hides every coordinator-only page from the team member menu', () => {
    const paths = navItemsFor('team_member').map((n) => n.path);
    expect(paths).toContain('/');expect(paths).toContain('/alerts');expect(paths).toContain('/notifications');expect(paths).toContain('/messages');
    for (const p of ['/response-matrix', '/resources', '/volunteers', '/shelters', '/analytics']) expect(paths).not.toContain(p);
    expect(navItemsFor('coordinator').length).toBeGreaterThan(paths.length);
  });
});

describe('assignments', () => {
  it('shows only incidents assigned to the member’s team', () => {
    const mine = inc({ id: 'INC-1', team: 'Volunteer Team 6' });
    const other = inc({ id: 'INC-2', team: 'Rescue Team 2' });
    const none = inc({ id: 'INC-3' });
    const done = inc({ id: 'INC-4', team: 'Volunteer Team 6', status: 'resolved' });
    expect(assignedIncidents([mine, other, none, done], member).map((i) => i.id)).toEqual(['INC-1']);
  });
  it('lets the coordinator move the incident to another team and it disappears from the roster-based fallback', () => {
    const moved = inc({ id: 'INC-2418', team: 'Rescue Team 2' });
    expect(assignedIncidents([moved], member)).toEqual([]);
  });
  it('shows only open requests the coordinator gave to this team', () => {
    const queue = getSeedQueue().filter((r) => r.communityId === 'riverside');
    const list = assignedRequests([queue], member);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((r) => r.assignedTeam === 'Volunteer Team 6')).toBe(true);
    expect(list.find((r) => !r.assignedTeam)).toBeUndefined();
  });
  it('keeps unassigned requests away from team members', () => {
    const unassigned = getSeedQueue().filter((r) => !r.assignedTeam);
    expect(assignedRequests([unassigned], member)).toEqual([]);
  });
});

describe('allowed changes', () => {
  it('moves one field step at a time and never to resolved', () => {
    const steps: Array<[MatrixStatus, string | undefined]> = [['team_assigned', 'responding'], ['responding', 'on_site'], ['on_site', 'assistance_provided'], ['assistance_provided', undefined], ['resolved', undefined], ['reported', undefined], ['prioritized', undefined]];
    for (const [from, to] of steps) expect(nextFieldStage(from), from).toBe(to);
  });
  it('validates notes and escalations', () => {
    expect(validateNote('ok')).toMatch(/at least/);
    expect(validateNote('x'.repeat(501))).toMatch(/up to/);
    expect(validateNote('Door-to-door check done on floor 2')).toBeNull();
    expect(validateEscalation('', 'enough text here').reason).toBeTruthy();
    expect(validateEscalation('safety', 'short').details).toBeTruthy();
    expect(validateEscalation('safety', 'Water is rising at the stairwell')).toEqual({});
  });
});

describe('relevant alerts and tasks', () => {
  const dash = getDashboardData('riverside');
  it('shows alerts for the area, the incident hazard and critical ones, and says why', () => {
    const mine = [inc({ id: 'INC-2418', team: 'Volunteer Team 6' })];
    const area = areaTokens(member, mine);
    const list = relevantAlerts(dash.alerts, area, mine);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((r) => r.reasons.length > 0)).toBe(true);
    // the boil-water advisory is info level, in other zones and about another hazard: not for this person
    expect(list.find((r) => r.alert.id === 'ALR-109')?.reasons ?? []).not.toContain('Critical for the whole community');
    for (const r of list) if (r.alert.severity === 'critical') expect(r.reasons).toContain('Critical for the whole community');
  });
  it('builds tasks: new assignment, missing resources, overdue update, assigned request; most urgent first', () => {
    const i = inc({ id: 'INC-9', team: 'Volunteer Team 6', status: 'team_assigned', priority: 'critical', resources: [{ id: 'r', name: 'Boat', quantity: 1, state: 'needed' }] });
    const late = inc({ id: 'INC-8', team: 'Volunteer Team 6', status: 'responding', reportedAt: new Date(NOW - 120 * 60_000) });
    const requests = assignedRequests([getSeedQueue().filter((r) => r.communityId === 'riverside')], member);
    const tasks = buildTasks({ incidents: [i, late], requests, alerts: [], urgentMessages: [], volunteer: member.volunteer, now: NOW });
    const ids = tasks.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['start-INC-9', 'res-INC-9', 'due-INC-8']));
    expect(ids.some((x) => x.startsWith('req-'))).toBe(true);
    const rank = { critical: 0, high: 1, warning: 2, info: 3, safe: 4, inactive: 5 } as const;
    const ranks = tasks.map((t) => rank[t.tone]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
  it('has no tasks for an idle member', () => {
    const idle = resolveMember(getSeedRoster('harbor').volunteers, getSeedRoster('harbor').teams, 'harbor', 'hb-02')!;
    expect(buildTasks({ incidents: [], requests: [], alerts: [], urgentMessages: [], volunteer: idle.volunteer, now: NOW })).toEqual([]);
  });
});
