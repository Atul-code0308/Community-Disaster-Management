/**
 * Volunteer Management rules — pure functions (no React, no icons) so they can be tested on their own.
 * Every mutation returns a new state or an error message; nothing here touches the network.
 */
import type {
  Assignment, Availability, TeamDraft, Volunteer, VolunteerSkill, VolunteerStatus, VolunteerTeam,
} from '@/data/volunteerTypes';
import { AVAILABILITIES, VOLUNTEER_SKILLS, VOLUNTEER_STATUSES } from '@/data/volunteerTypes';

/* ---------- vocabulary ---------- */
export const SKILL_LABEL: Record<VolunteerSkill, string> = {
  medical: 'Medical', search_rescue: 'Search & Rescue', first_aid: 'First Aid', logistics: 'Logistics',
  transportation: 'Transportation', communications: 'Communications', food_distribution: 'Food Distribution', technical_support: 'Technical Support',
};
export const STATUS_LABEL: Record<VolunteerStatus, string> = { available: 'AVAILABLE', assigned: 'ASSIGNED', on_duty: 'ON DUTY', offline: 'OFFLINE' };
export const AVAILABILITY_LABEL: Record<Availability, string> = {
  all_day: 'All day', daytime: 'Daytime shift', evening: 'Evening & overnight', on_call: 'On call', unavailable: 'Unavailable',
};
export const AVAILABILITY_HINT: Record<Availability, string> = {
  all_day: 'Ready until stood down', daytime: '08:00–18:00', evening: '18:00–06:00', on_call: '30 minutes’ notice', unavailable: 'Marks the volunteer offline',
};

export const STATUS_RANK: Record<VolunteerStatus, number> = { available: 0, assigned: 1, on_duty: 2, offline: 3 };
const AVAIL_RANK: Record<Availability, number> = { all_day: 0, on_call: 1, daytime: 2, evening: 3, unavailable: 4 };
export const byReadiness = (a: Volunteer, b: Volunteer) =>
  STATUS_RANK[a.status] - STATUS_RANK[b.status] || AVAIL_RANK[a.availability] - AVAIL_RANK[b.availability] || a.name.localeCompare(b.name);

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

/* ---------- results ---------- */
export type Result = { ok: true; message: string } | { ok: false; error: string };
export const ok = (message: string): Result => ({ ok: true, message });
export const fail = (error: string): Result => ({ ok: false, error });

export interface RosterState { volunteers: Volunteer[]; teams: VolunteerTeam[] }
type Outcome = { state: RosterState; result: Result };
const unchanged = (state: RosterState, error: string): Outcome => ({ state, result: fail(error) });
const patchVolunteer = (s: RosterState, id: string, fn: (v: Volunteer) => Volunteer): RosterState => ({ ...s, volunteers: s.volunteers.map((v) => (v.id === id ? fn(v) : v)) });

/* ---------- individual volunteer actions ---------- */
/** Why this volunteer cannot be assigned right now (null = can). */
export function assignBlocker(v: Volunteer): string | null {
  if (v.status === 'offline') return `${v.name} is offline. Change their availability first.`;
  if (v.status === 'on_duty') return `${v.name} is on duty. Release them from their current assignment first.`;
  return null;
}

export function assignVolunteer(s: RosterState, id: string, target: Assignment): Outcome {
  const v = s.volunteers.find((x) => x.id === id);
  if (!v) return unchanged(s, 'Volunteer not found.');
  const blocked = assignBlocker(v);
  if (blocked) return unchanged(s, blocked);
  if (v.status === 'assigned' && v.assignment?.refId === target.refId) return unchanged(s, `${v.name} is already assigned to ${target.label}.`);
  const verb = v.status === 'assigned' ? 'reassigned to' : 'assigned to';
  return { state: patchVolunteer(s, id, (x) => ({ ...x, status: 'assigned', assignment: target })), result: ok(`${v.name} ${verb} ${target.label}.`) };
}

