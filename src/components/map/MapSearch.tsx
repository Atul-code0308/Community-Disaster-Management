import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { MapDataset, MapFeature } from '@/data/mapTypes';
import { featureKey, featureName, featureSubtitle, searchFeatures } from '@/lib/mapFilters';
import { LAYER_META } from './mapMeta';

interface MapSearchProps { data: MapDataset; onPick: (f: MapFeature) => void }

/** Search incidents, shelters, facilities, teams, zones and roads by name, ID or street. ARIA combobox. */
export function MapSearch({ data, onPick }: MapSearchProps) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const uid = useId();
  const results = useMemo(() => searchFeatures(data, q), [data, q]);
  const showList = open && q.trim().length > 0;

  const pick = (f: MapFeature) => { onPick(f); setQ(''); setOpen(false); };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && showList && results[active]) { e.preventDefault(); pick(results[active]); }
    else if (e.key === 'Escape') { e.stopPropagation(); setQ(''); setOpen(false); }
  };

  return (
    <div className="mapsearch" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mapsearch__box" role="search">
        <Search size={18} className="mapsearch__icon" aria-hidden="true" />
        <input
          type="search" className="mapsearch__input" placeholder="Search map: incident ID, street, shelter…" aria-label="Search the map"
          role="combobox" aria-expanded={showList} aria-controls={`${uid}-list`} aria-autocomplete="list" aria-activedescendant={showList && results[active] ? `${uid}-${active}` : undefined}
          value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 120)} onKeyDown={onKey}
        />
        {q && <button type="button" className="mapsearch__clear" aria-label="Clear search" onMouseDown={(e) => e.preventDefault()} onClick={() => setQ('')}><X size={16} aria-hidden="true" /></button>}
      </div>
      {showList && (
        <ul id={`${uid}-list`} className="mapsearch__list" role="listbox" aria-label="Search results">
          {results.length === 0 && <li className="mapsearch__empty" role="presentation">No matches for “{q.trim()}”</li>}
          {results.map((f, i) => {
            const Icon = LAYER_META[f.kind].icon;
            return (
              <li key={featureKey(f)} id={`${uid}-${i}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : undefined}
                onMouseDown={(e) => e.preventDefault()} onClick={() => pick(f)} onMouseEnter={() => setActive(i)}>
                <Icon size={18} aria-hidden="true" />
                <span><strong>{featureName(f)}</strong><small>{LAYER_META[f.kind].label} · {featureSubtitle(f)}</small></span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
