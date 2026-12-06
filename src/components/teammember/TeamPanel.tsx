import { Link } from 'react-router-dom';
import { Package, Siren, Users } from 'lucide-react';
import { Badge, Card, EmptyState, StatusBadge } from '@/components/ui';
import { PanelBody } from '@/components/dashboard/PanelState';
import { SkillTag, VolunteerStatusBadge } from '@/components/volunteers/badges';
import type { MapTeam, TeamType } from '@/data/mapTypes';
import type { TeamMemberView } from '@/hooks/useTeamMember';
import { RESOURCE_STATE_LABEL } from '@/lib/teamMember';
import { SourceTag } from './DataSource';
import { incidentLink } from './IncidentsPanel';

const TYPE_LABEL: Record<TeamType, string> = { rescue: 'Rescue', medical: 'Medical', hazmat: 'Hazmat', public_works: 'Public works', volunteer: 'Volunteer' };
const MAP_STATUS: Record<MapTeam['status'], string> = { responding: 'Responding', on_site: 'On site', staging: 'Staging' };

/** My team, the other teams on my incidents, and the resources assigned to or still needed by those incidents. */
export function TeamResourcesPanel({ view, loading }: { view: TeamMemberView; loading?: boolean }) {
  const { ctx, ownMapTeam, partners, resources, teamMates } = view;
  const mates = teamMates;
  return (
    <Card id="tm-team" tabIndex={-1} className="panel-focus" title="My team and resources" actions={<SourceTag />} flush
      description={loading ? undefined : ctx?.team ? `${ctx.team.name}${ctx.team.focus ? ` · ${ctx.team.focus}` : ''}` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading your team…">
        {!ctx?.team ? (
          <EmptyState icon={<Users size={26} />} title="You are not on a response team" description="The coordinator adds you to a team. Until then you will not have incidents or resources here." />
        ) : (
          <div className="tm-team">
            <section aria-labelledby="tm-team-h">
              <h3 id="tm-team-h" className="tm-sub"><Users size={16} aria-hidden="true" /> Team members ({mates.length})
                {ownMapTeam && <Badge tone="info" className="badge--sm">{MAP_STATUS[ownMapTeam.status]}</Badge>}</h3>
              <ul className="tm-list">
                {mates.map((v) => (
                  <li key={v.id} className="tm-list__row">
                    <span className="tm-list__name">{v.name}{v.id === ctx.volunteer.id ? ' (you)' : ''}{v.id === ctx.team?.leaderId ? ' · lead' : ''}</span>
                    <SkillTag skill={v.skills[0]} />
                    <VolunteerStatusBadge status={v.status} size="sm" />
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="tm-partner-h">
              <h3 id="tm-partner-h" className="tm-sub"><Siren size={16} aria-hidden="true" /> Other teams on my incidents ({partners.length})</h3>
              {partners.length === 0 ? <p className="tm-empty">No other team is working on your incidents.</p> : (
                <ul className="tm-list">
                  {partners.map((t) => (
                    <li key={t.id} className="tm-list__row">
                      <span className="tm-list__name">{t.name}</span><span className="chip">{TYPE_LABEL[t.teamType]}</span>
                      <Badge tone="info" className="badge--sm">{MAP_STATUS[t.status]}</Badge>
                      {t.assignedIncidentId && <Link className="tm-list__link" to={incidentLink(t.assignedIncidentId)}>{t.assignedIncidentId}</Link>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="tm-res-h">
              <h3 id="tm-res-h" className="tm-sub"><Package size={16} aria-hidden="true" /> Resources on my incidents ({resources.length})</h3>
              {resources.length === 0 ? <p className="tm-empty">No resources are listed on your incidents yet. Ask the coordinator if you need something.</p> : (
                <ul className="tm-list">
                  {resources.map(({ incidentId, resource: r }) => {
                    const s = RESOURCE_STATE_LABEL[r.state];
                    return (
                      <li key={`${incidentId}-${r.id}`} className="tm-list__row">
                        <span className="tm-list__name">{r.name}{r.quantity > 1 ? ` × ${r.quantity}` : ''}</span>
                        <StatusBadge status={s.tone} label={s.label} size="sm" />
                        <Link className="tm-list__link" to={incidentLink(incidentId)}>{incidentId}</Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </PanelBody>
    </Card>
  );
}