export function setAvailability(s: RosterState, id: string, availability: Availability): Outcome {
  const v = s.volunteers.find((x) => x.id === id);
  if (!v) return unchanged(s, 'Volunteer not found.');
  if (v.availability === availability) return unchanged(s, `${v.name} is already set to “${AVAILABILITY_LABEL[availability]}”.`);
  if (availability === 'unavailable' && (v.status === 'assigned' || v.status === 'on_duty')) {
    return unchanged(s, `${v.name} is ${STATUS_LABEL[v.status]} at ${v.assignment?.label ?? 'an assignment'}. Release them before marking them unavailable.`);
  }
  const status: VolunteerStatus = availability === 'unavailable' ? 'offline' : v.status === 'offline' ? 'available' : v.status;
  const extra = availability === 'unavailable' ? ' They are now OFFLINE.' : v.status === 'offline' ? ' They are now AVAILABLE.' : '';
  return { state: patchVolunteer(s, id, (x) => ({ ...x, availability, status })), result: ok(`${v.name}: availability set to “${AVAILABILITY_LABEL[availability]}”.${extra}`) };
}

export type StatusAction = 'start_duty' | 'release' | 'go_offline' | 'go_online';
export const STATUS_ACTION_LABEL: Record<StatusAction, string> = { start_duty: 'Start duty', release: 'Release from assignment', go_offline: 'Mark offline', go_online: 'Bring online' };

/** Which status actions make sense for this volunteer right now. */
export function statusActions(v: Volunteer): StatusAction[] {
  switch (v.status) {
    case 'available': return ['go_offline'];
    case 'assigned': return ['start_duty', 'release'];
    case 'on_duty': return ['release'];
    case 'offline': return ['go_online'];
  }
}

export function applyStatusAction(s: RosterState, id: string, action: StatusAction): Outcome {
  const v = s.volunteers.find((x) => x.id === id);
  if (!v) return unchanged(s, 'Volunteer not found.');
  if (!statusActions(v).includes(action)) return unchanged(s, `“${STATUS_ACTION_LABEL[action]}” is not available while ${v.name} is ${STATUS_LABEL[v.status]}.`);
  switch (action) {
    case 'start_duty': return { state: patchVolunteer(s, id, (x) => ({ ...x, status: 'on_duty' })), result: ok(`${v.name} is now ON DUTY at ${v.assignment?.label ?? 'their assignment'}.`) };
    case 'release': return { state: patchVolunteer(s, id, (x) => ({ ...x, status: 'available', assignment: undefined })), result: ok(`${v.name} released and AVAILABLE again.`) };
    case 'go_offline': return { state: patchVolunteer(s, id, (x) => ({ ...x, status: 'offline', availability: 'unavailable' })), result: ok(`${v.name} marked OFFLINE.`) };
    case 'go_online': return { state: patchVolunteer(s, id, (x) => ({ ...x, status: 'available', availability: x.availability === 'unavailable' ? 'on_call' : x.availability })), result: ok(`${v.name} is back online and AVAILABLE.`) };
  }
}

/* ---------- teams ---------- */
export const teamOf = (teams: VolunteerTeam[], volunteerId: string) => teams.find((t) => t.memberIds.includes(volunteerId));

export interface TeamErrors { name?: string; members?: string; leader?: string }
export const MIN_TEAM_SIZE = 2;
export const MAX_TEAM_SIZE = 12;

export function validateTeamDraft(s: RosterState, communityId: string, draft: TeamDraft, editingId?: string): TeamErrors {
  const errors: TeamErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = 'Give the team a name.';
  else if (name.length > 40) errors.name = 'Use 40 characters or fewer.';
  else if (s.teams.some((t) => t.communityId === communityId && t.id !== editingId && t.name.toLowerCase() === name.toLowerCase())) errors.name = 'Another team already uses this name.';
  if (draft.memberIds.length < MIN_TEAM_SIZE) errors.members = `Pick at least ${MIN_TEAM_SIZE} volunteers.`;
  else if (draft.memberIds.length > MAX_TEAM_SIZE) errors.members = `A team can have at most ${MAX_TEAM_SIZE} volunteers.`;
  else {
    const taken = draft.memberIds.map((id) => ({ id, team: teamOf(s.teams, id) })).find((x) => x.team && x.team.id !== editingId);
    if (taken?.team) errors.members = `${s.volunteers.find((v) => v.id === taken.id)?.name ?? 'A volunteer'} is already in ${taken.team.name}.`;
  }
  if (!errors.members && !draft.memberIds.includes(draft.leaderId)) errors.leader = 'Choose a team leader from the selected members.';
  return errors;
}
export const hasErrors = (e: TeamErrors) => Object.keys(e).length > 0;

