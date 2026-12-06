import { Check } from 'lucide-react';
import { Badge } from '@/components/ui';
import { MATRIX_STATUS_META } from '@/components/matrix/meta';
import { MATRIX_STATUSES, type MatrixIncident } from '@/data/matrixTypes';
import { cn } from '@/lib/cn';
import { TRACKER_HINT } from '@/lib/incidents';
import { statusRank, TIMELINE_LABEL } from '@/lib/matrixCore';

/**
 * Reported ↓ Verified ↓ Prioritized ↓ Team Assigned ↓ Dispatched ↓ On Site ↓ Assistance Provided ↓ Resolved.
 * The same eight steps (and the same status) as the Response Matrix. State is text + icon + badge, not colour alone.
 */
export function StageTracker({ incident }: { incident: MatrixIncident }) {
  const current = statusRank(incident.status);
  const finished = incident.status === 'resolved';
  return (
    <ol className="stage-track" aria-label="Response progress">
      {MATRIX_STATUSES.map((status, i) => {
        const Icon = MATRIX_STATUS_META[status].icon;
        const done = i < current || (finished && i === current);
        const isCurrent = i === current && !done;
        const at = incident.times[status];
        return (
          <li key={status} className={cn('stage-track__item', done && 'is-done', isCurrent && 'is-current', i > current && 'is-upcoming')} aria-current={isCurrent ? 'step' : undefined}>
            <span className="stage-track__dot">{done ? <Check size={20} strokeWidth={3} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}</span>
            <div>
              <p className="stage-track__label">
                {TIMELINE_LABEL[status]}
                {done && <Badge tone="safe" className="badge--sm">Complete</Badge>}
                {isCurrent && <Badge tone="info" className="badge--sm">Current step</Badge>}
                {i > current && <Badge tone="inactive" className="badge--sm">Pending</Badge>}
              </p>
              <p className="stage-track__hint">{TRACKER_HINT[status]}</p>
              {at && <p className="stage-track__time">{at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
