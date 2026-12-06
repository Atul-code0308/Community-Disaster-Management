import { CircleCheck, HandHelping, ListChecks, MapPin, Radio, ShieldCheck, Siren, UserCheck, type LucideIcon } from 'lucide-react';
import type { MatrixStatus } from '@/data/matrixTypes';
import type { Status } from '@/lib/status';

export const MATRIX_STATUS_META: Record<MatrixStatus, { icon: LucideIcon; tone: Status; hint: string }> = {
  reported: { icon: Radio, tone: 'high', hint: 'Waiting to be checked' },
  verified: { icon: ShieldCheck, tone: 'warning', hint: 'Confirmed by dispatch' },
  prioritized: { icon: ListChecks, tone: 'warning', hint: 'Priority set, needs a team' },
  team_assigned: { icon: UserCheck, tone: 'info', hint: 'Team chosen' },
  responding: { icon: Siren, tone: 'info', hint: 'Team dispatched' },
  on_site: { icon: MapPin, tone: 'info', hint: 'Team at the scene' },
  assistance_provided: { icon: HandHelping, tone: 'safe', hint: 'Help delivered, finishing up' },
  resolved: { icon: CircleCheck, tone: 'safe', hint: 'Closed' },
};


/** Resources that can be added to an incident. Names already on incidents are kept as they are. */
export const RESOURCE_OPTIONS = [
  'Rescue boat', 'Swift-water technicians', 'Ambulance', 'Medical team', 'Paramedic', 'Life jackets', 'Blankets', 'Sandbags',
  'Dewatering pump', 'Generator fuel (L)', 'Road barriers', 'Traffic officers', 'Utility line crew', 'Chainsaw crew', 'Heavy loader',
  'Hazmat unit', 'Gas detectors', 'Volunteers', 'Evacuation chairs', 'Medical transport bus',
];
