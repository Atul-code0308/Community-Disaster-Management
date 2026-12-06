import { StatusBadge } from '@/components/ui';
import type { DashboardShelter } from '@/data/dashboardTypes';
import { SHELTER_STATUS, shelterStatus } from '@/lib/shelterCore';

export function ShelterStatusBadge({ shelter, size = 'md' }: { shelter: DashboardShelter; size?: 'sm' | 'md' }) {
  const m = SHELTER_STATUS[shelterStatus(shelter)];
  return <StatusBadge status={m.tone} label={m.label} size={size} />;
}
