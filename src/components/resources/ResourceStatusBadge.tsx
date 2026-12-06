import { Badge } from '@/components/ui';
import type { ResourceStatus } from '@/data/resourceTypes';
import { STATUS_LABEL } from '@/lib/resourceCore';
import { RESOURCE_STATUS_META } from './meta';

export function ResourceStatusBadge({ status, size = 'md' }: { status: ResourceStatus; size?: 'sm' | 'md' }) {
  const { icon: Icon, tone } = RESOURCE_STATUS_META[status];
  return <Badge tone={tone} className={size === 'sm' ? 'badge--sm' : undefined}><Icon size={size === 'sm' ? 14 : 16} aria-hidden="true" strokeWidth={2.4} />{STATUS_LABEL[status]}</Badge>;
}
