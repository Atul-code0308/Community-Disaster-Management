import { LiveShelters } from '@/components/logistics/LiveShelters';
import { incidentDemoMode } from '@/lib/incidentBackend';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { Button, EmergencyBanner, EmptyState, Input, Select } from '@/components/ui';
import { ShelterCard } from '@/components/shelters/ShelterCard';
import { ShelterDialog } from '@/components/shelters/ShelterDialog';
import { ShelterSummary } from '@/components/shelters/ShelterSummary';
import type { MapShelter } from '@/data/mapTypes';
import { SHELTER_CONTACTS } from '@/data/shelterData';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useShelters } from '@/hooks/useShelters';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import {
  byShelterStatus, DEFAULT_SHELTER_FILTERS, distinct, filterShelters, SHELTER_STATUS, SHELTER_STATUSES, shelterAvailable, summarizeShelters,
  type MedicalFilter, type ShelterFilters,
} from '@/lib/shelterCore';
import { useResponseStore } from '@/store/ResponseStore';

/**
 * Shelter Management — capacity, occupancy and status for every shelter in the community.
 * Same shelters (ids, capacity, occupancy) as the Dashboard and the Live Map; check-ins and opening/closing made here show there too.
 * Mock / in-memory: a reload resets it.
 */
function DemoSheltersPage() {
  const { community } = useCommunity();
  const store = useResponseStore();
  const { shelters, shelterNeed, dashboardShelters } = useShelters(community.id);

  const [filters, setFilters] = useState<ShelterFilters>(DEFAULT_SHELTER_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const narrow = useMediaQuery('(max-width: 699px)');
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 5000); }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { setOpenId(null); setFilters(DEFAULT_SHELTER_FILTERS); setToast(null); }, [community.id]);
  // Header search links here with ?q=…: start with that search applied.
  const [params] = useSearchParams();
  const q = params.get('q');
  useEffect(() => { if (q !== null) { setFilters((f) => ({ ...f, query: q })); setShowFilters(true); } }, [q]);

  const summary = useMemo(() => summarizeShelters(dashboardShelters), [dashboardShelters]);
  const visible = useMemo(() => filterShelters(shelters, filters).sort(byShelterStatus), [shelters, filters]);
  const accessOptions = useMemo(() => distinct(shelters, (s) => s.accessibility), [shelters]);
  const facilityOptions = useMemo(() => distinct(shelters, (s) => s.facilities), [shelters]);
  const filtered = JSON.stringify(filters) !== JSON.stringify(DEFAULT_SHELTER_FILTERS);
  const activeFilters = (Object.keys(DEFAULT_SHELTER_FILTERS) as (keyof ShelterFilters)[]).filter((k) => filters[k] !== DEFAULT_SHELTER_FILTERS[k]).length;
  const current = openId ? shelters.find((s) => s.id === openId) ?? null : null;
  const set = <K extends keyof ShelterFilters>(k: K, v: ShelterFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  const change = (s: MapShelter, delta: number) => store.setShelterOccupancy(s.id, s.occupancy + delta);
  const toggle = (s: MapShelter, open: boolean) => { store.setShelterOpen(s.id, open, s.name); say(`${s.name} ${open ? 'opened' : 'closed'}.`); };

  const noSpace = summary.open > 0 && summary.spaces === 0;
  const needMore = !!shelterNeed && shelterNeed.people > summary.spaces && !noSpace;

  return (
    <PageContainer width="wide" title="Shelters" description={`Capacity, occupancy and status of shelters in ${community.name}.`}>
      <div className="sm">
        <EmergencyBanner status="info" title="Demo data">
          Shelters and every change made here are simulated and kept only in this browser session. Nobody is actually admitted or turned away.
        </EmergencyBanner>

        {noSpace && <EmergencyBanner status="critical" title="No open shelter has space left">Open a standby shelter or direct people to a neighbouring community.</EmergencyBanner>}
        {needMore && (
          <EmergencyBanner status="warning" title={`${shelterNeed!.people} people need shelter but only ${summary.spaces} spaces are open`}>
            Consider opening a standby shelter.
            {' '}<Button size="sm" onClick={() => setFilters({ ...DEFAULT_SHELTER_FILTERS, status: 'closed' })}>Show closed shelters</Button>
          </EmergencyBanner>
        )}

        <ShelterSummary s={summary} need={shelterNeed} />

        <div className="sm-toolbar">
          {narrow && (
            <Button aria-expanded={showFilters} aria-controls="sm-fields" onClick={() => setShowFilters((v) => !v)}>
              {showFilters ? 'Hide filters' : 'Filters'}{activeFilters > 0 && ` (${activeFilters} active)`}
            </Button>
          )}
          {(!narrow || showFilters) && (
            <div className="sm-fields" id="sm-fields">
              <Input label="Search shelters" type="search" value={filters.query} onChange={(e) => set('query', e.target.value)} placeholder="Name, address or facility" />
              <Select label="Status" value={filters.status} onChange={(e) => set('status', e.target.value as ShelterFilters['status'])}
                options={[{ value: 'all', label: 'All statuses' }, ...SHELTER_STATUSES.map((s) => ({ value: s, label: SHELTER_STATUS[s].label }))]} />
              <Select label="Accessibility" value={filters.accessibility} onChange={(e) => set('accessibility', e.target.value)}
                options={[{ value: 'all', label: 'Any' }, ...accessOptions.map((a) => ({ value: a, label: a }))]} />
              <Select label="Medical support" value={filters.medical} onChange={(e) => set('medical', e.target.value as MedicalFilter)}
                options={[{ value: 'any', label: 'Any' }, { value: 'some', label: 'Basic or full medical' }, { value: 'full', label: 'Full medical only' }]} />
              <Select label="Facilities" value={filters.facility} onChange={(e) => set('facility', e.target.value)}
                options={[{ value: 'all', label: 'Any' }, ...facilityOptions.map((f) => ({ value: f, label: f }))]} />
              <label className="check sm-check"><input type="checkbox" checked={filters.hasSpace} onChange={(e) => set('hasSpace', e.target.checked)} /><span>Only shelters with space</span></label>
            </div>
          )}
          {filtered && <Button variant="ghost" onClick={() => setFilters(DEFAULT_SHELTER_FILTERS)}>Clear filters</Button>}
          <p className="mx-count" role="status" aria-live="polite">Showing {visible.length} of {shelters.length} shelters{visible.length > 0 && ` · ${visible.reduce((n, s) => n + shelterAvailable(s), 0).toLocaleString()} spaces available`}</p>
        </div>

        {visible.length === 0 ? (
          <EmptyState icon={<SearchX size={28} />} title="No shelters match" description="Try removing a filter."
            action={<Button variant="primary" onClick={() => setFilters(DEFAULT_SHELTER_FILTERS)}>Clear filters</Button>} />
        ) : (
          <>
            <h2 className="sr-only">Shelter list</h2>
            <ul className="sm-grid">
              {visible.map((s) => <ShelterCard key={s.id} s={s} contact={SHELTER_CONTACTS[s.id]} onManage={(x) => setOpenId(x.id)} />)}
            </ul>
          </>
        )}
      </div>

      <ShelterDialog shelter={current} onClose={() => setOpenId(null)} onChange={change} onToggleOpen={toggle} />
      <div className="mx-toast-region" role="status" aria-live="polite">{toast && <p className="mx-toast">{toast}</p>}</div>
    </PageContainer>
  );
}

export default function SheltersPage() {return incidentDemoMode?<DemoSheltersPage/>:<LiveShelters/>;}
