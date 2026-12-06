import { cn } from '@/lib/cn';
import { STATUS_META, type Status } from '@/lib/status';

interface StatusBadgeProps {
  status: Status;
  /** Override the default label, e.g. "Flood Warning". */
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** Status pill: color + icon + text label, so meaning never depends on color alone. */
export function StatusBadge({ status, label, size = 'md', className }: StatusBadgeProps) {
  const { icon: Icon, label: defaultLabel } = STATUS_META[status];
  return (
    <span className={cn('badge', 'status-badge', `badge--${status}`, size === 'sm' && 'badge--sm', className)}>
      <Icon size={size === 'sm' ? 14 : 16} aria-hidden="true" strokeWidth={2.4} />
      {label ?? defaultLabel}
    </span>
  );
}
