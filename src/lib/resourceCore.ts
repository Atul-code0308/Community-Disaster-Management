/** Pure rules for Resource Management (no React, no icons). */
import type { DashboardResource, ResourceKind } from '@/data/dashboardTypes';
import type { ManagedResource, ResourceAdjust, ResourceAllocation, ResourceCategory, ResourceStatus, ResourceView } from '@/data/resourceTypes';

export const CATEGORY_LABEL: Record<ResourceCategory, string> = {
  ambulance: 'Ambulances', rescue_vehicle: 'Rescue vehicles', medical: 'Medical supplies', food: 'Food', water: 'Drinking water',
  equipment: 'Rescue equipment', personnel: 'Emergency personnel',
};
export const STATUS_LABEL: Record<ResourceStatus, string> = {
  available: 'AVAILABLE', deployed: 'DEPLOYED', reserved: 'RESERVED', low_stock: 'LOW STOCK', out_of_service: 'OUT OF SERVICE',
};
export const RESOURCE_STATUSES: ResourceStatus[] = ['available', 'deployed', 'reserved', 'low_stock', 'out_of_service'];
/** Sort order for "needs attention first". */
const ATTENTION: Record<ResourceStatus, number> = { low_stock: 0, out_of_service: 1, deployed: 2, reserved: 3, available: 4 };

export const DEFAULT_LOW_AT = 0.25;

export function resolveResource(r: ManagedResource, adj?: ResourceAdjust, allocations: ResourceAllocation[] = []): ResourceView {
  const quantity = adj?.quantity ?? r.quantity;
  const reserved = adj?.reserved ?? r.reserved;
  const outOfService = adj?.outOfService ?? r.outOfService;
  const mine = allocations.filter((a) => a.resourceId === r.id);
  const allocated = mine.reduce((n, a) => n + a.quantity, 0);
  const deployedTotal = r.deployed + allocated;
  const available = Math.max(0, quantity - outOfService - reserved);
  const remaining = Math.max(0, available - deployedTotal);
  const inService = Math.max(0, quantity - outOfService);

  let status: ResourceStatus;
  if (quantity > 0 && outOfService >= quantity) status = 'out_of_service';
  else if (remaining === 0) status = deployedTotal > 0 ? 'deployed' : reserved > 0 ? 'reserved' : 'low_stock';
  else if (remaining / Math.max(1, inService) <= (r.lowAt ?? DEFAULT_LOW_AT)) status = 'low_stock';
  else status = 'available';

  return {
    ...r, quantity, reserved, outOfService, allocated, deployedTotal, available, remaining, status,
    utilization: available > 0 ? Math.min(1, deployedTotal / available) : (deployedTotal > 0 ? 1 : 0),
    allocations: mine,
  };
}

export function resolveAll(list: ManagedResource[], adjust: Record<string, ResourceAdjust>, allocations: ResourceAllocation[]): ResourceView[] {
  return list.map((r) => resolveResource(r, adjust[r.id], allocations));
}

export const byAttention = (a: ResourceView, b: ResourceView) => ATTENTION[a.status] - ATTENTION[b.status] || a.name.localeCompare(b.name);

export interface ResourceFilters { query: string; category: ResourceCategory | 'all'; status: ResourceStatus | 'all' }
export const DEFAULT_RESOURCE_FILTERS: ResourceFilters = { query: '', category: 'all', status: 'all' };
export function filterResources(list: ResourceView[], f: ResourceFilters): ResourceView[] {
  const q = f.query.trim().toLowerCase();
  return list.filter((r) => (f.category === 'all' || r.category === f.category) && (f.status === 'all' || r.status === f.status)
    && (!q || [r.name, r.location, CATEGORY_LABEL[r.category], r.note ?? ''].some((x) => x.toLowerCase().includes(q))));
}

export function summarizeResources(list: ResourceView[]) {
  const n = (s: ResourceStatus) => list.filter((r) => r.status === s).length;
  return { lines: list.length, low: n('low_stock'), deployed: n('deployed'), reserved: n('reserved'), outOfService: n('out_of_service'), available: n('available') };
}

/** Average utilisation of a category's lines (units differ between lines, so each line counts equally). */
export function categoryStats(list: ResourceView[], c: ResourceCategory) {
  const lines = list.filter((r) => r.category === c);
  const usable = lines.filter((r) => r.status !== 'out_of_service');
  return {
    lines: lines.length, low: lines.filter((r) => r.status === 'low_stock').length,
    utilization: usable.length ? usable.reduce((n, r) => n + r.utilization, 0) / usable.length : 0,
  };
}

/** Segments of the stacked utilisation bar, as shares of quantity (sum <= 1). */
export function barSegments(r: ResourceView) {
  const q = Math.max(1, r.quantity);
  const deployed = Math.min(r.deployedTotal, r.available);
  return {
    deployed: deployed / q, reserved: r.reserved / q, outOfService: r.outOfService / q, remaining: r.remaining / q,
  };
}

/** Validation for "Update stock". Returns an error message or null. */
export function validateAdjust(r: ResourceView, a: { quantity: number; reserved: number; outOfService: number }): string | null {
  const ints = [a.quantity, a.reserved, a.outOfService];
  if (ints.some((x) => !Number.isFinite(x) || !Number.isInteger(x) || x < 0)) return 'Enter whole numbers of 0 or more.';
  if (a.quantity > 1_000_000) return 'Quantity is too large.';
  if (a.reserved + a.outOfService > a.quantity) return 'Reserved plus out of service cannot be more than the quantity.';
  if (a.quantity - a.reserved - a.outOfService < r.deployedTotal) {
    return `${fmtQty(r.deployedTotal, r.unit)} deployed. Release assignments first, or keep at least that much available.`;
  }
  return null;
}

/** Validation for "Assign to incident". */
export function validateAssign(r: ResourceView, quantity: number, incidentId: string): string | null {
  if (!incidentId) return 'Choose an incident.';
  if (!Number.isInteger(quantity) || quantity < 1) return 'Enter a whole number of 1 or more.';
  if (quantity > r.remaining) return r.remaining === 0 ? 'Nothing is left to assign.' : `Only ${fmtQty(r.remaining, r.unit)} remaining.`;
  return null;
}

/* ---------- Dashboard link ---------- */
const DASHBOARD_KIND: Partial<Record<ResourceCategory, ResourceKind>> = { water: 'water', medical: 'medical', rescue_vehicle: 'rescue', ambulance: 'ambulance' };

/**
 * The Dashboard's "Critical resources" are totals of the inventory lines of the same kind
 * (available = remaining to assign, total = quantity held). Kinds without inventory keep their own numbers.
 */
export function dashboardResources(base: DashboardResource[], inventory: ResourceView[]): DashboardResource[] {
  return base.map((d) => {
    const lines = inventory.filter((r) => DASHBOARD_KIND[r.category] === d.kind);
    if (lines.length === 0) return d;
    return { ...d, available: lines.reduce((n, r) => n + r.remaining, 0), total: lines.reduce((n, r) => n + r.quantity, 0) };
  });
}

const SINGULAR: Record<string, string> = { units: 'unit', kits: 'kit', packs: 'pack', bags: 'bag' };
export const fmtQty = (n: number, unit: string) => `${n.toLocaleString()}${unit === 'L' ? ' L' : ` ${n === 1 ? (SINGULAR[unit] ?? unit) : unit}`}`;
