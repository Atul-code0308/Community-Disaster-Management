import { CircleSlash, Layers, Send, TriangleAlert } from 'lucide-react';
import { StatCard } from '@/components/ui';
import type { summarizeResources } from '@/lib/resourceCore';

export function ResourceSummary({ s }: { s: ReturnType<typeof summarizeResources> }) {
  return (
    <section className="rm-summary" aria-label="Resource summary">
      <StatCard label="Resource lines" value={s.lines} icon={<Layers size={18} />} context={`${s.available} available`} />
      <StatCard label="Low stock" value={s.low} status={s.low > 0 ? 'warning' : 'neutral'} emphasis={s.low > 0 ? 'warning' : undefined} icon={<TriangleAlert size={18} />}
        context={s.low > 0 ? 'Need resupply soon' : 'Nothing running low'} />
      <StatCard label="Fully deployed" value={s.deployed} status="info" icon={<Send size={18} />} context="Nothing left to assign" />
      <StatCard label="Out of service" value={s.outOfService} status={s.outOfService > 0 ? 'inactive' : 'neutral'} icon={<CircleSlash size={18} />} context={s.reserved > 0 ? `${s.reserved} fully reserved` : 'None'} />
    </section>
  );
}
