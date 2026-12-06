import { House, Users, DoorOpen, LifeBuoy } from 'lucide-react';
import { StatCard } from '@/components/ui';
import type { HelpRequestGroup } from '@/data/dashboardTypes';
import type { summarizeShelters } from '@/lib/shelterCore';

export function ShelterSummary({ s, need }: { s: ReturnType<typeof summarizeShelters>; need?: HelpRequestGroup }) {
  const short = need ? need.people > s.spaces : false;
  return (
    <section className="sm-summary" aria-label="Shelter summary">
      <StatCard label="Open shelters" value={`${s.open} of ${s.total}`} icon={<House size={18} />} status={s.open > 0 ? 'safe' : 'neutral'}
        context={s.full > 0 ? `${s.full} full · ${s.near} near capacity` : s.near > 0 ? `${s.near} near capacity` : 'All have room'} />
      <StatCard label="People sheltered" value={s.occupied.toLocaleString()} icon={<Users size={18} />} context={`of ${s.capacity.toLocaleString()} spaces in open shelters`} />
      <StatCard label="Spaces available" value={s.spaces.toLocaleString()} icon={<DoorOpen size={18} />} status={s.spaces === 0 && s.open > 0 ? 'critical' : 'safe'} emphasis={s.spaces === 0 && s.open > 0 ? 'critical' : undefined}
        context="Open shelters only" />
      <StatCard label="Need shelter" value={need ? need.people.toLocaleString() : 0} icon={<LifeBuoy size={18} />} status={short ? 'warning' : 'neutral'} emphasis={short ? 'warning' : undefined}
        context={need ? `${need.requests} requests${short ? ' · more than the spaces available' : ''}` : 'No open requests'} />
    </section>
  );
}
