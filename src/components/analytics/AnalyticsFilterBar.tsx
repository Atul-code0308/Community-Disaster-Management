import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { HAZARD_META } from '@/components/dashboard/meta';
import { Button, Input, Segmented, Select } from '@/components/ui';
import { DISASTER_TYPES, ANALYTICS_SEVERITIES, type AnalyticsArea } from '@/data/analyticsTypes';
import { COMMUNITIES } from '@/layout/CommunityContext';
import { RANGE_LABEL, SEVERITY_LABEL, toDateInput, type AnalyticsFilters, type RangePreset } from '@/lib/analyticsCore';

interface Props {
  filters: AnalyticsFilters;
  onChange: (patch: Partial<AnalyticsFilters>) => void;
  onReset: () => void;
  areas: AnalyticsArea[];
  /** Number of filters that differ from the defaults. */
  activeCount: number;
  error?: string;
  bounds: { first: number; last: number };
  /** One-line description of what is on screen, e.g. "312 incidents · Riverside District". */
  summary: string;
}

const RANGE_OPTIONS = (['7d', '30d', '90d', 'custom'] as RangePreset[]).map((value) => ({ value, label: value === 'custom' ? 'Custom' : RANGE_LABEL[value].replace('Last ', '') }));

/** Date range, disaster type, location (+ area) and severity. On phones the controls sit behind a Filters button. */
export function AnalyticsFilterBar({ filters, onChange, onReset, areas, activeCount, error, bounds, summary }: Props) {
  const [open, setOpen] = useState(false);
  const communityAreas = filters.location === 'all' ? [] : areas.filter((a) => a.communityId === filters.location);
  return (
    <section className="an-filters" aria-label="Analytics filters">
      <div className="an-filters__bar">
        <p className="an-filters__summary" role="status" aria-live="polite">{summary}</p>
        <div className="an-filters__bar-actions">
          <Button size="sm" variant="secondary" className="an-filters__toggle" aria-expanded={open} aria-controls="an-filter-fields" onClick={() => setOpen((v) => !v)}
            trailingIcon={<ChevronDown size={16} aria-hidden="true" className={open ? 'flip' : undefined} />}>
            Filters{activeCount > 0 ? ` (${activeCount})` : ''}
          </Button>
          {activeCount > 0 && <Button size="sm" variant="ghost" onClick={onReset}>Reset filters</Button>}
        </div>
      </div>

      <div id="an-filter-fields" className={`an-filters__fields${open ? ' is-open' : ''}`}>
        <Segmented label="Date range" value={filters.range} options={RANGE_OPTIONS} onChange={(range) => onChange({ range, ...(range === 'custom' && !filters.from ? { from: toDateInput(bounds.last - 13 * 86_400_000), to: toDateInput(bounds.last) } : {}) })} />
        {filters.range === 'custom' && (
          <div className="an-filters__dates">
            <Input type="date" label="From" value={filters.from} min={toDateInput(bounds.first)} max={toDateInput(bounds.last)} onChange={(e) => onChange({ from: e.target.value })} />
            <Input type="date" label="To" value={filters.to} min={toDateInput(bounds.first)} max={toDateInput(bounds.last)} onChange={(e) => onChange({ to: e.target.value })} />
          </div>
        )}
        <Select label="Disaster type" value={filters.disaster} onChange={(e) => onChange({ disaster: e.target.value as AnalyticsFilters['disaster'] })}
          options={[{ value: 'all', label: 'All disaster types' }, ...DISASTER_TYPES.map((d) => ({ value: d, label: HAZARD_META[d].label }))]} />
        <Select label="Location" value={filters.location} onChange={(e) => onChange({ location: e.target.value, area: 'all' })}
          options={[{ value: 'all', label: 'All communities' }, ...COMMUNITIES.map((c) => ({ value: c.id, label: c.name }))]} />
        <Select label="Area" value={filters.area} disabled={filters.location === 'all'} hint={filters.location === 'all' ? 'Choose a community first' : undefined}
          onChange={(e) => onChange({ area: e.target.value })} options={[{ value: 'all', label: 'All areas' }, ...communityAreas.map((a) => ({ value: a.id, label: a.name }))]} />
        <Select label="Severity" value={filters.severity} onChange={(e) => onChange({ severity: e.target.value as AnalyticsFilters['severity'] })}
          options={[{ value: 'all', label: 'All severities' }, ...ANALYTICS_SEVERITIES.map((s) => ({ value: s, label: SEVERITY_LABEL[s] }))]} />
      </div>
      {error && <p className="an-filters__error" role="alert">{error} Showing the last 30 days instead.</p>}
    </section>
  );
}
