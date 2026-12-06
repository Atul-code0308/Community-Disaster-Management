import { Link } from 'react-router-dom';
import { HeartHandshake } from 'lucide-react';
import { Card, EmptyState } from '@/components/ui';
import type { Volunteer } from '@/data/volunteerTypes';
import { skillAvailability } from '@/lib/coordinator';
import { SKILL_LABEL, summarizeVolunteers } from '@/lib/volunteerCore';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

interface Props { volunteers: Volunteer[]; loading?: boolean }

/** How many volunteers can be sent right now, how many are busy, and which skills are still free. Skills link to the filtered roster. */
export function VolunteersPanel({ volunteers, loading }: Props) {
  const s = summarizeVolunteers(volunteers);
  const skills = skillAvailability(volunteers);
  const cells = [
    { label: 'Available', value: s.available, tone: 'safe' }, { label: 'Assigned', value: s.assigned, tone: 'warning' },
    { label: 'On duty', value: s.onDuty, tone: 'info' }, { label: 'Offline', value: s.offline, tone: 'inactive' },
  ] as const;
  return (
    <Card title="Volunteer availability" actions={<ViewAll to="/volunteers" label="Open the volunteer roster" />}
      description={loading ? undefined : s.total ? `${s.available} of ${s.total} ready to deploy` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading volunteers…">
        {s.total === 0 ? (
          <EmptyState icon={<HeartHandshake size={26} />} title="No volunteers registered" description="Approved volunteers for this community will be listed here." />
        ) : (
          <>
            <ul className="vol-counts">
              {cells.map((c) => (
                <li key={c.label} className={`vol-counts__cell vol-counts__cell--${c.tone}`}>
                  <strong>{c.value}</strong><span>{c.label}</span>
                </li>
              ))}
            </ul>
            <h3 className="panel-sub">Available by skill</h3>
            <ul className="skill-list">
              {skills.map((k) => (
                <li key={k.skill}>
                  <Link className="skill-row" to={`/volunteers?q=${encodeURIComponent(SKILL_LABEL[k.skill])}`} aria-label={`${SKILL_LABEL[k.skill]}: ${k.available} of ${k.total} available. Open the roster filtered by this skill`}>
                    <span className="skill-row__name">{SKILL_LABEL[k.skill]}</span>
                    <span className="meter" aria-hidden="true"><span className={`meter__fill meter__fill--${k.available ? 'safe' : 'inactive'}`} style={{ width: `${Math.round((k.available / k.total) * 100)}%` }} /></span>
                    <span className="skill-row__n"><strong>{k.available}</strong>/{k.total}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </PanelBody>
    </Card>
  );
}