export function createTeam(s: RosterState, communityId: string, draft: TeamDraft, id: string, now: Date): Outcome & { teamId?: string } {
  const errors = validateTeamDraft(s, communityId, draft);
  if (hasErrors(errors)) return { ...unchanged(s, Object.values(errors)[0]!) };
  const t: VolunteerTeam = { id, communityId, name: draft.name.trim(), focus: draft.focus.trim() || undefined, leaderId: draft.leaderId, memberIds: [...draft.memberIds], createdAt: now };
  return { state: { ...s, teams: [...s.teams, t] }, result: ok(`Team “${t.name}” created with ${t.memberIds.length} volunteers.`), teamId: id };
}

/** Members removed from a team that is currently deployed are released from that deployment. */
export function updateTeam(s: RosterState, teamId: string, draft: TeamDraft): Outcome {
  const t = s.teams.find((x) => x.id === teamId);
  if (!t) return unchanged(s, 'Team not found.');
  const errors = validateTeamDraft(s, t.communityId, draft, teamId);
  if (hasErrors(errors)) return unchanged(s, Object.values(errors)[0]!);
  const removed = t.memberIds.filter((m) => !draft.memberIds.includes(m));
  let next: RosterState = { ...s, teams: s.teams.map((x) => (x.id === teamId ? { ...x, name: draft.name.trim(), focus: draft.focus.trim() || undefined, leaderId: draft.leaderId, memberIds: [...draft.memberIds] } : x)) };
  if (t.assignment) for (const id of removed) next = releaseFromDeployment(next, id, t.assignment.refId);
  return { state: next, result: ok(`Team “${draft.name.trim()}” updated.`) };
}

function releaseFromDeployment(s: RosterState, volunteerId: string, refId: string): RosterState {
  return patchVolunteer(s, volunteerId, (v) => (v.assignment?.refId === refId && (v.status === 'assigned' || v.status === 'on_duty') ? { ...v, status: 'available', assignment: undefined } : v));
}

export function disbandTeam(s: RosterState, teamId: string): Outcome {
  const t = s.teams.find((x) => x.id === teamId);
  if (!t) return unchanged(s, 'Team not found.');
  let next: RosterState = { ...s, teams: s.teams.filter((x) => x.id !== teamId) };
  if (t.assignment) for (const id of t.memberIds) next = releaseFromDeployment(next, id, t.assignment.refId);
  const released = t.assignment ? ` Members were released from ${t.assignment.label}.` : '';
  return { state: next, result: ok(`Team “${t.name}” disbanded.${released}`) };
}

export interface TeamAssignOutcome extends Outcome { assigned: Volunteer[]; skipped: { volunteer: Volunteer; reason: string }[] }

/** Sends every ready member (AVAILABLE or ASSIGNED) of a team to the target. ON DUTY and OFFLINE members are skipped and reported. */
export function assignTeam(s: RosterState, teamId: string, target: Assignment): TeamAssignOutcome {
  const t = s.teams.find((x) => x.id === teamId);
  const empty = { assigned: [], skipped: [] };
  if (!t) return { ...unchanged(s, 'Team not found.'), ...empty };
  if (t.assignment?.refId === target.refId) return { ...unchanged(s, `${t.name} is already assigned to ${target.label}.`), ...empty };
  const members = t.memberIds.map((id) => s.volunteers.find((v) => v.id === id)).filter((v): v is Volunteer => !!v);
  const assigned: Volunteer[] = []; const skipped: TeamAssignOutcome['skipped'] = [];
  for (const v of members) {
    if (v.status === 'offline') skipped.push({ volunteer: v, reason: 'offline' });
    else if (v.status === 'on_duty') skipped.push({ volunteer: v, reason: 'on duty elsewhere' });
    else assigned.push(v);
  }
  if (assigned.length === 0) return { ...unchanged(s, `No one in ${t.name} can be assigned right now (${skipped.map((x) => `${x.volunteer.name}: ${x.reason}`).join('; ')}).`), ...empty };
  const ids = new Set(assigned.map((v) => v.id));
  const next: RosterState = {
    volunteers: s.volunteers.map((v) => (ids.has(v.id) ? { ...v, status: 'assigned', assignment: target } : v)),
    teams: s.teams.map((x) => (x.id === teamId ? { ...x, assignment: target } : x)),
  };
  const skip = skipped.length ? ` ${skipped.length} skipped (${skipped.map((x) => `${x.volunteer.name} ${x.reason}`).join(', ')}).` : '';
  return { state: next, result: ok(`${t.name} assigned to ${target.label} (${assigned.length} of ${members.length} volunteers).${skip}`), assigned, skipped };
}

