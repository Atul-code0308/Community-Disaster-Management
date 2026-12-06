import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useGlobalSearch } from '@/hooks/useGlobalSearch';
import { useCommunity } from './CommunityContext';

/** Global search across alerts, incidents, shelters, resources and volunteers. Results are links; Esc or a click outside closes them. */
export function SearchBox() {
  const { community } = useCommunity();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLFormElement>(null);
  const panelId = useId();
  const { groups, count } = useGlobalSearch(community.id, q);
  const searching = q.trim().length >= 2;
  const showPanel = open && searching;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  useEffect(() => { setQ(''); setOpen(false); }, [community.id]);

  const submit = (e: FormEvent) => { e.preventDefault(); if (searching) setOpen(true); };
  const done = () => { setOpen(false); setQ(''); };

  return (
    <form ref={wrap} className="search" role="search" onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); } }}>
      <label htmlFor="global-search" className="sr-only">Search alerts, incidents, shelters, resources and volunteers</label>
      <Search size={18} className="search__icon" aria-hidden="true" />
      <input id="global-search" type="search" className="search__input" placeholder="Search alerts, incidents, shelters…" autoComplete="off" value={q}
        aria-controls={showPanel ? panelId : undefined} aria-expanded={showPanel} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      {q && <button type="button" className="search__clear" aria-label="Clear search" onClick={() => { setQ(''); document.getElementById('global-search')?.focus(); }}><X size={16} aria-hidden="true" /></button>}
      <p className="sr-only" role="status" aria-live="polite">{searching ? (count === 0 ? 'No results' : `${count} ${count === 1 ? 'result' : 'results'}`) : ''}</p>
      {showPanel && (
        <div id={panelId} className="search-results" role="region" aria-label="Search results">
          {groups.length === 0 ? (
            <p className="search-results__empty">No results for “{q.trim()}”. Try an ID, a street, a shelter or a volunteer name.</p>
          ) : groups.map((g) => (
            <section key={g.name} className="search-results__group" aria-label={g.name}>
              <h2 className="search-results__title">{g.name} <span>{g.total}</span></h2>
              <ul>
                {g.results.map((r) => (
                  <li key={r.id}><Link to={r.to} className="search-results__item" onClick={done}><span className="search-results__name">{r.title}</span><span className="search-results__detail">{r.detail}</span></Link></li>
                ))}
              </ul>
              {g.total > g.results.length && <p className="search-results__more">and {g.total - g.results.length} more in {g.name}. Open the first result to filter the page.</p>}
            </section>
          ))}
          <p className="search-results__foot">Demo data only</p>
        </div>
      )}
    </form>
  );
}
