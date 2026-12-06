/** Pure rules for Shelter Management (no React, no icons). */
import type { DashboardShelter } from '@/data/dashboardTypes';
import type { MapShelter } from '@/data/mapTypes';
import type { Status } from '@/lib/status';
import { shelterAvailable, shelterState } from '@/lib/dashboard';

export type ShelterStatus = 'open' | 'near_capacity' | 'full' | 'closed';
export const SHELTER_STATUSES: ShelterStatus[] = ['open', 'near_capacity', 'full', 'closed'];
export const SHELTER_STATUS: Record<ShelterStatus, { label: string; tone: Status }> = {
  open: { label: 'OPEN', tone: 'safe' }, near_capacity: { label: 'NEAR CAPACITY', tone: 'warning' },
  full: { label: 'FULL', tone: 'critical' }, closed: { label: 'CLOSED', tone: 'inactive' },
};
/** Same thresholds as the Dashboard and Live Map (>= 85% = near capacity); the Dashboard calls a closed shelter "Standby". */
export const shelterStatus = (s: DashboardShelter): ShelterStatus => { const st = shelterState(s); return st === 'standby' ? 'closed' : st; };

/** Coordinator changes to one shelter this session. */
export interface ShelterOps { occupancy?: number; open?: boolean }
export interface ShelterEvent { id: string; shelterId: string; at: Date; kind: 'opened' | 'closed'; name: string }

export function applyShelterOps<T extends DashboardShelter>(s: T, ops?: ShelterOps): T {
  if (!ops) return s;
  const open = ops.open ?? s.open;
  // A closed shelter holds nobody; reopening starts from the stored (or base) occupancy.
  const occupancy = Math.max(0, Math.min(ops.occupancy ?? s.occupancy, s.capacity));
  return { ...s, open, occupancy: open ? occupancy : (ops.open === false ? 0 : occupancy) };
}

export const occupancyPct = (s: DashboardShelter) => (s.capacity ? Math.min(100, Math.round((s.occupancy / s.capacity) * 100)) : 0);
export { shelterAvailable };

/** Validation for check-in / check-out. Returns an error message or null. */
export function validateOccupancyChange(s: DashboardShelter, delta: number): string | null {
  if (!Number.isInteger(delta) || delta === 0) return 'Enter a whole number of people.';
  if (!s.open) return 'This shelter is closed. Open it before checking people in.';
  if (delta > 0 && delta > shelterAvailable(s)) return shelterAvailable(s) === 0 ? 'The shelter is full.' : `Only ${shelterAvailable(s)} spaces are available.`;
  if (delta < 0 && -delta > s.occupancy) return `Only ${s.occupancy} people are checked in.`;
  return null;
}
export const canClose = (s: DashboardShelter) => s.occupancy === 0;

export type MedicalFilter = 'any' | 'some' | 'full';
export interface ShelterFilters {
  query: string; status: ShelterStatus | 'all'; accessibility: string | 'all'; facility: string | 'all'; medical: MedicalFilter; hasSpace: boolean;
}
export const DEFAULT_SHELTER_FILTERS: ShelterFilters = { query: '', status: 'all', accessibility: 'all', facility: 'all', medical: 'any', hasSpace: false };

export function filterShelters(list: MapShelter[], f: ShelterFilters): MapShelter[] {
  const q = f.query.trim().toLowerCase();
  return list.filter((s) => {
    if (f.status !== 'all' && shelterStatus(s) !== f.status) return false;
    if (f.accessibility !== 'all' && !s.accessibility.includes(f.accessibility)) return false;
    if (f.facility !== 'all' && !s.facilities.includes(f.facility)) return false;
    if (f.medical === 'some' && s.medical.level === 'none') return false;
    if (f.medical === 'full' && s.medical.level !== 'full') return false;
    if (f.hasSpace && shelterAvailable(s) === 0) return false;
    return !q || [s.name, s.address, ...s.facilities, ...s.accessibility].some((x) => x.toLowerCase().includes(q));
  });
}
const STATUS_ORDER: Record<ShelterStatus, number> = { near_capacity: 0, open: 1, full: 2, closed: 3 };
export const byShelterStatus = (a: MapShelter, b: MapShelter) => STATUS_ORDER[shelterStatus(a)] - STATUS_ORDER[shelterStatus(b)] || a.name.localeCompare(b.name);

export function summarizeShelters(list: DashboardShelter[]) {
  const open = list.filter((s) => s.open);
  return {
    total: list.length, open: open.length, capacity: open.reduce((n, s) => n + s.capacity, 0),
    occupied: list.reduce((n, s) => n + s.occupancy, 0), spaces: open.reduce((n, s) => n + shelterAvailable(s), 0),
    full: open.filter((s) => shelterStatus(s) === 'full').length, near: open.filter((s) => shelterStatus(s) === 'near_capacity').length,
  };
}

/** Distinct values for the filter menus, taken from the data itself. */
export const distinct = (list: MapShelter[], pick: (s: MapShelter) => string[]) => [...new Set(list.flatMap(pick))].sort((a, b) => a.localeCompare(b));
