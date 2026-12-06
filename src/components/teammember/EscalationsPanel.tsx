import { Siren } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { Escalation } from '@/data/coordinatorTypes';
import { ESCALATION_LABEL } from '@/lib/teamMember';
import { clockTime, relativeTime } from '@/lib/time';
import { SourceTag } from './DataSource';

/** What this person already sent up, so they do not send it twice. Shown only when there is something. */
export function EscalationsPanel({ items, now }: { items: Escalation[]; now: number }) {
  if (items.length === 0) return null;
  return (
    <Card id="tm-escalations" tabIndex={-1} className="panel-focus" title="Escalations I sent" actions={<SourceTag />} description="Newest first">
      <ul className="tm-list" aria-label="Escalations sent">
        {items.map((e) => (
          <li key={e.id} className="tm-list__row tm-list__row--wrap">
            <span className="tm-list__name"><Siren size={14} aria-hidden="true" /> {ESCALATION_LABEL[e.reason].label}{e.incidentId ? ` · ${e.incidentId}` : ''}</span>
            <Badge tone="info" className="badge--sm">Sent to coordinator</Badge>
            <time className="tm-msg__time" dateTime={e.createdAt.toISOString()} title={clockTime(e.createdAt)}>{relativeTime(e.createdAt, now)}</time>
            <span className="tm-list__detail">{e.details}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
