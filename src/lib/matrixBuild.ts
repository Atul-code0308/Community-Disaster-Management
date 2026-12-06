/**
 * Builds the Response Matrix's base incidents from the SAME sources the Dashboard and Live Map use:
 *  - `getDashboardData()` incidents (ids, type, severity, stage, people affected) — the source of truth,
 *  - `getMapData()` incident details (description, team, resources, reporter, stage history) when available,
 *  - incident reports filed this session (Report Incident page).
 * Nothing is stored here; coordinator changes live in the store as `IncidentOps` and are layered on by `resolveIncident`.
 */
import { getDashboardData } from '@/data/dashboardData';
import type { IncidentReport } from '@/data/alertTypes';
import { getMapData } from '@/data/mapData';
import type { MapIncident } from '@/data/mapTypes';
import type { MatrixBase, MatrixResource, MatrixStatus } from '@/data/matrixTypes';
import { fromDashboardStage, fromReportStage } from '@/lib/matrixCore';
import { INCIDENT_TYPES, typeLabel } from '@/lib/incidents';

const mapCache = new Map<string, Map<string, MapIncident>>();
function mapDetails(communityId: string): Map<string, MapIncident> {
  let m = mapCache.get(communityId);
  if (!m) { m = new Map(getMapData(communityId).incidents.map((i) => [i.id, i])); mapCache.set(communityId, m); }
  return m;
}

/** The map's stage history lists stages in this fixed order, up to the incident's current stage. */
const MAP_TIMELINE_ORDER: MatrixStatus[] = ['reported', 'verified', 'team_assigned', 'responding', 'on_site', 'resolved'];

function fromDashboard(communityId: string): MatrixBase[] {
  const details = mapDetails(communityId);
  return getDashboardData(communityId).incidents.map((i): MatrixBase => {
    const m = details.get(i.id);
    const stageTimes: MatrixBase['stageTimes'] = { reported: i.reportedAt };
    m?.timeline.forEach((e, n) => { const s = MAP_TIMELINE_ORDER[n]; if (s) stageTimes[s] = e.at; });
    const resources: MatrixResource[] = (m?.requiredResources ?? []).map((r, n) => ({ id: `${i.id}:r${n}`, name: r.name, quantity: r.quantity, state: r.state }));
    return {
      id: i.id, type: i.type, category: i.category, location: i.location, severity: i.severity,
      description: m?.description ?? `${i.type} at ${i.location}.`, peopleAffected: i.peopleAffected, reportedAt: i.reportedAt,
      reporter: m ? `${m.reporter.name} · ${m.reporter.channel}` : 'Reporter not recorded',
      status: fromDashboardStage(i.stage), team: m?.assignedTeam, resources, stageTimes, fromReport: false,
    };
  });
}

function fromReports(reports: IncidentReport[]): MatrixBase[] {
  return reports.map((r): MatrixBase => {
    const stageTimes: MatrixBase['stageTimes'] = {};
    for (const h of r.history) {
      const s = fromReportStage(h.stage);
      // "Under verification" is still REPORTED here; keep the earliest time for each column.
      if (!stageTimes[s]) stageTimes[s] = h.at;
    }
    const assigned = r.stage === 'response_assigned' || r.stage === 'resolved';
    return {
      id: r.id, type: typeLabel(r.incidentType), category: r.category, location: r.location,
      severity: r.severity === 'medium' ? 'warning' : r.severity === 'low' ? 'info' : r.severity,
      description: r.description || `${typeLabel(r.incidentType)} at ${r.location}.`, peopleAffected: r.peopleAffected, reportedAt: r.reportedAt,
      reporter: `${r.anonymous ? 'Anonymous resident' : (r.contact?.name || 'Resident')} · Report Incident form`,
      status: fromReportStage(r.stage), team: assigned ? r.assignedTeam : undefined,
      resources: r.medicalNeeded ? [{ id: `${r.id}:r0`, name: 'Medical team', quantity: 1, state: 'needed' }] : [],
      stageTimes, fromReport: true,
    };
  });
}

/** Session reports first (newest), then the community's seeded incidents. */
export function buildBaseIncidents(communityId: string, reports: IncidentReport[]): MatrixBase[] {
  return [...fromReports(reports), ...fromDashboard(communityId)];
}

/** Teams that can be assigned: map teams for the community + the specialist teams used by the reporting form. */
export function teamCatalog(communityId: string): string[] {
  const names = new Set<string>(getMapData(communityId).teams.map((t) => t.name));
  INCIDENT_TYPES.forEach((t) => names.add(t.team));
  getDashboardData(communityId).incidents.forEach((i) => { const m = mapDetails(communityId).get(i.id); if (m?.assignedTeam) names.add(m.assignedTeam); });
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
