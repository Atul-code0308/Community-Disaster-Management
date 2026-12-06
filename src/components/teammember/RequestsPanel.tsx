import { Link } from 'react-router-dom';
import { CircleCheck, MapPin, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, StatusBadge } from '@/components/ui';
import { PanelBody } from '@/components/dashboard/PanelState';
import type { HelpRequest } from '@/data/helpTypes';
import { HELP_STAGE_META, helpTypeMeta, lastUpdate, peopleLabel, requestLabel, urgencyMeta } from '@/lib/help';
import { clockTime, relativeTime } from '@/lib/time';
import { SourceTag } from './DataSource';

interface Props { requests: HelpRequest[]; now: number; loading?: boolean; onAdvance: (r: HelpRequest) => void }
export const requestLink = (id: number) => `?request=${id}`;
export const NEXT_REQUEST_LABEL: Partial<Record<HelpRequest['stage'], string>> = { team_assigned: 'Mark on the way', on_the_way: 'Mark assistance provided' };

/** Help requests the coordinator gave to this team. The two buttons are the only changes a team member can make to a request. */
export function MyRequestsPanel({ requests, now, loading, onAdvance }: Props) {
  const urgent = requests.filter((r) => r.urgency === 'critical' || r.urgency === 'high').length;
  return (
    <Card id="tm-requests" tabIndex={-1} className="panel-focus" title="My help requests" actions={<SourceTag />} flush
      description={loading ? undefined : requests.length ? `${requests.length} open${urgent ? ` · ${urgent} urgent` : ''} · most urgent first` : undefined}>
      <PanelBody loading={loading} rows={2} label="Loading your requests…">
        {requests.length === 0 ? (
          <EmptyState icon={<CircleCheck size={26} />} title="No help requests assigned" description="Requests the coordinator gives to your team appear here with the address and what is needed." />
        ) : (
          <ul className="incident-list" aria-label="Assigned help requests">
            {requests.map((r) => {
              const T = helpTypeMeta(r.type); const u = urgencyMeta(r.urgency); const stage = HELP_STAGE_META[r.stage]; const next = NEXT_REQUEST_LABEL[r.stage];
              return (
                <li key={r.id} className="incident-item click-card">
                  <div className="incident-item__top">
                    <StatusBadge status={u.tone} label={u.label} size="sm" />
                    <span className="incident-item__id">#{r.id}</span>
                    <span className="incident-item__time" title={clockTime(lastUpdate(r))}><span className="sr-only">Last update </span>{relativeTime(lastUpdate(r), now)}</span>
                  </div>
                  <h3 className="incident-item__type">
                    <T.icon size={16} aria-hidden="true" />
                    <Link to={requestLink(r.id)} className="click-card__link" aria-label={`${requestLabel(r)}, ${T.label} at ${r.location}. Open details`}>{T.label}</Link>
                  </h3>
                  <p className="meta-row"><span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{r.location}</span><span><Users size={14} aria-hidden="true" />{peopleLabel(r.people)}</span></p>
                  <p className="incident-item__response"><Badge tone={stage.tone} className="badge--sm">{stage.label}</Badge></p>
                  {next && <div className="row-actions"><Button size="sm" variant="primary" onClick={() => onAdvance(r)} aria-label={`${next}: ${requestLabel(r)}`}>{next}</Button></div>}
                </li>
              );
            })}
          </ul>
        )}
      </PanelBody>
    </Card>
  );
}
