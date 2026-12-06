import { Link } from 'react-router-dom';
import { House } from 'lucide-react';
import { Badge, Card, EmptyState, StatusBadge } from '@/components/ui';
import type { DashboardShelter } from '@/data/dashboardTypes';
import { shelterAvailable, shelterState, type ShelterState } from '@/lib/dashboard';
import type { Status } from '@/lib/status';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

const STATE: Record<ShelterState, { label: string; status: Status }> = {
  open: { label: 'Open', status: 'safe' },
  near_capacity: { label: 'Near capacity', status: 'warning' },
  full: { label: 'Full', status: 'critical' },
  standby: { label: 'Standby', status: 'inactive' },
};
const ORDER: Record<ShelterState, number> = { full: 0, near_capacity: 1, open: 2, standby: 3 };

export function SheltersPanel({ shelters, loading }: { shelters: DashboardShelter[]; loading?: boolean }) {
  const sorted = [...shelters].sort((a, b) => ORDER[shelterState(a)] - ORDER[shelterState(b)]);
  const openList = shelters.filter((s) => s.open);
  const open = openList.length;
  const beds = openList.reduce((n, s) => n + s.capacity, 0);
  const taken = openList.reduce((n, s) => n + Math.min(s.occupancy, s.capacity), 0);
  return (
    <Card title="Shelter occupancy" actions={<ViewAll to="/shelters" label="View all shelters" />} flush
      description={loading ? undefined : shelters.length ? `${open} of ${shelters.length} open${open ? ` · ${taken.toLocaleString()} of ${beds.toLocaleString()} places taken` : ''}` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading shelters…">
      {shelters.length === 0 ? (
        <EmptyState icon={<House size={26} />} title="No shelters listed" description="No shelters are registered for this community yet." />
      ) : (
      <ul className="shelter-list">
        {sorted.map((s) => {
          const state = shelterState(s);
          const meta = STATE[state];
          const avail = shelterAvailable(s);
          const pct = s.capacity ? Math.min(100, Math.round((s.occupancy / s.capacity) * 100)) : 0;
          return (
            <li key={s.id} className={`shelter-item shelter-item--${meta.status} click-card`}>
              <div className="shelter-item__top">
                <div>
                  <h3 className="shelter-item__name">
                    <Link to={`/shelters?q=${encodeURIComponent(s.name)}`} className="click-card__link" aria-label={`${s.name}, ${meta.label}, ${s.occupancy} of ${s.capacity} places taken. Open in Shelters`}>{s.name}</Link>
                  </h3>
                  <p className="shelter-item__addr">{s.address}</p>
                </div>
                <StatusBadge status={meta.status} label={meta.label} size="sm" />
              </div>
              <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={s.capacity} aria-valuenow={Math.min(s.occupancy, s.capacity)}
                aria-label={`${s.name} occupancy: ${s.occupancy} of ${s.capacity}`}>
                <span className={`meter__fill meter__fill--${meta.status}`} style={{ width: `${pct}%` }} />
              </div>
              <dl className="shelter-item__nums">
                <div><dt>Capacity</dt><dd>{s.capacity}</dd></div>
                <div><dt>Occupied</dt><dd>{s.occupancy} <span>({pct}%)</span></dd></div>
                <div><dt>Available</dt><dd className={state === 'full' ? 'is-bad' : undefined}>{avail}</dd></div>
              </dl>
              {(s.features.length > 0 || s.standbyNote) && (
                <p className="shelter-item__feat">
                  {s.features.map((f) => <Badge key={f} className="badge--sm">{f}</Badge>)}
                  {state === 'standby' && s.standbyNote && <span>{s.standbyNote}</span>}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      )}
      </PanelBody>
    </Card>
  );
}
