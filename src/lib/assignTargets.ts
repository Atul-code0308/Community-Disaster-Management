import type { DashboardShelter } from '@/data/dashboardTypes';
import type { MatrixIncident } from '@/data/matrixTypes';
import type { Assignment, AssignmentKind } from '@/data/volunteerTypes';

/** Something a volunteer or team can be sent to: an open incident or an open shelter of the selected community. */
export interface AssignTarget { key: string; kind: AssignmentKind; refId: string; label: string; location: string; /** Option text in the picker. */ option: string }

const PRIORITY_WORD: Record<MatrixIncident['priority'], string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

/** Open incidents first (as ordered by the caller), then open shelters. Resolved incidents and closed shelters cannot receive volunteers. */
export function buildTargets(incidents: MatrixIncident[], shelters: DashboardShelter[]): AssignTarget[] {
  const inc = incidents.filter((i) => i.status !== 'resolved').map((i): AssignTarget => ({
    key: `incident:${i.id}`, kind: 'incident', refId: i.id, label: `${i.id} · ${i.type}`, location: i.location,
    option: `Incident ${i.id} · ${i.type}, ${i.location} (${PRIORITY_WORD[i.priority]})`,
  }));
  const sh = shelters.filter((s) => s.open).map((s): AssignTarget => ({
    key: `shelter:${s.id}`, kind: 'shelter', refId: s.id, label: s.name, location: s.address,
    option: `Shelter · ${s.name} (${Math.max(0, s.capacity - s.occupancy)} spaces)`,
  }));
  return [...inc, ...sh];
}

export const toAssignment = (t: AssignTarget, note: string, at: Date): Assignment => ({ kind: t.kind, refId: t.refId, label: t.label, location: t.location, at, note: note.trim() || undefined });
