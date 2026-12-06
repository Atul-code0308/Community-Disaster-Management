import { Search, X } from 'lucide-react';
import { Button, Select } from '@/components/ui';
import { HAZARD_META } from '@/components/dashboard/meta';
import { ALERT_SEVERITIES } from '@/data/alertTypes';
import { DEFAULT_FILTERS, LIFECYCLE_META, SEVERITY_META, TIME_FILTERS, hasActiveFilters, type AlertFilters as Filters, type TimeFilter } from '@/lib/alerts';

interface Props { filters: Filters; onChange: (f: Filters) => void; locations: string[]; categories: string[] }

export function AlertFilters({ filters, onChange, locations, categories }: Props) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...filters, [k]: v });
  const all = (label: string) => ({ value: 'all', label });
  return (
    <form className="alert-filters" role="search" aria-label="Filter alerts" onSubmit={(e) => e.preventDefault()}>
      <div className="alert-filters__search">
        <label htmlFor="alert-search" className="field__label">Search alerts</label>
        <div className="search">
          <Search size={18} className="search__icon" aria-hidden="true" />
          <input id="alert-search" type="search" className="search__input" placeholder="Search title, description, location or ID" value={filters.query} onChange={(e) => set('query', e.target.value)} />
        </div>
      </div>
      <div className="alert-filters__grid">
        <Select label="Severity" value={filters.severity} onChange={(e) => set('severity', e.target.value)}
          options={[all('All severities'), ...ALERT_SEVERITIES.map((s) => ({ value: s, label: SEVERITY_META[s].label }))]} />
        <Select label="Disaster type" value={filters.category} onChange={(e) => set('category', e.target.value)}
          options={[all('All types'), ...categories.map((c) => ({ value: c, label: HAZARD_META[c as keyof typeof HAZARD_META].label }))]} />
        <Select label="Location" value={filters.location} onChange={(e) => set('location', e.target.value)}
          options={[all('All locations'), ...locations.map((l) => ({ value: l, label: l }))]} />
        <Select label="Status" value={filters.status} onChange={(e) => set('status', e.target.value)}
          options={[all('All statuses'), ...Object.entries(LIFECYCLE_META).map(([value, m]) => ({ value, label: m.label }))]} />
        <Select label="Time" value={filters.time} onChange={(e) => set('time', e.target.value as TimeFilter)}
          options={TIME_FILTERS.map((t) => ({ value: t.value, label: t.label }))} />
      </div>
      {hasActiveFilters(filters) && (
        <div><Button size="sm" variant="ghost" leadingIcon={<X size={16} aria-hidden="true" />} onClick={() => onChange(DEFAULT_FILTERS)}>Clear all filters</Button></div>
      )}
    </form>
  );
}
