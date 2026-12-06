import { Ambulance, CircleCheck, Droplets, HeartPulse, LifeBuoy, Lock, Send, TriangleAlert, Truck, Users, Utensils, Wrench, type LucideIcon } from 'lucide-react';
import type { ResourceCategory, ResourceStatus } from '@/data/resourceTypes';
import type { Status } from '@/lib/status';

export const CATEGORY_ICON: Record<ResourceCategory, LucideIcon> = {
  ambulance: Ambulance, rescue_vehicle: Truck, medical: HeartPulse, food: Utensils, water: Droplets, equipment: LifeBuoy, personnel: Users,
};

/** Every status has its own icon and label, so none depends on colour alone. */
export const RESOURCE_STATUS_META: Record<ResourceStatus, { icon: LucideIcon; tone: Status | 'neutral' }> = {
  available: { icon: CircleCheck, tone: 'safe' },
  deployed: { icon: Send, tone: 'info' },
  reserved: { icon: Lock, tone: 'neutral' },
  low_stock: { icon: TriangleAlert, tone: 'warning' },
  out_of_service: { icon: Wrench, tone: 'inactive' },
};
