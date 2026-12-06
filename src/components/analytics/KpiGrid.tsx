import { CircleCheck, HeartHandshake, ShieldCheck, Siren, Timer, Users } from 'lucide-react';
import { StatCard } from '@/components/ui';
import { change, fmtInt, fmtMinutes, type Change, type Kpis } from '@/lib/analyticsCore';

interface Props { kpis: Kpis; previous: Kpis | null; previousLabel: string }

/** Wording that keeps direction AND meaning in text ("12% faster"), so the arrow icon is never the only signal. */
function trend(c: Change | null, label: string, words: { up: string; down: string }): { direction: 'up' | 'down' | 'flat'; text: string } | undefined {
  if (!c) return undefined;
  if (c.direction === 'flat') return { direction: 'flat', text: `Unchanged vs ${label}` };
  return { direction: c.direction, text: `${Math.round(c.pct)}% ${c.direction === 'up' ? words.up : words.down} than ${label}` };
}

export function KpiGrid({ kpis, previous, previousLabel }: Props) {
  const slow = { up: 'slower', down: 'faster' };
  const more = { up: 'more', down: 'fewer' };
  const stat = (k: 'verify' | 'respond' | 'resolve') => `Median ${fmtMinutes(kpis[k].median)} · 90% within ${fmtMinutes(kpis[k].p90)}`;
  return (
    <div className="an-kpis">
      <StatCard label="Incidents" value={fmtInt(kpis.incidents)} icon={<Siren size={18} />} status="neutral"
        context={`${fmtInt(kpis.critical)} critical · ${fmtInt(kpis.open)} still open`} trend={trend(change(kpis.incidents, previous?.incidents ?? null), previousLabel, more)} />
      <StatCard label="Average verification time" value={fmtMinutes(kpis.verify.mean)} icon={<ShieldCheck size={18} />} status="info"
        context={stat('verify')} trend={trend(change(kpis.verify.mean, previous?.verify.mean ?? null, true), previousLabel, slow)} />
      <StatCard label="Average response time" value={fmtMinutes(kpis.respond.mean)} icon={<Timer size={18} />} status="high"
        context={stat('respond')} trend={trend(change(kpis.respond.mean, previous?.respond.mean ?? null, true), previousLabel, slow)} />
      <StatCard label="Average resolution time" value={fmtMinutes(kpis.resolve.mean)} icon={<CircleCheck size={18} />} status="safe"
        context={stat('resolve')} trend={trend(change(kpis.resolve.mean, previous?.resolve.mean ?? null, true), previousLabel, slow)} />
      <StatCard label="People assisted" value={fmtInt(kpis.assisted)} icon={<Users size={18} />} status="info"
        context={kpis.incidents ? `${(kpis.assisted / kpis.incidents).toFixed(1)} per incident` : undefined} trend={trend(change(kpis.assisted, previous?.assisted ?? null), previousLabel, more)} />
      <StatCard label="Volunteer deployments" value={fmtInt(kpis.volunteers)} icon={<HeartHandshake size={18} />} status="safe"
        context="Volunteer assignments to incidents" trend={trend(change(kpis.volunteers, previous?.volunteers ?? null), previousLabel, more)} />
    </div>
  );
}
