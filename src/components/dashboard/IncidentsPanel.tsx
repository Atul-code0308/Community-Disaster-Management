import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, StatusBadge, Tabs } from '@/components/ui';
import type { MatrixIncident } from '@/data/matrixTypes';
import { activeIncidents, criticalActive } from '@/lib/coordinator';
import { priorityToSeverity, STATUS_TITLE } from '@/lib/matrixCore';
import { clockTime, relativeTime } from '@/lib/time';
import { HAZARD_META } from './meta';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

const MAX = 5;
const detailLink = (id: string) => `/response-matrix?incident=${encodeURIComponent(id)}`;

interface Props {
  incidents: MatrixIncident[];
  now: number;
  loading?: boolean;
  onAssign: (incidentId: string) => void;
  onVerify: (i: MatrixIncident) => void;
}

/** Active incidents, most urgent first. "Critical" is the default view; every card opens the incident on the Response Matrix. */
export function IncidentsPanel({ incidents, now, loading, onAssign, onVerify }: Props) {
  const critical = criticalActive(incidents);
  const active = activeIncidents(incidents);
  const waiting = critical.filter((i) => !i.team).length;
  return (
    <Card title="Active incidents" actions={<ViewAll to="/response-matrix" label="Open all incidents in the response matrix" />} flush
      description={loading ? undefined : `${active.length} open · ${critical.length} critical${waiting ? ` · ${waiting} critical with no team` : ''}`}>
      <PanelBody loading={loading} rows={3} label="Loading incidents…">
        <Tabs label="Incident filter" defaultTab="critical" tabs={[
          { id: 'critical', label: 'Critical', count: critical.length, content: <IncidentList list={critical} now={now} onAssign={onAssign} onVerify={onVerify}
            empty={{ title: 'No critical incidents', description: 'There are no unresolved critical incidents right now.' }} /> },
          { id: 'all', label: 'All active', count: active.length, content: <IncidentList list={active} now={now} onAssign={onAssign} onVerify={onVerify}
            empty={{ title: 'No active incidents', description: 'Every reported incident has been resolved.' }} /> },
        ]} />
      </PanelBody>
    </Card>
  );
}

function IncidentList({ list, now, onAssign, onVerify, empty }: { list: MatrixIncident[]; now: number; onAssign: (id: string) => void; onVerify: (i: MatrixIncident) => void; empty: { title: string; description: string } }) {
  const [all, setAll] = useState(false);
  if (list.length === 0) return <EmptyState icon={<CircleCheck size={26} />} title={empty.title} description={empty.description} />;
  const shown = all ? list : list.slice(0, MAX);
  const hidden = list.length - shown.length;
  return (
    <>
      <ul className="incident-list">
        {shown.map((i) => {
          const HazardIcon = HAZARD_META[i.category].icon;
          return (
            <li key={i.id} className="incident-item click-card">
              <div className="incident-item__top">
                <StatusBadge status={priorityToSeverity(i.priority)} size="sm" />
                <span className="incident-item__id">{i.id}</span>
                <span className="incident-item__time" title={clockTime(i.reportedAt)}><span className="sr-only">Reported </span>{relativeTime(i.reportedAt, now)}</span>
              </div>
              <h3 className="incident-item__type">
                <HazardIcon size={16} aria-hidden="true" />
                <Link to={detailLink(i.id)} className="click-card__link" aria-label={`${i.type} at ${i.location}, ${i.id}. Open in the response matrix`}>{i.type}</Link>
              </h3>
              <p className="meta-row">
                <span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{i.location}</span>
                <span><Users size={14} aria-hidden="true" /><strong>{i.peopleAffected.toLocaleString()}</strong> {i.peopleAffected === 1 ? 'person' : 'people'} affected</span>
              </p>
              <p className="incident-item__response">
                <Badge tone={i.team ? 'info' : 'warning'} className="badge--sm">{STATUS_TITLE[i.status]}</Badge>
                <span>{i.team ? `Team: ${i.team}` : 'No team assigned'}</span>
              </p>
              <div className="row-actions">
                {i.status === 'reported' && <Button size="sm" onClick={() => onVerify(i)} leadingIcon={<ShieldCheck size={16} aria-hidden="true" />} aria-label={`Verify ${i.id}`}>Verify</Button>}
                {!i.team && <Button size="sm" variant="primary" onClick={() => onAssign(i.id)} aria-label={`Assign a team to ${i.id}`}>Assign team</Button>}
              </div>
            </li>
          );
        })}
      </ul>
      {(hidden > 0 || all) && list.length > MAX && (
        <p className="more-note">
          <button type="button" className="linkish" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show ${hidden} more`}</button>
          {' · '}<Link to="/response-matrix">open the response matrix</Link>
        </p>
      )}
    </>
  );
}
