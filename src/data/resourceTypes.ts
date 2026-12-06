/** Resource Management: the seven things the coordination centre tracks. */
export type ResourceCategory = 'ambulance' | 'rescue_vehicle' | 'medical' | 'food' | 'water' | 'equipment' | 'personnel';
export const RESOURCE_CATEGORIES: ResourceCategory[] = ['ambulance', 'rescue_vehicle', 'medical', 'food', 'water', 'equipment', 'personnel'];

export type ResourceStatus = 'available' | 'deployed' | 'reserved' | 'low_stock' | 'out_of_service';

/**
 * One inventory line (a stock of one kind of resource at one location).
 * Quantity = everything held. Available = quantity - out of service - reserved (the deployable pool).
 * Deployed = out in the field. Remaining = available - deployed (what can still be assigned).
 */
export interface ManagedResource {
  id: string;
  category: ResourceCategory;
  name: string;
  unit: string;
  quantity: number;
  reserved: number;
  outOfService: number;
  /** Already out in the field before this session (not tied to an incident in the app). */
  deployed: number;
  location: string;
  /** Low stock at or below this fraction of in-service quantity (default 0.25). */
  lowAt?: number;
  note?: string;
}

/** Coordinator edits to an inventory line (Update stock). */
export interface ResourceAdjust { quantity?: number; reserved?: number; outOfService?: number }

/** Resource assigned to an incident from inventory. Counts as deployed until released. */
export interface ResourceAllocation {
  id: string;
  resourceId: string;
  incidentId: string;
  quantity: number;
  /** Snapshots so the incident can show it without looking up inventory. */
  name: string;
  unit: string;
  at: Date;
}

/** Inventory line with coordinator edits and allocations applied. */
export interface ResourceView extends ManagedResource {
  allocated: number;
  deployedTotal: number;
  available: number;
  remaining: number;
  status: ResourceStatus;
  /** Share of the available pool that is deployed (0–1). */
  utilization: number;
  allocations: ResourceAllocation[];
}
