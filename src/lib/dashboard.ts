import type { Status } from '@/lib/status';
import {
  RESPONSE_STAGES, type DashboardData, type DashboardIncident, type DashboardResource, type DashboardShelter,
  type EmergencyMode, type ResponseStage, type Severity,
} from '@/data/dashboardTypes';

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, warning: 2, info: 3 };
export const bySeverity = (a: { severity: Severity }, b: { severity: Severity }) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];

export const MODE_META: Record<EmergencyMode, { headline: string; status: Status; modeLabel: string; modeState: string }> = {
  emergency: { headline: 'ACTIVE EMERGENCY', status: 'critical', modeLabel: 'Emergency mode', modeState: 'ON' },
  elevated: { headline: 'ELEVATED ALERT', status: 'warning', modeLabel: 'Emergency mode', modeState: 'STANDBY' },
  normal: { headline: 'NORMAL – MONITORING', status: 'safe', modeLabel: 'Emergency mode', modeState: 'OFF' },
};

export function stageCounts(incidents: DashboardIncident[]): Record<ResponseStage, number> {
  const counts = Object.fromEntries(RESPONSE_STAGES.map((s) => [s, 0])) as Record<ResponseStage, number>;
  for (const i of incidents) counts[i.stage] += 1;
  return counts;
}

export const isOpenIncident = (i: DashboardIncident) => i.stage !== 'resolved';

/** Unresolved critical incidents, least-progressed first (those still waiting for a team), then by people affected. */
export function criticalIncidents(incidents: DashboardIncident[]): DashboardIncident[] {
  return incidents
    .filter((i) => i.severity === 'critical' && isOpenIncident(i))
    .sort((a, b) => RESPONSE_STAGES.indexOf(a.stage) - RESPONSE_STAGES.indexOf(b.stage) || b.peopleAffected - a.peopleAffected);
}

export type ShelterState = 'open' | 'near_capacity' | 'full' | 'standby';
export function shelterState(s: DashboardShelter): ShelterState {
  if (!s.open) return 'standby';
  if (s.occupancy >= s.capacity) return 'full';
  if (s.occupancy / s.capacity >= 0.85) return 'near_capacity';
  return 'open';
}
export const shelterAvailable = (s: DashboardShelter) => (s.open ? Math.max(0, s.capacity - s.occupancy) : 0);

export type StockLevel = 'ok' | 'low' | 'critical';
export function stockLevel(r: DashboardResource): StockLevel {
  const pct = r.total === 0 ? 0 : r.available / r.total;
  if (pct <= (r.critical ?? 0.15)) return 'critical';
  if (pct <= (r.low ?? 0.3)) return 'low';
  return 'ok';
}

/** Every figure on the stat cards is derived from the lists, so cards and panels can never disagree. */
export function computeStats(d: DashboardData) {
  const activeAlerts = d.alerts;
  const criticalAlerts = activeAlerts.filter((a) => a.severity === 'critical').length;
  const critical = criticalIncidents(d.incidents);
  const counts = stageCounts(d.incidents);
  const awaitingAssignment = counts.reported + counts.verified;
  const criticalAwaiting = critical.filter((i) => i.stage === 'reported' || i.stage === 'verified').length;
  const people = d.helpRequests.reduce((n, g) => n + g.people, 0);
  const urgentRequests = d.helpRequests.reduce((n, g) => n + g.urgentRequests, 0);
  const topNeed = [...d.helpRequests].sort((a, b) => b.people - a.people)[0]?.need;
  const openShelters = d.shelters.filter((s) => s.open);
  const spaces = openShelters.reduce((n, s) => n + shelterAvailable(s), 0);
  const fullShelters = openShelters.filter((s) => shelterState(s) === 'full').length;
  const lowResources = d.resources.filter((r) => stockLevel(r) !== 'ok');
  return {
    activeAlerts: activeAlerts.length, criticalAlerts, topAlert: [...activeAlerts].sort(bySeverity)[0],
    criticalIncidents: critical.length, criticalAwaiting,
    people, urgentRequests, topNeed,
    teamsActive: d.teams.active, teamsTotal: d.teams.total, teamsStandby: d.teams.total - d.teams.active,
    volunteers: d.volunteers,
    openShelters: openShelters.length, totalShelters: d.shelters.length, spaces, fullShelters,
    counts, awaitingAssignment, inField: counts.responding + counts.on_site, totalIncidents: d.incidents.length,
    lowResources,
  };
}
export type DashboardStats = ReturnType<typeof computeStats>;
