import { Clock, MapPin, Paperclip, Timer } from 'lucide-react';
import { Badge } from '@/components/ui';
import { HAZARD_META } from '@/components/dashboard/meta';
import type { CommunityAlert } from '@/data/alertTypes';
import { LIFECYCLE_META, SOURCE_META, effectiveStatus } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { clockTime, relativeTime } from '@/lib/time';
import { SeverityBadge, SourceBadge } from './badges';

interface AlertCardProps { alert: CommunityAlert; now: number; onOpen: (a: CommunityAlert) => void }

export function AlertCard({ alert: a, now, onOpen }: AlertCardProps) {
  const hazard = HAZARD_META[a.category]; const HazardIcon = hazard.icon;
  const status = effectiveStatus(a, now); const sm = LIFECYCLE_META[status];
  const expired = status === 'expired';
  return (
    <li className={cn('alert-card', `alert-card--${a.severity}`, `alert-card--${a.source}`, expired && 'is-expired')}>
      <div className="alert-card__top">
        <SeverityBadge severity={a.severity} size="sm" />
        <SourceBadge source={a.source} size="sm" />
        <span className="chip"><HazardIcon size={14} aria-hidden="true" />{hazard.label}</span>
        {a.isNew && <Badge tone="safe" className="badge--sm">New</Badge>}
        <Badge tone={sm.tone} className="badge--sm alert-card__status"><span className="sr-only">Status: </span>{sm.label}</Badge>
      </div>
      <h3 className="alert-card__title"><button type="button" className="alert-card__open" onClick={() => onOpen(a)}>{a.title}</button></h3>
      <p className="alert-card__desc">{a.description}</p>
      {a.source !== 'official' && <p className="alert-card__caution">{SOURCE_META[a.source].note}</p>}
      <p className="meta-row">
        <span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{a.location}</span>
        <span title={a.issuedAt.toLocaleString()}><Clock size={14} aria-hidden="true" /><span className="sr-only">Issued: </span>{relativeTime(a.issuedAt, now)} · {clockTime(a.issuedAt)}</span>
        {a.expiresAt && <span><Timer size={14} aria-hidden="true" />{expired ? 'Expired' : 'Expires'} {a.expiresAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>}
        {a.attachments.length > 0 && <span><Paperclip size={14} aria-hidden="true" />{a.attachments.length} attachment{a.attachments.length === 1 ? '' : 's'}</span>}
        <span className="alert-card__id">{a.id}</span>
      </p>
    </li>
  );
}
