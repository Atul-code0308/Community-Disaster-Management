import { useId, type ReactNode } from 'react';
import { ArrowRight, CircleCheck, Clock, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HAZARD_META, HELP_META, RESOURCE_META, STAGE_META } from '@/components/dashboard/meta';
import { ShelterStatusBadge } from '@/components/shelters/ShelterStatusBadge';
import { Badge, EmptyState, StatusBadge } from '@/components/ui';
import type { DashboardData } from '@/data/dashboardTypes';
import type { MessagePriority } from '@/data/commsTypes';
import type { Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { bySeverity, criticalIncidents, shelterAvailable, shelterState, stockLevel, type DashboardStats } from '@/lib/dashboard';
import { PRIORITY_META, convId, previewText, type ConversationView } from '@/lib/commsCore';
import { cn } from '@/lib/cn';
import { clockTime, relativeTime } from '@/lib/time';
import { teamState, type TeamState } from '@/lib/volunteerCore';

/** One numbered block of the Emergency overview. The number is the priority rank, so it is real information, not decoration. */
export function EmSection({ n, title, summary, to, linkLabel, className, children }: { n: number; title: string; summary: ReactNode; to?: string; linkLabel?: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={cn('em-sec', className)} aria-labelledby={id}>
      <header className="em-sec__head">
        <span className="em-sec__n" aria-hidden="true">{n}</span>
        <div className="em-sec__titles">
          <h2 id={id}><span className="sr-only">Priority {n}: </span>{title}</h2>
          <p className="em-sec__sum">{summary}</p>
        </div>
        {to && <Link to={to} className="btn btn--secondary btn--md em-sec__link">{linkLabel}<ArrowRight size={18} aria-hidden="true" /></Link>}
      </header>
      <div className="em-sec__body">{children}</div>
    </section>
  );
}

/* ───────────── 1. Critical alerts ───────────── */
const MAX_ALERTS = 3;
export function CriticalAlerts({ alerts, now }: { alerts: DashboardData['alerts']; now: number }) {
  const critical = alerts.filter((a) => a.severity === 'critical').sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
  const shown = critical.slice(0, MAX_ALERTS);
  const others = alerts.length - critical.length;
  const top = [...alerts].sort(bySeverity)[0];
  return (
    <EmSection n={1} title="Critical alerts" className="em-sec--alerts" to="/alerts" linkLabel="All alerts"
      summary={critical.length ? `${critical.length} critical · ${alerts.length} active in total` : `No critical alerts · ${alerts.length} active`}>
      {shown.length === 0 ? (
        <EmptyState icon={<CircleCheck size={26} aria-hidden="true" />} title="No critical alerts"
          description={top ? `Most severe active alert: ${top.title} (${top.severity}).` : 'Nothing is in effect for this community.'} />
      ) : (
        <ul className="em-alerts">
          {shown.map((a) => {
            const Hazard = HAZARD_META[a.category].icon;
            return (
              <li key={a.id} className="em-alert">
                <p className="em-alert__top"><StatusBadge status="critical" /><span className="chip"><Hazard size={16} aria-hidden="true" />{HAZARD_META[a.category].label}</span></p>
                <h3 className="em-alert__title">{a.title}</h3>
                <p className="em-alert__desc">{a.description}</p>
                <p className="meta-row">
                  <span><MapPin size={16} aria-hidden="true" /><span className="sr-only">Location: </span>{a.location}</span>
                  <span title={clockTime(a.issuedAt)}><Clock size={16} aria-hidden="true" /><span className="sr-only">Issued: </span>{relativeTime(a.issuedAt, now)}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {(critical.length > shown.length || others > 0) && (
        <p className="em-more">
          {critical.length > shown.length ? `+${critical.length - shown.length} more critical · ` : ''}{others > 0 ? `${others} lower-severity ${others === 1 ? 'alert' : 'alerts'} · ` : ''}<Link to="/alerts">see all alerts</Link>
        </p>
      )}
    </EmSection>
  );
}

/* ───────────── 2. People needing help ───────────── */
export function PeopleNeedingHelp({ data, stats }: { data: DashboardData; stats: DashboardStats }) {
  const groups = [...data.helpRequests].sort((a, b) => b.urgentRequests - a.urgentRequests || b.people - a.people);
  const requests = data.helpRequests.reduce((n, g) => n + g.requests, 0);
  const waiting = criticalIncidents(data.incidents).filter((i) => i.stage === 'reported' || i.stage === 'verified').slice(0, 3);
  return (
    <EmSection n={2} title="People needing help" to="/response-matrix" linkLabel="Response Matrix"
      summary={`${requests} open requests · ${stats.urgentRequests} urgent`}>
      <p className="em-big"><strong>{stats.people.toLocaleString('en-US')}</strong><span>people waiting for help</span></p>
      {groups.length === 0 ? (
        <EmptyState icon={<CircleCheck size={26} aria-hidden="true" />} title="No open help requests" description="Nobody is currently waiting for assistance." />
      ) : (
        <ul className="em-rows">
          {groups.map((g) => {
            const Icon = HELP_META[g.need].icon;
            return (
              <li key={g.need} className="em-row">
                <span className="em-row__icon"><Icon size={22} aria-hidden="true" /></span>
                <span className="em-row__label">{HELP_META[g.need].label}<small>{g.requests} {g.requests === 1 ? 'request' : 'requests'}</small></span>
                {g.urgentRequests > 0 && <StatusBadge status="critical" label={`${g.urgentRequests} urgent`} size="sm" />}
                <strong className="em-row__num">{g.people}<small>people</small></strong>
              </li>
            );
          })}
        </ul>
      )}
      {waiting.length > 0 && (
        <div className="em-subblock">
          <h3 className="em-subhead">Critical incidents waiting for a team ({stats.criticalAwaiting})</h3>
          <ul className="em-rows">
            {waiting.map((i) => (
              <li key={i.id} className="em-row em-row--stack">
                <span className="em-row__label"><span className="incident-item__id">{i.id}</span> {i.type}<small>{i.location} · {i.peopleAffected} {i.peopleAffected === 1 ? 'person' : 'people'}</small></span>
                <Badge tone={STAGE_META[i.stage].tone}>{STAGE_META[i.stage].label}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="em-actions"><Link to="/request-help" className="btn btn--primary btn--lg">Request help</Link><Link to="/report-incident" className="btn btn--secondary btn--lg">Report incident</Link></p>
    </EmSection>
  );
}

/* ───────────── 4. Response teams ───────────── */
const TEAM_STATE: Record<TeamState, { label: string; tone: 'info' | 'warning' | 'safe' }> = {
  on_duty: { label: 'ON DUTY', tone: 'info' }, assigned: { label: 'ASSIGNED', tone: 'warning' }, standby: { label: 'STANDBY', tone: 'safe' },
};
const TEAM_ORDER: Record<TeamState, number> = { on_duty: 0, assigned: 1, standby: 2 };

export function ResponseTeams({ teams, volunteers }: { teams: VolunteerTeam[]; volunteers: Volunteer[] }) {
  const rows = teams.map((t) => ({ team: t, state: teamState(t, volunteers.filter((v) => t.memberIds.includes(v.id))) })).sort((a, b) => TEAM_ORDER[a.state] - TEAM_ORDER[b.state] || a.team.name.localeCompare(b.team.name));
  const deployed = rows.filter((r) => r.state !== 'standby').length;
  const available = volunteers.filter((v) => v.status === 'available').length;
  const onDuty = volunteers.filter((v) => v.status === 'on_duty').length;
  const MAX = 6;
  return (
    <EmSection n={4} title="Response teams" to="/volunteers" linkLabel="Teams and volunteers" summary={`${deployed} of ${teams.length} teams deployed`}>
      <p className="em-big"><strong>{available}</strong><span>volunteers ready to send · {onDuty} on duty</span></p>
      {rows.length === 0 ? (
        <EmptyState title="No response teams" description="Create teams on the Volunteers page." />
      ) : (
        <ul className="em-rows">
          {rows.slice(0, MAX).map(({ team, state }) => (
            <li key={team.id} className="em-row em-row--stack">
              <span className="em-row__label">{team.name}<small>{team.assignment ? `${team.assignment.label}` : 'Not assigned'} · {team.memberIds.length} volunteers</small></span>
              <Badge tone={TEAM_STATE[state].tone}>{TEAM_STATE[state].label}</Badge>
            </li>
          ))}
        </ul>
      )}
      {rows.length > MAX && <p className="em-more">+{rows.length - MAX} more teams · <Link to="/volunteers">see all</Link></p>}
    </EmSection>
  );
}

/* ───────────── 5. Shelters ───────────── */
export function EmergencyShelters({ shelters, stats }: { shelters: DashboardData['shelters']; stats: DashboardStats }) {
  const order = { open: 0, near_capacity: 1, full: 2, standby: 3 } as const;
  const rows = [...shelters].sort((a, b) => order[shelterState(a)] - order[shelterState(b)] || shelterAvailable(b) - shelterAvailable(a));
  return (
    <EmSection n={5} title="Shelters" to="/shelters" linkLabel="All shelters" summary={`${stats.spaces} spaces free · ${stats.openShelters} of ${stats.totalShelters} open`}>
      <ul className="em-rows">
        {rows.map((s) => {
          const state = shelterState(s);
          const pct = s.capacity ? Math.min(100, Math.round((s.occupancy / s.capacity) * 100)) : 0;
          const tone = state === 'full' ? 'critical' : state === 'near_capacity' ? 'warning' : state === 'standby' ? 'inactive' : 'safe';
          return (
            <li key={s.id} className="em-row em-row--col">
              <div className="em-row__line">
                <span className="em-row__label">{s.name}<small>{s.address}</small></span>
                <ShelterStatusBadge shelter={s} size="sm" />
                <strong className="em-row__num">{shelterAvailable(s)}<small>free</small></strong>
              </div>
              <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={s.capacity} aria-valuenow={Math.min(s.occupancy, s.capacity)} aria-label={`${s.name} occupancy: ${s.occupancy} of ${s.capacity}`}>
                <span className={`meter__fill meter__fill--${tone}`} style={{ width: `${pct}%` }} />
              </div>
              <small className="em-row__foot">{s.occupancy} of {s.capacity} places used ({pct}%){state === 'standby' && s.standbyNote ? ` · ${s.standbyNote}` : ''}</small>
            </li>
          );
        })}
      </ul>
    </EmSection>
  );
}

/* ───────────── 6. Resources ───────────── */
export function EmergencyResources({ resources, stats }: { resources: DashboardData['resources']; stats: DashboardStats }) {
  const rank = { critical: 0, low: 1, ok: 2 } as const;
  const rows = [...resources].sort((a, b) => rank[stockLevel(a)] - rank[stockLevel(b)]);
  return (
    <EmSection n={6} title="Resources" to="/resources" linkLabel="All resources" summary={stats.lowResources.length ? `${stats.lowResources.length} low or critical` : 'Stock levels are healthy'}>
      <ul className="em-rows">
        {rows.map((r) => {
          const level = stockLevel(r);
          const Icon = RESOURCE_META[r.kind].icon;
          const pct = r.total ? Math.round((r.available / r.total) * 100) : 0;
          const tone = level === 'critical' ? 'critical' : level === 'low' ? 'warning' : 'safe';
          return (
            <li key={r.id} className="em-row em-row--col">
              <div className="em-row__line">
                <span className="em-row__icon"><Icon size={22} aria-hidden="true" /></span>
                <span className="em-row__label">{r.name}<small>{r.note ?? `${pct}% of stock available`}</small></span>
                <StatusBadge status={level === 'ok' ? 'safe' : level === 'low' ? 'warning' : 'critical'} label={level === 'ok' ? 'OK' : level === 'low' ? 'Low stock' : 'Critically low'} size="sm" />
              </div>
              <p className="em-row__qty"><strong>{r.available.toLocaleString('en-US')}</strong> of {r.total.toLocaleString('en-US')} {r.unit}</p>
              <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={r.total} aria-valuenow={r.available} aria-label={`${r.name}: ${r.available} of ${r.total} ${r.unit} available`}>
                <span className={`meter__fill meter__fill--${tone}`} style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </EmSection>
  );
}

/* ───────────── 7. Communications ───────────── */
const TONE: Record<MessagePriority, 'neutral' | 'info' | 'high' | 'critical'> = { normal: 'neutral', important: 'info', urgent: 'high', emergency: 'critical' };

export function EmergencyComms({ communityId, conversations, unread }: { communityId: string; conversations: ConversationView[]; unread: { total: number; emergencyCount: number } }) {
  const shown = conversations.filter((c) => c.count > 0).slice(0, 4);
  return (
    <EmSection n={7} title="Communications" to="/messages" linkLabel="Open messages"
      summary={unread.total ? `${unread.total} unread · ${unread.emergencyCount} emergency` : 'No unread messages'}>
      {shown.length === 0 ? (
        <EmptyState title="No messages yet" description="Broadcasts and team chats appear here." />
      ) : (
        <ul className="em-rows">
          {shown.map((c) => (
            <li key={c.id} className={cn('em-row em-row--stack', c.emergencyUnread && 'em-row--urgent')}>
              <span className="em-row__label">
                <Link to={`/messages?c=${encodeURIComponent(c.id)}`} className="em-link">{c.title}</Link>
                <small>{c.last ? previewText(c.last) : c.subtitle}</small>
              </span>
              {c.unread > 0 && c.unreadPriority && <Badge tone={TONE[c.unreadPriority]}>{c.unread} unread · {PRIORITY_META[c.unreadPriority].label}</Badge>}
            </li>
          ))}
        </ul>
      )}
      <p className="em-actions"><Link to={`/messages?c=${encodeURIComponent(convId.broadcast(communityId))}`} className="btn btn--primary btn--lg">Send a broadcast</Link></p>
    </EmSection>
  );
}
