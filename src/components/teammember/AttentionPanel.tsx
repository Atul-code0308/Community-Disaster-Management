import { CircleCheck } from 'lucide-react';
import { Button, Card, EmptyState, StatusBadge } from '@/components/ui';
import { PanelBody } from '@/components/dashboard/PanelState';
import type { Task } from '@/lib/teamMember';
import { clockTime, relativeTime } from '@/lib/time';
import { SourceTag } from './DataSource';

interface Props { tasks: Task[]; now: number; loading?: boolean; onOpen: (t: Task) => void }

/** Everything that needs this person to do something, most urgent first. Each row has the one button that does it. */
export function AttentionPanel({ tasks, now, loading, onOpen }: Props) {
  const urgent = tasks.filter((t) => t.tone === 'critical' || t.tone === 'high').length;
  return (
    <Card id="tm-attention" tabIndex={-1} className="panel-focus" title="Needs your attention" actions={<SourceTag />} flush
      description={loading ? undefined : tasks.length ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}${urgent ? ` · ${urgent} urgent` : ''} · most urgent first` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading your tasks…">
        {tasks.length === 0 ? (
          <EmptyState icon={<CircleCheck size={26} />} title="Nothing needs you right now" description="New assignments, urgent messages and overdue updates appear here as soon as they happen." />
        ) : (
          <ul className="incident-list" aria-label="Tasks">
            {tasks.map((t) => (
              <li key={t.id} className="incident-item tm-task">
                <div className="incident-item__top">
                  <StatusBadge status={t.tone} size="sm" />
                  {t.at && <span className="incident-item__time" title={clockTime(t.at)}>{relativeTime(t.at, now)}</span>}
                </div>
                <h3 className="incident-item__type">{t.title}</h3>
                <p className="meta-row"><span>{t.detail}</span></p>
                <div className="row-actions"><Button size="sm" variant="primary" onClick={() => onOpen(t)} aria-label={`${t.actionLabel}: ${t.title}`}>{t.actionLabel}</Button></div>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Card>
  );
}
