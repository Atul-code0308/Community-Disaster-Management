import { Link } from 'react-router-dom';
import { CircleCheck, House, MapPin, Users } from 'lucide-react';
import { Badge, Card, EmptyState, StatusBadge } from '@/components/ui';
import { HAZARD_META } from '@/components/dashboard/meta';
import { PanelBody } from '@/components/dashboard/PanelState';
import type { DashboardShelter } from '@/data/dashboardTypes';
import type { MatrixIncident } from '@/data/matrixTypes';
import { priorityToSeverity, STATUS_TITLE } from '@/lib/matrixCore';
import { lastTouch } from '@/lib/teamMember';
import { clockTime, relativeTime } from '@/lib/time';
import { SourceTag } from './DataSource';

interface Props { incidents: MatrixIncident[]; shelter?: DashboardShelter; teamName?: string; now: number; loading?: boolean }
export const incidentLink = (id: string) => `?incident=${encodeURIComponent(id)}`;

/** Incidents the Response Matrix gave to this person's team. Every one opens a dialog on this page: details, resources and a progress update form. */
export function MyIncidentsPanel({ incidents, shelter, teamName, now, loading }: Props) {
  const critical = incidents.filter((i) => i.priority === 'critical').length;
  return (
    <Card id="tm-incidents" tabIndex={-1} className="panel-focus" title="My assigned incidents" actions={<SourceTag />} flush
      description={loading ? undefined : `${incidents.length} open${critical ? ` · ${critical} critical` : ''}${teamName ? ` · ${teamName}` : ''}`}>
      <PanelBody loading={loading} rows={3} label="Loading your incidents…">
        {incidents.length === 0 && !shelter ? (
          <EmptyState icon={<CircleCheck size={26} />} title="No incidents assigned to your team" description="When the coordinator assigns your team to an incident it shows up here. You do not need to do anything now." />
        ) : (
          <>
            {incidents.length > 0 && (
              <ul className="incident-list" aria-label="Assigned incidents">
                {incidents.map((i) => {
                  const Hazard = HAZARD_META[i.category].icon;
                  const touched = lastTouch(i);
                  return (
                    <li key={i.id} className="incident-item click-card">
                      <div className="incident-item__top">
                        <StatusBadge status={priorityToSeverity(i.priority)} size="sm" />
                        <span className="incident-item__id">{i.id}</span>
                        <span className="incident-item__time" title={clockTime(touched)}><span className="sr-only">Last update </span>{relativeTime(touched, now)}</span>
                      </div>
                      <h3 className="incident-item__type">
                        <Hazard size={16} aria-hidden="true" />
                        <Link to={incidentLink(i.id)} className="click-card__link" aria-label={`${i.type} at ${i.location}, ${i.id}. Open details and post an update`}>{i.type}</Link>
                      </h3>
                      <p className="meta-row">
                        <span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{i.location}</span>
                        <span><Users size={14} aria-hidden="true" /><strong>{i.peopleAffected.toLocaleString()}</strong> {i.peopleAffected === 1 ? 'person' : 'people'} affected</span>
                      </p>
                      <p className="incident-item__response"><Badge tone="info" className="badge--sm">{STATUS_TITLE[i.status]}</Badge><span>{i.resources.length ? `${i.resources.length} resource${i.resources.length === 1 ? '' : 's'}` : 'No resources listed'}</span></p>
                    </li>
                  );
                })}
              </ul>
            )}
            {shelter && (
              <div className="tm-post" aria-label="Shelter post">
                <p className="tm-post__title"><House size={16} aria-hidden="true" /> Shelter post: <strong>{shelter.name}</strong></p>
                <p className="meta-row"><span><MapPin size={14} aria-hidden="true" />{shelter.address}</span><span>{shelter.occupancy} of {shelter.capacity} places in use</span>
                  <Badge tone={shelter.open ? 'safe' : 'inactive'} className="badge--sm">{shelter.open ? 'Open' : 'Standby'}</Badge></p>
                {shelter.features.length > 0 && <p className="meta-row"><span>{shelter.features.join(' · ')}</span></p>}
              </div>
            )}
          </>
        )}
      </PanelBody>
    </Card>
  );
}
