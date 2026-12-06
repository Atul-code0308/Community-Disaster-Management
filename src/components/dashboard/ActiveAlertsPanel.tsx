import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, MapPin, Megaphone } from 'lucide-react';
import { Badge, Button, Card, EmptyState, StatusBadge } from '@/components/ui';
import type { DashboardAlert } from '@/data/dashboardTypes';
import { bySeverity } from '@/lib/dashboard';
import { clockTime, relativeTime } from '@/lib/time';
import { ALERT_STATUS_META, HAZARD_META } from './meta';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

const MAX = 4;

interface Props { alerts: DashboardAlert[]; now: number; loading?: boolean; onCreate: () => void }

/** Alerts in effect, most severe first. Each one opens in the Alert Center, where it can be read in full. */
export function ActiveAlertsPanel({ alerts, now, loading, onCreate }: Props) {
  const [all, setAll] = useState(false);
  const sorted = [...alerts].sort((a, b) => bySeverity(a, b) || b.issuedAt.getTime() - a.issuedAt.getTime());
  const shown = all ? sorted : sorted.slice(0, MAX);
  const hidden = sorted.length - shown.length;
  const critical = sorted.filter((a) => a.severity === 'critical').length;
  return (
    <Card title="Active alerts and critical warnings" flush
      description={loading ? undefined : sorted.length ? `${sorted.length} in effect${critical ? ` · ${critical} critical` : ''} · most severe first` : undefined}
      actions={<><Button size="sm" onClick={onCreate} leadingIcon={<Megaphone size={16} aria-hidden="true" />}>Create alert</Button><ViewAll to="/alerts" label="View all alerts" /></>}>
      <PanelBody loading={loading} rows={3} label="Loading alerts…">
        {sorted.length === 0 ? (
          <EmptyState icon={<CircleCheck size={26} />} title="No active alerts" description="Nothing is currently in effect for this community."
            action={<Button size="sm" onClick={onCreate} leadingIcon={<Megaphone size={16} aria-hidden="true" />}>Create an alert</Button>} />
        ) : (
          <ul className="alert-list">
            {shown.map((a) => {
              const hazard = HAZARD_META[a.category];
              const HazardIcon = hazard.icon;
              const status = ALERT_STATUS_META[a.status];
              return (
                <li key={a.id} className={`alert-item alert-item--${a.severity} click-card`}>
                  <div className="alert-item__top">
                    <StatusBadge status={a.severity} size="sm" />
                    <span className="chip"><HazardIcon size={14} aria-hidden="true" />{hazard.label}</span>
                    <Badge tone={status.tone} className="badge--sm alert-item__status">{status.label}</Badge>
                  </div>
                  <h3 className="alert-item__title">
                    <Link to={`/alerts?q=${encodeURIComponent(a.id)}`} className="click-card__link" aria-label={`${a.title}, ${a.id}. Open in the Alert Center`}>{a.title}</Link>
                  </h3>
                  <p className="alert-item__desc">{a.description}</p>
                  <p className="meta-row">
                    <span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{a.location}</span>
                    <span title={clockTime(a.issuedAt)}>{relativeTime(a.issuedAt, now)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        {(hidden > 0 || all) && sorted.length > MAX && (
          <p className="more-note">
            <button type="button" className="linkish" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show ${hidden} more`}</button>
            {' · '}<Link to="/alerts">open the Alert Center</Link>
          </p>
        )}
      </PanelBody>
    </Card>
  );
}
