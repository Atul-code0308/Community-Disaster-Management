import { BellRing, HandHelping, House, OctagonAlert, Package, ShieldCheck, Siren, Users } from 'lucide-react';
import { StatCard, StatusBadge } from '@/components/ui';
import type { DashboardStats as Stats } from '@/lib/dashboard';
import { HELP_META } from './meta';
import { goToPanel } from './PanelState';

interface Props {
  stats: Stats;
  /** Response teams that can be sent now / are out, from the team board (map data + Response Matrix). */
  teams: { available: number; deployed: number; total: number };
  /** Help requests no team has been assigned to yet, and how many of those are urgent. */
  unassigned: { count: number; urgent: number };
  /** Account applications waiting for a decision. */
  pendingVerifications: number;
  loading?: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Eight headline numbers. Everything comes from the same lists as the panels below, so they always match. */
export function DashboardStats({ stats: s, teams, unassigned, pendingVerifications, loading }: Props) {
  if (loading) {
    return (
      <section className="stat-grid" aria-label="Key figures" aria-busy="true">
        <span className="sr-only" role="status">Loading key figures…</span>
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="stat-card stat-card--loading" aria-hidden="true"><span className="skel__bar skel__bar--short" /><span className="skel__bar skel__bar--num" /><span className="skel__bar" /></div>)}
      </section>
    );
  }
  const lowCritical = s.lowResources.filter((r) => r.available / (r.total || 1) <= (r.critical ?? 0.15)).length;
  return (
    <section className="stat-grid" aria-label="Key figures">
      <StatCard className="stat--alerts" to="/alerts" label="Active alerts" value={s.activeAlerts}
        icon={<BellRing size={20} />} status={s.criticalAlerts ? 'critical' : s.activeAlerts ? 'info' : 'safe'}
        emphasis={s.criticalAlerts ? 'critical' : undefined}
        badge={s.criticalAlerts ? <StatusBadge size="sm" status="critical" label={`${s.criticalAlerts} critical`} /> : <StatusBadge size="sm" status={s.activeAlerts ? 'info' : 'safe'} label={s.activeAlerts ? 'None critical' : 'All clear'} />}
        context={s.topAlert ? `Most severe: ${s.topAlert.title}` : 'No alerts in effect'} />

      <StatCard className="stat--incidents" to="/response-matrix" label="Critical incidents" value={s.criticalIncidents}
        icon={<OctagonAlert size={20} />} status={s.criticalIncidents ? 'critical' : 'safe'}
        emphasis={s.criticalIncidents ? 'critical' : undefined}
        badge={s.criticalIncidents ? <StatusBadge size="sm" status="critical" label="Immediate action" /> : <StatusBadge size="sm" status="safe" label="None open" />}
        context={s.criticalIncidents ? (s.criticalAwaiting ? `${s.criticalAwaiting} still waiting for a team` : 'All have a team assigned') : `${plural(s.totalIncidents, 'incident')} logged today`} />

      <StatCard className="stat--people" onClick={() => goToPanel('panel-requests')} href="#panel-requests" label="People needing help" value={s.people}
        ariaLabel={`People needing help: ${s.people}. ${unassigned.count} requests have no team yet. Go to unassigned help requests`}
        icon={<HandHelping size={20} />} status={unassigned.urgent || s.urgentRequests ? 'high' : s.people ? 'warning' : 'safe'}
        emphasis={s.urgentRequests ? 'high' : undefined}
        badge={s.urgentRequests ? <StatusBadge size="sm" status="high" label={`${s.urgentRequests} urgent`} /> : <StatusBadge size="sm" status={s.people ? 'warning' : 'safe'} label={s.people ? 'None urgent' : 'No open requests'} />}
        context={unassigned.count ? `${plural(unassigned.count, 'request')} with no team${s.topNeed ? ` · top need: ${HELP_META[s.topNeed].label}` : ''}` : s.topNeed ? `Top need: ${HELP_META[s.topNeed].label}` : 'No open help requests'} />

      <StatCard className="stat--teams" to="/live-map" label="Response teams available" value={teams.available}
        icon={<Siren size={20} />} status={teams.available ? 'safe' : teams.total ? 'warning' : 'inactive'}
        badge={<StatusBadge size="sm" status={teams.available ? 'safe' : teams.total ? 'warning' : 'inactive'} label={teams.total ? (teams.available ? 'Ready to deploy' : 'None free') : 'No teams'} />}
        context={teams.total ? `${teams.deployed} deployed · ${teams.total} in total` : 'No teams registered'} />

      <StatCard className="stat--volunteers" to="/volunteers" label="Volunteers available" value={s.volunteers.available}
        icon={<Users size={20} />} status="safe"
        badge={<StatusBadge size="sm" status="safe" label="Ready to deploy" />}
        context={`${s.volunteers.deployed} deployed · ${s.volunteers.registered} registered`} />

      <StatCard className="stat--shelters" to="/shelters" label="Open shelters" value={s.openShelters}
        icon={<House size={20} />} status={s.openShelters === 0 ? 'inactive' : s.fullShelters ? 'warning' : 'safe'}
        badge={<StatusBadge size="sm" status={s.openShelters === 0 ? 'inactive' : s.fullShelters ? 'warning' : 'safe'} label={s.openShelters === 0 ? 'All on standby' : s.fullShelters ? `${s.fullShelters} full` : `of ${s.totalShelters} total`} />}
        context={s.openShelters ? `${s.spaces.toLocaleString()} spaces available` : `${plural(s.totalShelters, 'shelter')} ready to open`} />

      <StatCard className="stat--verify" onClick={() => goToPanel('panel-verification')} href="#panel-verification" label="Pending verifications" value={pendingVerifications}
        ariaLabel={`Pending verifications: ${pendingVerifications}. Go to account verification`}
        icon={<ShieldCheck size={20} />} status={pendingVerifications ? 'warning' : 'safe'}
        badge={<StatusBadge size="sm" status={pendingVerifications ? 'warning' : 'safe'} label={pendingVerifications ? 'Needs a decision' : 'None waiting'} />}
        context={pendingVerifications ? 'Accounts waiting for approval' : 'No applications to review'} />

      <StatCard className="stat--resources" to="/resources" label="Resources running low" value={s.lowResources.length}
        icon={<Package size={20} />} status={lowCritical ? 'critical' : s.lowResources.length ? 'warning' : 'safe'}
        emphasis={lowCritical ? 'critical' : undefined}
        badge={lowCritical ? <StatusBadge size="sm" status="critical" label={`${lowCritical} critically low`} /> : <StatusBadge size="sm" status={s.lowResources.length ? 'warning' : 'safe'} label={s.lowResources.length ? 'Low stock' : 'All adequate'} />}
        context={s.lowResources.length ? s.lowResources.slice(0, 2).map((r) => r.name).join(', ') + (s.lowResources.length > 2 ? '…' : '') : 'Stock levels are fine'} />
    </section>
  );
}
