import { useMemo } from 'react';
import type { MatrixIncident } from '@/data/matrixTypes';
import { buildBaseIncidents, teamCatalog } from '@/lib/matrixBuild';
import { resolveIncident } from '@/lib/matrixCore';
import { useResponseStore } from '@/store/ResponseStore';

/**
 * Incidents for the Response Matrix: the Dashboard's incidents (+ map details, + reports filed this session)
 * with the coordinator changes held in the shared store applied on top. Nothing is duplicated here.
 */
export function useMatrix(communityId: string) {
  const { reports, incidentOps, allocations } = useResponseStore();
  const base = useMemo(() => buildBaseIncidents(communityId, reports), [communityId, reports]);
  const incidents = useMemo<MatrixIncident[]>(() => base.map((b) => resolveIncident(b, incidentOps[b.id], allocations)), [base, incidentOps, allocations]);
  const teams = useMemo(() => teamCatalog(communityId), [communityId]);
  /** team name -> ids of open incidents it is currently assigned to */
  const teamLoad = useMemo(() => {
    const load: Record<string, string[]> = {};
    for (const i of incidents) if (i.team && i.status !== 'resolved') (load[i.team] ??= []).push(i.id);
    return load;
  }, [incidents]);
  return { incidents, teams, teamLoad };
}
