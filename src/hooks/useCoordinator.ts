import { useCallback, useEffect, useMemo, useState } from 'react';
import { getMapData } from '@/data/mapData';
import type { HelpRequest } from '@/data/helpTypes';
import type { MatrixIncident } from '@/data/matrixTypes';
import { useCommunity } from '@/layout/CommunityContext';
import { helpTypeMeta, requestLabel } from '@/lib/help';
import { buildTeamBoard, openApplications, responseStats, teamBoardCounts, unassignedRequests } from '@/lib/coordinator';
import { statusRank } from '@/lib/matrixCore';
import { useCoordinatorStore } from '@/store/CoordinatorStore';
import { useResponseStore } from '@/store/ResponseStore';
import { useVolunteers } from '@/store/VolunteerStore';
import { useDashboard } from './useDashboard';
import { useMatrix } from './useMatrix';

/** Communities whose first load has already been shown. Going back to the Dashboard later does not replay the loading state. */
const LOADED = new Set<string>();

/** Simulated first load (the demo data is instant, a real API would not be). `true` only the first time a community is opened. */
export function useFirstLoad(key: string, ms = 600): boolean {
  const [loading, setLoading] = useState(() => !LOADED.has(key));
  useEffect(() => {
    if (LOADED.has(key)) { setLoading(false); return; }
    setLoading(true);
    const t = window.setTimeout(() => { LOADED.add(key); setLoading(false); }, ms);
    return () => window.clearTimeout(t);
  }, [key, ms]);
  return loading;
}

/**
 * Everything the Coordinator Dashboard shows, from the stores the other pages use:
 *  Dashboard data (alerts, shelters, resources, activity) · Response Matrix (incidents, teams) · Volunteers · help requests · verifications.
 * The actions change those same stores, so a decision made here shows up on the other pages and the other way round.
 */
export function useCoordinator() {
  const { community } = useCommunity();
  const dash = useDashboard(community.id);
  const { incidents, teams: teamNames } = useMatrix(community.id);
  const { volunteers } = useVolunteers();
  const response = useResponseStore();
  const coord = useCoordinatorStore();
  const loading = useFirstLoad(community.id);

  const mapTeams = useMemo(() => getMapData(community.id).teams, [community.id]);
  const teamBoard = useMemo(() => buildTeamBoard(mapTeams, incidents), [mapTeams, incidents]);
  const teamCounts = useMemo(() => teamBoardCounts(teamBoard), [teamBoard]);

  // Requests residents filed this session (and any other early-stage ones) plus the coordinator's queue.
  const sessionIds = useMemo(() => new Set(response.helpRequests.map((r) => r.id)), [response.helpRequests]);
  const unassigned = useMemo(() => unassignedRequests(response.helpRequests, coord.queue), [response.helpRequests, coord.queue]);
  const applications = useMemo(() => openApplications(coord.applications), [coord.applications]);
  const stats = useMemo(() => responseStats(community.id), [community.id]);

  const activity = useMemo(() => [...coord.activity, ...dash.data.activity], [coord.activity, dash.data.activity]);

  /* ---- actions ---- */
  const { assignTeam, moveIncident } = response;
  const { log } = coord;

  /** Assigns a team to an incident. An incident that was not yet at "Team assigned" moves there, like it would on the Response Matrix. */
  const assignIncidentTeam = useCallback((incident: MatrixIncident, team: string) => {
    assignTeam(incident.id, team, incident.team);
    if (statusRank(incident.status) < statusRank('team_assigned')) moveIncident(incident.id, incident.status, 'team_assigned');
  }, [assignTeam, moveIncident]);

  const verifyIncident = useCallback((incident: MatrixIncident) => {
    if (incident.status === 'reported') moveIncident(incident.id, 'reported', 'verified');
  }, [moveIncident]);

  const { verifyHelpRequest, assignHelpTeam } = response;
  const { verifyQueued, assignQueued } = coord;
  const verifyRequest = useCallback((r: HelpRequest) => {
    if (sessionIds.has(r.id)) verifyHelpRequest(r.id); else verifyQueued(r.id);
  }, [sessionIds, verifyHelpRequest, verifyQueued]);

  const assignRequest = useCallback((r: HelpRequest, team: string) => {
    if (sessionIds.has(r.id)) assignHelpTeam(r.id, team); else assignQueued(r.id, team);
    log('request_assigned', 'Help request assigned', `${requestLabel(r)} (${helpTypeMeta(r.type).label}) assigned to ${team}`);
  }, [sessionIds, assignHelpTeam, assignQueued, log]);

  return {
    community, ...dash, loading, incidents, teamNames, volunteers,
    teamBoard, teamCounts, unassigned, applications, responseStats: stats, activity,
    assignIncidentTeam, verifyIncident, verifyRequest, assignRequest, decideApplication: coord.decideApplication,
    publishAlert: response.publishAlert,
  };
}
export type Coordinator = ReturnType<typeof useCoordinator>;
