import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, MapPin } from 'lucide-react';
import { Badge, Card, EmptyState, StatusBadge } from '@/components/ui';
import { ALERT_STATUS_META, HAZARD_META } from '@/components/dashboard/meta';
import { PanelBody } from '@/components/dashboard/PanelState';
import type { RelevantAlert } from '@/lib/teamMember';
import { clockTime, relativeTime } from '@/lib/time';
import { SourceTag } from './DataSource';

const MAX = 3;
export const alertLink = (id: string) => `?alert=${encodeURIComponent(id)}`;
interface Props { alerts: RelevantAlert[]; total: number; now: number; loading?: boolean }

/** Only alerts that matter to this person, each with the reason it is shown. Read-only: creating or editing alerts is a coordinator job. */
export function RelevantAlertsPanel({ alerts, total, now, loading }: Props) {
  const [all, setAll] = useState(false);
  const shown = all ? alerts : alerts.slice(0, MAX);
  const hidden = alerts.length - shown.length;
  return (
    <Card id="tm-alerts" tabIndex={-1} className="panel-focus" title="Alerts for me" actions={<SourceTag />} flush
      description={loading ? undefined : `${alerts.length} of ${total} community ${total === 1 ? 'alert applies' : 'alerts apply'} to you`}>
      <PanelBody loading={loading} rows={2} label="Loading alerts…">
        {alerts.length === 0 ? (
          <EmptyState icon={<CircleCheck size={26} />} title="No alerts for your area" description="Nothing in effect right now affects your region or your incidents." />
        ) : (
          <ul className="alert-list" aria-label="Relevant alerts">
            {shown.map(({ alert: a, reasons }) => {
              const H = HAZARD_META[a.category]; const st = ALERT_STATUS_META[a.status];
              return (
                <li key={a.id} className={`alert-item alert-item--${a.severity} click-card`}>
                  <div className="alert-item__top">
                    <StatusBadge status={a.severity} size="sm" />
                    <span className="chip"><H.icon size={14} aria-hidden="true" />{H.label}</span>
                    <Badge tone={st.tone} className="badge--sm alert-item__status">{st.label}</Badge>
                  </div>
                  <h3 className="alert-item__title"><Link to={alertLink(a.id)} className="click-card__link" aria-label={`${a.title}, ${a.id}. Read the alert`}>{a.title}</Link></h3>
                  <p className="meta-row"><span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{a.location}</span><span title={clockTime(a.issuedAt)}>{relativeTime(a.issuedAt, now)}</span></p>
                  <p className="tm-reasons"><span className="sr-only">Why you see this: </span>{reasons.map((r) => <span key={r} className="chip">{r}</span>)}</p>
                </li>
              );
            })}
          </ul>
        )}
        {(hidden > 0 || all) && alerts.length > MAX && (
          <p className="more-note"><button type="button" className="linkish" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show ${hidden} more`}</button></p>
        )}
      </PanelBody>
    </Card>
  );
}
