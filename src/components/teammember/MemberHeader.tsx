import { Clock, MapPin, RefreshCw, UserRound, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui';
import { VolunteerStatusBadge } from '@/components/volunteers/badges';
import type { EmergencyMode } from '@/data/dashboardTypes';
import type { TeamMemberView } from '@/hooks/useTeamMember';
import { cn } from '@/lib/cn';
import { MODE_META } from '@/lib/dashboard';
import { STATUS_META } from '@/lib/status';
import { clockTime, relativeTime } from '@/lib/time';
import { statusActions } from '@/lib/volunteerCore';
import { SourceTag } from './DataSource';

interface Props { view: TeamMemberView; mode: EmergencyMode; situation: string; now: number; onStatus: (a: 'start_duty' | 'go_offline' | 'go_online') => void }

const STATUS_BUTTON: Record<string, { label: string; primary?: boolean }> = {
  start_duty: { label: 'Start duty', primary: true }, go_offline: { label: 'Go offline' }, go_online: { label: 'Back online', primary: true },
};

/** "Where am I and how bad is it": the person, their team, their region and duty status, over the community status. */
export function MemberHeader({ view, mode, situation, now, onStatus }: Props) {
  const { ctx, community } = view;
  const meta = MODE_META[mode];
  const { icon: Icon } = STATUS_META[meta.status];
  if (!ctx) return null;
  const { volunteer, team } = ctx;
  const post = volunteer.assignment?.location ?? team?.assignment?.location ?? view.incidents[0]?.location;
  const buttons = statusActions(volunteer).filter((a): a is 'start_duty' | 'go_offline' | 'go_online' => a in STATUS_BUTTON);
  return (
    <section className={cn('status-hero', `status-hero--${meta.status}`)} aria-labelledby="tm-heading">
      <div className="status-hero__main">
        <p className="status-hero__eyebrow" id="tm-heading">Team member dashboard · community status</p>
        <p className="status-hero__status">
          <Icon size={36} aria-hidden="true" strokeWidth={2.4} /><span>{meta.headline}</span>
          {mode === 'emergency' && <span className="pulse-dot" aria-hidden="true" />}
        </p>
        <p className="status-hero__situation">{situation}</p>
      </div>
      <dl className="status-hero__meta tm-meta">
        <div><dt><UserRound size={16} aria-hidden="true" /> You</dt><dd>{volunteer.name}<span className="status-hero__sub"> · {team?.name ?? 'No team'}</span></dd></div>
        <div>
          <dt><MapPin size={16} aria-hidden="true" /> Assigned region</dt>
          <dd>{volunteer.location}<span className="status-hero__sub"> · {community.name} ({community.region})</span></dd>
          <dd className="tm-meta__post"><span className="status-hero__sub">Current post: </span>{post ?? 'none assigned'}</dd>
        </div>
        <div><dt><UsersRound size={16} aria-hidden="true" /> Duty status</dt><dd><VolunteerStatusBadge status={volunteer.status} /></dd></div>
        <div><dt><Clock size={16} aria-hidden="true" /> Last updated</dt><dd><time dateTime={view.lastUpdated.toISOString()}>{clockTime(view.lastUpdated, true)}</time><span className="status-hero__sub"> · {relativeTime(view.lastUpdated, now)}</span></dd></div>
      </dl>
      <div className="status-hero__tools tm-tools">
        <SourceTag />
        <div className="tm-tools__row">
          {buttons.map((a) => <Button key={a} size="sm" variant={STATUS_BUTTON[a].primary ? 'primary' : 'secondary'} onClick={() => onStatus(a)}>{STATUS_BUTTON[a].label}</Button>)}
          <Button size="sm" variant="secondary" onClick={view.refresh} disabled={view.refreshing} aria-busy={view.refreshing}
            leadingIcon={<RefreshCw size={16} aria-hidden="true" className={view.refreshing ? 'spin' : undefined} />}>{view.refreshing ? 'Refreshing…' : 'Refresh'}</Button>
        </div>
      </div>
    </section>
  );
}
