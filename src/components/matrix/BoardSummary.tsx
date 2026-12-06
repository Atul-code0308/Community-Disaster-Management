import { CircleCheck, Layers, OctagonAlert, Siren, MapPin } from 'lucide-react';
import { StatCard } from '@/components/ui';
import type { summarize } from '@/lib/matrixCore';

/** Totals for the whole community (not affected by the board filters). Same rules as the Dashboard's numbers. */
export function BoardSummary({ summary }: { summary: ReturnType<typeof summarize> }) {
  return (
    <section className="mx-summary" aria-label="Board summary">
      <StatCard label="Total incidents" value={summary.total} icon={<Layers size={18} />} context={`${summary.total - summary.resolved} open`} />
      <StatCard label="Critical incidents" value={summary.critical} status={summary.critical > 0 ? 'critical' : 'neutral'} emphasis={summary.critical > 0 ? 'critical' : undefined}
        icon={<OctagonAlert size={18} />} context="Open, critical priority" />
      <StatCard label="Responding" value={summary.responding} status="info" icon={<Siren size={18} />} context="Teams dispatched" />
      <StatCard label="On site" value={summary.onSite} status="info" icon={<MapPin size={18} />}
        context={summary.assistance > 0 ? `+${summary.assistance} providing assistance` : 'Teams at the scene'} />
      <StatCard label="Resolved" value={summary.resolved} status="safe" icon={<CircleCheck size={18} />} context="Closed incidents" />
    </section>
  );
}
