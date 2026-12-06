import { CircleCheck } from 'lucide-react';
import { Card, EmptyState, StatusBadge } from '@/components/ui';
import type { HelpRequestGroup } from '@/data/dashboardTypes';
import { HELP_META } from './meta';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

export function HelpRequestsPanel({ groups, loading }: { groups: HelpRequestGroup[]; loading?: boolean }) {
  const sorted = [...groups].sort((a, b) => b.urgentRequests - a.urgentRequests || b.people - a.people);
  const people = groups.reduce((n, g) => n + g.people, 0);
  const requests = groups.reduce((n, g) => n + g.requests, 0);
  return (
    <Card title="Help requests by need" description={!loading && requests ? `${requests} open requests · ${people} people` : undefined} actions={<ViewAll to="/request-help" label="View help requests" />} flush>
      <PanelBody loading={loading} rows={3} label="Loading help requests…">
      {sorted.length === 0 ? (
        <EmptyState icon={<CircleCheck size={26} />} title="No open help requests" description="Residents have not asked for assistance." />
      ) : (
        <ul className="help-list">
          {sorted.map((g) => {
            const { label, icon: Icon } = HELP_META[g.need];
            return (
              <li key={g.need} className="help-item">
                <span className="help-item__icon" aria-hidden="true"><Icon size={18} /></span>
                <div className="help-item__text">
                  <p className="help-item__label">{label}</p>
                  <p className="help-item__sub">
                    {g.requests} {g.requests === 1 ? 'request' : 'requests'}
                    {g.urgentRequests > 0 && <StatusBadge size="sm" status="high" label={`${g.urgentRequests} urgent`} />}
                  </p>
                </div>
                <p className="help-item__people"><strong>{g.people}</strong><span> {g.people === 1 ? 'person' : 'people'}</span></p>
              </li>
            );
          })}
        </ul>
      )}
      </PanelBody>
    </Card>
  );
}
