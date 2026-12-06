import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Siren, Users } from 'lucide-react';
import { Button, Card, EmptyState, StatusBadge } from '@/components/ui';
import type { TeamType } from '@/data/mapTypes';
import { teamBoardCounts, type TeamRow } from '@/lib/coordinator';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

const MAX = 6;
const TYPE_LABEL: Record<TeamType, string> = { rescue: 'Rescue', medical: 'Medical', hazmat: 'Hazmat', public_works: 'Public works', volunteer: 'Volunteer' };

interface Props { board: TeamRow[]; loading?: boolean; onDeploy: (teamName: string) => void }

/** Response teams, free ones first: who can be sent now and where the others are. */
export function TeamsPanel({ board, loading, onDeploy }: Props) {
  const [all, setAll] = useState(false);
  const { available, deployed, total } = teamBoardCounts(board);
  const shown = all ? board : board.slice(0, MAX);
  const hidden = board.length - shown.length;
  return (
    <Card title="Rescue teams" flush actions={<ViewAll to="/live-map" label="See the teams on the Live Map">Live Map</ViewAll>}
      description={loading ? undefined : total ? `${available} available · ${deployed} deployed · ${total} teams` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading teams…">
        {board.length === 0 ? (
          <EmptyState icon={<Siren size={26} />} title="No response teams" description="No response teams are registered for this community yet." />
        ) : (
          <ul className="team-list">
            {shown.map(({ team, availability, incidentIds, where }) => (
              <li key={team.id} className={`team-item team-item--${availability}`}>
                <div className="team-item__main">
                  <p className="team-item__name">{team.name}</p>
                  <p className="team-item__sub">
                    <span className="chip">{TYPE_LABEL[team.teamType]}</span>
                    <span><Users size={14} aria-hidden="true" /> {team.members}</span>
                    <span className="team-item__where">{where}</span>
                  </p>
                </div>
                <StatusBadge size="sm" status={availability === 'available' ? 'safe' : 'info'} label={availability === 'available' ? 'Available' : 'Deployed'} />
                <div className="row-actions">
                  <Button size="sm" variant={availability === 'available' ? 'primary' : 'secondary'} onClick={() => onDeploy(team.name)}
                    aria-label={`${availability === 'available' ? 'Deploy' : 'Assign'} ${team.name} to an incident`}>{availability === 'available' ? 'Deploy' : 'Assign'}</Button>
                  {incidentIds.slice(0, 1).map((id) => (
                    <Link key={id} className="btn btn--ghost btn--sm" to={`/response-matrix?incident=${encodeURIComponent(id)}`} aria-label={`Open ${id}, where ${team.name} is assigned`}>{id}</Link>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
        {(hidden > 0 || all) && board.length > MAX && (
          <p className="more-note"><button type="button" className="linkish" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show ${hidden} more teams`}</button></p>
        )}
      </PanelBody>
    </Card>
  );
}
