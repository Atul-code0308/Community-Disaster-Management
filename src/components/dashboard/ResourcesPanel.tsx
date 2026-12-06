import { Link } from 'react-router-dom';
import { Package, TriangleAlert } from 'lucide-react';
import { Card, EmptyState, StatusBadge } from '@/components/ui';
import type { DashboardResource } from '@/data/dashboardTypes';
import { stockLevel, type StockLevel } from '@/lib/dashboard';
import type { Status } from '@/lib/status';
import { RESOURCE_META } from './meta';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

const LEVEL: Record<StockLevel, { label: string; status: Status }> = {
  ok: { label: 'Adequate', status: 'safe' },
  low: { label: 'Low stock', status: 'warning' },
  critical: { label: 'Critically low', status: 'critical' },
};

export function ResourcesPanel({ resources, loading }: { resources: DashboardResource[]; loading?: boolean }) {
  const low = resources.filter((r) => stockLevel(r) !== 'ok').length;
  return (
    <Card title="Resource availability" actions={<ViewAll to="/resources" label="View all resources" />}
      description={loading || resources.length === 0 ? undefined : low ? undefined : 'All stock levels adequate'}>
      <PanelBody loading={loading} rows={3} label="Loading resources…">
      {resources.length === 0 ? (
        <EmptyState icon={<Package size={26} />} title="No resources tracked" description="Stock levels appear here once an inventory is set up for this community." />
      ) : (<>
      {low > 0 && (
        <p className="resource-alert" role="status"><TriangleAlert size={16} aria-hidden="true" />{low} of {resources.length} resources below safe levels</p>
      )}
      <ul className="resource-grid">
        {resources.map((r) => {
          const level = stockLevel(r);
          const meta = LEVEL[level];
          const Icon = RESOURCE_META[r.kind].icon;
          const pct = r.total ? Math.round((r.available / r.total) * 100) : 0;
          return (
            <li key={r.id} className={`resource-item resource-item--${level} click-card`}>
              <div className="resource-item__top">
                <span className="resource-item__icon" aria-hidden="true"><Icon size={20} /></span>
                <h3 className="resource-item__name">
                  <Link to={`/resources?q=${encodeURIComponent(r.name)}`} className="click-card__link" aria-label={`${r.name}: ${r.available} of ${r.total} ${r.unit} available. Open in Resources`}>{r.name}</Link>
                </h3>
              </div>
              <p className="resource-item__qty"><strong>{r.available.toLocaleString()}</strong> <span>of {r.total.toLocaleString()} {r.unit} available</span></p>
              <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={r.total} aria-valuenow={r.available} aria-label={`${r.name}: ${r.available} of ${r.total} ${r.unit} available`}>
                <span className={`meter__fill meter__fill--${meta.status}`} style={{ width: `${pct}%` }} />
              </div>
              <div className="resource-item__foot">
                <StatusBadge status={meta.status} label={level === 'ok' ? meta.label : `${meta.label} · ${pct}%`} size="sm" />
                {r.note && level !== 'ok' && <p className="resource-item__note">{r.note}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      </>)}
      </PanelBody>
    </Card>
  );
}
