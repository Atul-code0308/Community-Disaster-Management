import { useCallback, useMemo } from 'react';
import { getMapData } from '@/data/mapData';
import type { EscalationReason } from '@/data/coordinatorTypes';
import type { HelpRequest } from '@/data/helpTypes';
import type { MessagePriority } from '@/data/commsTypes';
import type { MatrixIncident } from '@/data/matrixTypes';
import type { Volunteer } from '@/data/volunteerTypes';
import { useCommunity } from '@/layout/CommunityContext';
import { useRole } from '@/layout/RoleContext';
import { convId, senderFromVolunteer, unreadMessages, validateDraft } from '@/lib/commsCore';
import { helpTypeMeta, requestLabel } from '@/lib/help';
import { statusActions, type StatusAction } from '@/lib/volunteerCore';
import type { FieldStage, Permission } from '@/lib/roles';
import {
  assignedIncidents, assignedRequests, assignedShelter, areaTokens, buildTasks, ESCALATION_LABEL, incidentResources, memberActivity,
  nextFieldStage, partnerTeams, relevantAlerts, resolveMember, validateEscalation, validateNote,
} from '@/lib/teamMember';
import { useComms } from '@/store/CommsStore';
import { useCoordinatorStore } from '@/store/CoordinatorStore';
import { useResponseStore } from '@/store/ResponseStore';
import { useVolunteers } from '@/store/VolunteerStore';
import { useDashboard } from './useDashboard';
import { useFirstLoad } from './useCoordinator';
import { useMatrix } from './useMatrix';

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });
const done = (message: string): ActionResult => ({ ok: true, message });
/** Priorities a team member may use in chat. EMERGENCY broadcasts stay with the coordinator. */
export const MEMBER_PRIORITIES: MessagePriority[] = ['normal', 'important', 'urgent'];

/**
 * Everything the Team Member Dashboard shows and every action it allows, from the same stores as the coordinator pages.
 * It only ever exposes what is assigned to this person's team, and each action re-checks the role and the assignment, so a
 * team member cannot change something that is not theirs even if a button were rendered by mistake.
 */
