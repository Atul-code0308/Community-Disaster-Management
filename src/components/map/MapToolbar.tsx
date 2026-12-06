import { ChevronDown } from 'lucide-react';
import type { MapFilter, SeverityFilter } from '@/data/mapTypes';
import { cn } from '@/lib/cn';
import { FILTER_META, FILTER_ORDER } from './mapMeta';

interface MapToolbarProps {
  filter: MapFilter; onFilter: (f: MapFilter) => void;
  severity: SeverityFilter; onSeverity: (s: SeverityFilter) => void;
  counts: Record<MapFilter, number>;
  shown: number;
}

const SEVERITIES: { value: SeverityFilter; label: string }[] = [
  { value: 'all', label: 'All severities' }, { value: 'critical', label: 'Critical' }, { value: 'high', label: 'High' }, { value: 'warning', label: 'Warning' }, { value: 'info', label: 'Information' },
];

/** Filter chips (what to show) + severity filter. Chips are a single-choice group with live counts. */
export function MapToolbar({ filter, onFilter, severity, onSeverity, counts, shown }: MapToolbarProps) {
  return (
    <div className="mapbar">
      <div className="mapbar__chips" role="group" aria-label="Map filter">
        {FILTER_ORDER.map((f) => (
          <button key={f} type="button" className={cn('chip-btn', filter === f && 'is-active')} aria-pressed={filter === f} title={FILTER_META[f].hint} onClick={() => onFilter(f)}>
            {FILTER_META[f].label}<span className="chip-btn__count">{counts[f]}</span>
          </button>
        ))}
      </div>
      <div className="mapbar__right">
        <label className="mapbar__sev">
          <span>Severity</span>
          <span className="select-wrap">
            <select className="control control--select" value={severity} onChange={(e) => onSeverity(e.target.value as SeverityFilter)} aria-describedby="sev-hint">
              {SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <ChevronDown className="select-wrap__icon" size={16} aria-hidden="true" />
          </span>
        </label>
        <p id="sev-hint" className="sr-only">Severity applies to incidents, hazard zones and blocked roads. Shelters, teams and facilities are always shown.</p>
        <p className="mapbar__count" role="status" aria-live="polite">{shown} on map</p>
      </div>
    </div>
  );
}
