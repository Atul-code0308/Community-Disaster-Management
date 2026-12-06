import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { STATUS_META, type Status } from '@/lib/status';

interface EmergencyBannerProps {
  status?: Exclude<Status, 'inactive'>;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
}

/** Full-width alert banner. Critical/high use role="alert" (assertive); others use role="status". */
export function EmergencyBanner({ status = 'critical', title, children, action, onDismiss }: EmergencyBannerProps) {
  const { icon: Icon, label } = STATUS_META[status];
  const urgent = status === 'critical' || status === 'high';
  return (
    <div className={cn('banner', `banner--${status}`)} role={urgent ? 'alert' : 'status'}>
      <Icon size={24} aria-hidden="true" />
      <div className="banner__text">
        <p className="banner__title"><span className="banner__level">{label}:</span> {title}</p>
        {children && <div className="banner__body">{children}</div>}
      </div>
      {action && <div className="banner__action">{action}</div>}
      {onDismiss && <button type="button" className="icon-btn" onClick={onDismiss} aria-label="Dismiss banner"><X size={18} aria-hidden="true" /></button>}
    </div>
  );
}