export function releaseTeam(s: RosterState, teamId: string): Outcome {
  const t = s.teams.find((x) => x.id === teamId);
  if (!t) return unchanged(s, 'Team not found.');
  if (!t.assignment) return unchanged(s, `${t.name} has no assignment to release.`);
  let next: RosterState = { ...s, teams: s.teams.map((x) => (x.id === teamId ? { ...x, assignment: undefined } : x)) };
  for (const id of t.memberIds) next = releaseFromDeployment(next, id, t.assignment.refId);
  return { state: next, result: ok(`${t.name} released from ${t.assignment.label}. Members are available again.`) };
}

/** Team state shown on the card, derived from its members so it can never disagree with the roster. */
export type TeamState = 'on_duty' | 'assigned' | 'standby';
export function teamState(t: VolunteerTeam, members: Volunteer[]): TeamState {
  if (!t.assignment) return 'standby';
  return members.some((m) => m.status === 'on_duty') ? 'on_duty' : 'assigned';
}

/* ---------- filters ---------- */
export interface VolunteerFilters { query: string; status: VolunteerStatus | 'all'; skills: VolunteerSkill[]; availability: Availability | 'all' }
export const DEFAULT_VOLUNTEER_FILTERS: VolunteerFilters = { query: '', status: 'all', skills: [], availability: 'all' };
export const isFiltered = (f: VolunteerFilters) => f.query.trim() !== '' || f.status !== 'all' || f.skills.length > 0 || f.availability !== 'all';

export function filterVolunteers(list: Volunteer[], teams: VolunteerTeam[], f: VolunteerFilters): Volunteer[] {
  const q = f.query.trim().toLowerCase();
  return list.filter((v) => {
    if (f.status !== 'all' && v.status !== f.status) return false;
    if (f.availability !== 'all' && v.availability !== f.availability) return false;
    if (f.skills.length && !f.skills.some((s) => v.skills.includes(s))) return false;
    if (!q) return true;
    const hay = [v.name, v.location, ...v.skills.map((s) => SKILL_LABEL[s]), v.assignment?.label, v.assignment?.location, teamOf(teams, v.id)?.name].filter(Boolean).join(' ').toLowerCase();
    return q.split(/\s+/).every((word) => hay.includes(word));
  });
}

export function summarizeVolunteers(list: Volunteer[]) {
  const count = (s: VolunteerStatus) => list.filter((v) => v.status === s).length;
  const bySkill = Object.fromEntries(VOLUNTEER_SKILLS.map((k) => [k, {
    total: list.filter((v) => v.skills.includes(k)).length,
    available: list.filter((v) => v.skills.includes(k) && v.status === 'available').length,
  }])) as Record<VolunteerSkill, { total: number; available: number }>;
  return { total: list.length, available: count('available'), assigned: count('assigned'), onDuty: count('on_duty'), offline: count('offline'), bySkill };
}

/* ---------- Dashboard link ---------- */
/** Dashboard volunteer totals, counted from the roster (the same list the Volunteers page shows). Deployed = assigned + on duty. */
export function volunteerCounts(list: Volunteer[]) {
  return {
    available: list.filter((v) => v.status === 'available').length,
    deployed: list.filter((v) => v.status === 'assigned' || v.status === 'on_duty').length,
    registered: list.length,
  };
}

export { AVAILABILITIES, VOLUNTEER_SKILLS, VOLUNTEER_STATUSES };
