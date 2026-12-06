import type { DashboardShelter } from '@/data/dashboardTypes';
import { occupancyPct, SHELTER_STATUS, shelterStatus } from '@/lib/shelterCore';

/** Occupancy meter. The tick marks 85%, where a shelter counts as near capacity. */
export function OccupancyBar({ shelter: s, large }: { shelter: DashboardShelter; large?: boolean }) {
  const pct = occupancyPct(s);
  const tone = SHELTER_STATUS[shelterStatus(s)].tone;
  return (
    <div className="occ">
      <div className={large ? 'meter meter--lg occ__meter' : 'meter occ__meter'} role="meter" aria-valuemin={0} aria-valuemax={s.capacity} aria-valuenow={Math.min(s.occupancy, s.capacity)}
        aria-label={`${s.name} occupancy: ${s.occupancy} of ${s.capacity} (${pct}%)`}>
        <span className={`meter__fill meter__fill--${tone}`} style={{ width: `${pct}%` }} />
        <span className="occ__tick" aria-hidden="true" />
      </div>
      <p className="occ__text"><strong>{pct}%</strong> occupied</p>
    </div>
  );
}
