import type { ResourceView } from '@/data/resourceTypes';
import { barSegments, fmtQty } from '@/lib/resourceCore';

/**
 * Stacked bar of everything held: deployed | reserved | out of service | remaining.
 * Each part is also written out in the legend, so the bar is a summary, never the only source of the numbers.
 */
export function UtilizationBar({ r, large }: { r: ResourceView; large?: boolean }) {
  const seg = barSegments(r);
  const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
  const parts = [
    { key: 'deployed', label: 'Deployed', value: r.deployedTotal, share: seg.deployed, always: true },
    { key: 'reserved', label: 'Reserved', value: r.reserved, share: seg.reserved },
    { key: 'oos', label: 'Out of service', value: r.outOfService, share: seg.outOfService },
    { key: 'remaining', label: 'Remaining', value: r.remaining, share: seg.remaining, always: true },
  ];
  return (
    <div className="util">
      <div className={large ? 'util__bar util__bar--lg' : 'util__bar'} role="img"
        aria-label={`${r.name}: ${parts.map((p) => `${p.label.toLowerCase()} ${fmtQty(p.value, r.unit)}`).join(', ')}, of ${fmtQty(r.quantity, r.unit)} held`}>
        {parts.map((p) => p.share > 0 && <span key={p.key} className={`util__seg util__seg--${p.key}`} style={{ width: pct(p.share) }} />)}
      </div>
      <ul className="util__legend" aria-hidden="true">
        {parts.filter((p) => p.always || p.value > 0).map((p) => <li key={p.key}><i className={`util__key util__key--${p.key}`} />{p.label} <strong>{fmtQty(p.value, r.unit)}</strong></li>)}
      </ul>
    </div>
  );
}
