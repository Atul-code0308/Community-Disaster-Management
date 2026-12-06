import { Clock } from 'lucide-react';
import { Card, EmptyState } from '@/components/ui';
import type { DashboardActivity } from '@/data/dashboardTypes';
import { cn } from '@/lib/cn';
import { clockTime, relativeTime } from '@/lib/time';
import { ACTIVITY_META } from './meta';
import { PanelBody } from './PanelState';

const MAX = 10;

export function ActivityTimeline({ activity, now, loading }: { activity: DashboardActivity[]; now: number; loading?: boolean }) {
  const sorted = [...activity].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, MAX);
  return (
    <Card title="Recent activity" description="Newest first, including what you do on this page">
      <PanelBody loading={loading} rows={3} label="Loading activity…">
        {sorted.length === 0 ? (
          <EmptyState icon={<Clock size={26} />} title="Nothing yet" description="Reports, alerts, assignments and decisions show up here as they happen." />
        ) : (
          <ol className="timeline">
            {sorted.map((a) => {
              const { icon: Icon, tone } = ACTIVITY_META[a.kind];
              return (
                <li key={a.id} className="timeline__item">
                  <span className={cn('timeline__dot', `badge--${tone}`)} aria-hidden="true"><Icon size={16} /></span>
                  <div className="timeline__body">
                    <p className="timeline__title">{a.title}</p>
                    <p className="timeline__detail">{a.detail}</p>
                  </div>
                  <time className="timeline__time" dateTime={a.at.toISOString()} title={clockTime(a.at)}>{relativeTime(a.at, now)}</time>
                </li>
              );
            })}
          </ol>
        )}
      </PanelBody>
    </Card>
  );
}
