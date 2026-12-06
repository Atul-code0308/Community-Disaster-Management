import type { DragEvent } from 'react';
import { Clock, MapPin, Package, UserCheck, Users } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui';
import { HAZARD_META } from '@/components/dashboard/meta';
import { MATRIX_STATUSES, type MatrixIncident, type MatrixStatus } from '@/data/matrixTypes';
import { cn } from '@/lib/cn';
import { SEVERITY_META } from '@/lib/alerts';
import { resourceSummary, STATUS_LABEL } from '@/lib/matrixCore';
import { STATUS_META } from '@/lib/status';
import { clockTime, durationSince } from '@/lib/time';

interface IncidentCardProps {
  incident: MatrixIncident;
  now: number;
  selected?: boolean;
  /** Drag and drop is a convenience for pointer users; the "Move to" menu works everywhere. */
  draggable?: boolean;
  dragging?: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, to: MatrixStatus) => void;
  onDragStart?: (id: string, e: DragEvent<HTMLLIElement>) => void;
  onDragEnd?: () => void;
}

export function IncidentCard({ incident: i, now, selected, draggable, dragging, onOpen, onMove, onDragStart, onDragEnd }: IncidentCardProps) {
  const HazardIcon = HAZARD_META[i.category].icon;
  const pr = SEVERITY_META[i.priority];
  const resolved = i.status === 'resolved';
  const moveId = `mx-move-${i.id}`;
  return (
    <li
      className={cn('mx-card', `mx-card--${i.priority}`, resolved && 'is-resolved', selected && 'is-selected', dragging && 'is-dragging')}
      data-incident={i.id} data-priority={i.priority} data-status={i.status}
      draggable={draggable || undefined}
      onDragStart={draggable ? (e) => onDragStart?.(i.id, e) : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
    >
      <button type="button" className="mx-card__open" onClick={() => onOpen(i.id)} aria-label={`Open incident ${i.id}: ${i.type} at ${i.location}. Priority ${pr.label}.`}>
        <span className="mx-card__top">
          <span className="mx-card__id">{i.id}</span>
          <StatusBadge status={pr.tone} label={pr.label} size="sm" />
        </span>
        <span className="mx-card__type"><HazardIcon size={16} aria-hidden="true" />{i.type}</span>
        <span className="mx-card__line"><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{i.location}</span>
        <span className="mx-card__facts">
          <Badge className="badge--sm" tone={i.severity === 'critical' ? 'critical' : i.severity === 'high' ? 'high' : i.severity === 'warning' ? 'warning' : 'info'}>
            Severity: {STATUS_META[i.severity].label}
          </Badge>
          <span className="mx-card__fact"><Users size={14} aria-hidden="true" /><strong>{i.peopleAffected.toLocaleString()}</strong><span className="sr-only"> people affected</span></span>
          <span className="mx-card__fact" title={`Reported ${clockTime(i.reportedAt)}`}><Clock size={14} aria-hidden="true" />{durationSince(i.reportedAt, now)}<span className="sr-only"> since report</span></span>
        </span>
        <span className={cn('mx-card__line', !i.team && 'is-muted')}><UserCheck size={14} aria-hidden="true" /><span className="sr-only">Assigned team: </span>{i.team ?? 'No team assigned'}</span>
        <span className="mx-card__line is-muted"><Package size={14} aria-hidden="true" /><span className="sr-only">Required resources: </span>{resourceSummary(i.resources)}</span>
      </button>
      <div className="mx-card__foot">
        <label className="sr-only" htmlFor={moveId}>Move {i.id} to another status</label>
        <select id={moveId} className="mx-card__move" value="" onChange={(e) => { const v = e.target.value as MatrixStatus; if (v) onMove(i.id, v); }}>
          <option value="">Move to…</option>
          {MATRIX_STATUSES.filter((s) => s !== i.status).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
    </li>
  );
}