export function useTeamMember() {
  const { community } = useCommunity();
  const role = useRole();
  const dash = useDashboard(community.id);
  const { incidents } = useMatrix(community.id);
  const { volunteers, teams, statusAction } = useVolunteers();
  const response = useResponseStore();
  const coord = useCoordinatorStore();
  const comms = useComms();
  const loading = useFirstLoad(`team-member:${community.id}`);

  const ctx = useMemo(() => resolveMember(volunteers, teams, community.id, role.memberId(community.id)), [volunteers, teams, community.id, role]);

  const mine = useMemo(() => (ctx ? assignedIncidents(incidents, ctx) : []), [incidents, ctx]);
  const shelter = useMemo(() => (ctx ? assignedShelter(dash.data.shelters, ctx) : undefined), [dash.data.shelters, ctx]);
  const requests = useMemo(() => (ctx ? assignedRequests([response.helpRequests, coord.queue], ctx) : []), [response.helpRequests, coord.queue, ctx]);
  const area = useMemo(() => (ctx ? areaTokens(ctx, mine, shelter) : new Set<string>()), [ctx, mine, shelter]);
  const alerts = useMemo(() => relevantAlerts(dash.data.alerts, area, mine), [dash.data.alerts, area, mine]);

  const mapTeams = useMemo(() => getMapData(community.id).teams, [community.id]);
  const partners = useMemo(() => partnerTeams(mapTeams, mine, ctx?.team?.name), [mapTeams, mine, ctx]);
  const ownMapTeam = useMemo(() => mapTeams.find((t) => t.name === ctx?.team?.name), [mapTeams, ctx]);
  const resources = useMemo(() => incidentResources(mine), [mine]);
  const teamMates = useMemo(() => (ctx?.team ? ctx.team.memberIds.map((id) => volunteers.find((v) => v.id === id)).filter((v): v is Volunteer => !!v) : []), [ctx, volunteers]);

  // Team chat: the conversation of the member's own team only.
  const teamChatId = ctx?.team ? convId.team(ctx.team.id) : undefined;
  const chat = useMemo(() => (teamChatId ? comms.state.messages[teamChatId] ?? [] : []), [comms.state.messages, teamChatId]);
  const broadcast = useMemo(() => comms.state.messages[convId.broadcast(community.id)] ?? [], [comms.state.messages, community.id]);
  const unreadChat = useMemo(() => (teamChatId && ctx ? unreadMessages(comms.state, teamChatId).filter((m) => m.sender.id !== ctx.volunteer.id) : []), [comms.state, teamChatId, ctx]);
  const urgentUnread = useMemo(() => unreadChat.filter((m) => m.priority === 'urgent' || m.priority === 'emergency'), [unreadChat]);

  const myEscalations = useMemo(() => coord.escalations.filter((e) => e.fromId === ctx?.volunteer.id), [coord.escalations, ctx]);
  const activity = useMemo(
    () => (ctx ? memberActivity({ incidents: mine, community: [...coord.activity, ...dash.data.activity], ctx }) : []),
    [ctx, mine, coord.activity, dash.data.activity],
  );

  const tasksFor = useCallback((now: number) => (ctx ? buildTasks({ incidents: mine, requests, alerts, urgentMessages: urgentUnread, volunteer: ctx.volunteer, teamChatId, now }) : []), [ctx, mine, requests, alerts, urgentUnread, teamChatId]);

  /* ---------------- actions: each one re-checks the role and the assignment ---------------- */
  const allowed = (p: Permission) => role.can(p);
  const ownsIncident = (id: string) => mine.some((i) => i.id === id);

  const postProgress = useCallback((incident: MatrixIncident, text: string, advanceTo?: FieldStage): ActionResult => {
    if (!ctx || !allowed('incident.note')) return fail('Your role cannot post updates.');
    if (!ownsIncident(incident.id)) return fail(`${incident.id} is not assigned to your team.`);
    const live = mine.find((i) => i.id === incident.id)!;
    const bad = validateNote(text);
    if (bad) return fail(bad);
    if (advanceTo) {
      if (!allowed('incident.progress')) return fail('Your role cannot change incident status.');
      if (nextFieldStage(live.status) !== advanceTo) return fail('That status is not the next step. Refresh and try again.');
      response.moveIncident(live.id, live.status, advanceTo, ctx.volunteer.name);
    }
    response.addIncidentNote(live.id, text.trim(), ctx.volunteer.name);
    coord.log('progress_update', `${live.id} update from ${ctx.team?.name ?? ctx.volunteer.name}`, `${ctx.volunteer.name}: ${text.trim().slice(0, 120)}${advanceTo ? ` (status → ${advanceTo.replace('_', ' ')})` : ''}`);
    return done(advanceTo ? `Update posted and ${live.id} moved forward.` : `Update posted on ${live.id}. The coordinator can see it.`);
  }, [ctx, mine, response, coord, role]);

  const advanceRequest = useCallback((r: HelpRequest): ActionResult => {
    if (!ctx || !allowed('request.progress')) return fail('Your role cannot update requests.');
    const live = requests.find((x) => x.id === r.id);
    if (!live) return fail(`${requestLabel(r)} is not assigned to your team.`);
    if (live.stage !== 'team_assigned' && live.stage !== 'on_the_way') return fail('This request cannot move forward from here.');
    if (response.helpRequests.some((x) => x.id === live.id)) response.advanceHelpRequest(live.id); else coord.advanceQueued(live.id);
    const label = live.stage === 'team_assigned' ? 'on the way' : 'assistance provided';
    coord.log('progress_update', `${requestLabel(live)} ${label}`, `${helpTypeMeta(live.type).label} at ${live.location} · ${ctx.team?.name ?? ctx.volunteer.name}`);
    return done(`${requestLabel(live)} marked ${label}.`);
  }, [ctx, requests, response, coord, role]);

  const escalate = useCallback((reason: EscalationReason, details: string, incidentId?: string): ActionResult & { errors?: { reason?: string; details?: string } } => {
    if (!ctx || !allowed('escalate')) return fail('Your role cannot escalate.');
    const errors = validateEscalation(reason, details);
    if (errors.reason || errors.details) return { ok: false, error: errors.reason ?? errors.details ?? '', errors };
    if (incidentId && !ownsIncident(incidentId)) return fail(`${incidentId} is not assigned to your team.`);
    const team = ctx.team?.name ?? 'No team';
    coord.escalate({ fromId: ctx.volunteer.id, fromName: ctx.volunteer.name, team, reason, incidentId, details: details.trim() });
    coord.log('escalation', `Escalation from ${team}`, `${ctx.volunteer.name}: ${ESCALATION_LABEL[reason].label}${incidentId ? ` (${incidentId})` : ''}. ${details.trim().slice(0, 100)}`);
    if (teamChatId) comms.sendAs(teamChatId, { body: `ESCALATION to coordinator · ${ESCALATION_LABEL[reason].label}${incidentId ? ` · ${incidentId}` : ''}. ${details.trim()}`, priority: 'urgent', attachments: [] }, senderFromVolunteer(ctx.volunteer));
    return done('Sent to the coordinator. They will see it in their activity feed and in your team chat.');
  }, [ctx, coord, comms, teamChatId, mine, role]);

  const sendChat = useCallback((body: string, priority: MessagePriority): ActionResult => {
    if (!ctx || !teamChatId || !allowed('team.chat')) return fail('Your role cannot post in the team chat.');
    if (!MEMBER_PRIORITIES.includes(priority)) return fail('Emergency broadcasts are sent by the coordinator. Use “Escalate to coordinator”.');
    const draft = { body, priority, attachments: [] };
    const bad = validateDraft(draft);
    if (bad) return fail(bad);
    const res = comms.sendAs(teamChatId, draft, senderFromVolunteer(ctx.volunteer));
    return res.ok ? done('Message sent to your team.') : fail(res.error);
  }, [ctx, teamChatId, comms, role]);

  const markChatRead = useCallback(() => { if (teamChatId) comms.markRead(teamChatId); }, [teamChatId, comms]);

  /** A member may start duty and go offline / online themselves. Being released from an assignment stays with the coordinator. */
  const changeStatus = useCallback((action: Exclude<StatusAction, 'release'>): ActionResult => {
    if (!ctx || !allowed('self.status')) return fail('Your role cannot change your status.');
    if (!statusActions(ctx.volunteer).includes(action)) return fail('That is not available in your current status.');
    const res = statusAction(ctx.volunteer.id, action);
    return res.ok ? done(res.message) : fail(res.error);
  }, [ctx, statusAction, role]);

  return {
    community, loading, data: dash.data, lastUpdated: dash.lastUpdated, refreshing: dash.refreshing, refresh: dash.refresh,
    ctx, hasTeams: teams.some((team) => team.communityId === community.id),
    incidents: mine, shelter, requests, alerts, partners, ownMapTeam, resources, teamMates,
    teamChatId, chat, broadcast, unreadChat, myEscalations, activity, tasksFor,
    postProgress, advanceRequest, escalate, sendChat, markChatRead, changeStatus,
  };
}
export type TeamMemberView = ReturnType<typeof useTeamMember>;
