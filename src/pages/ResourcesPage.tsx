import { LiveResources } from '@/components/logistics/LiveResources';
import { incidentDemoMode } from '@/lib/incidentBackend';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { Button, EmergencyBanner, EmptyState, Input, Select } from '@/components/ui';
import { CategoryOverview } from '@/components/resources/CategoryOverview';
import { ResourceCard } from '@/components/resources/ResourceCard';
import { ResourceDialog } from '@/components/resources/ResourceDialog';
import { ResourceSummary } from '@/components/resources/ResourceSummary';
import { RESOURCE_CATEGORIES, type ResourceStatus } from '@/data/resourceTypes';
import { getInventory } from '@/data/resourceData';
import { useMatrix } from '@/hooks/useMatrix';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { byPriorityThenAge } from '@/lib/matrixCore';
import {
  byAttention, CATEGORY_LABEL, DEFAULT_RESOURCE_FILTERS, filterResources, fmtQty, RESOURCE_STATUSES, resolveAll, STATUS_LABEL, summarizeResources,
  type ResourceFilters,
} from '@/lib/resourceCore';
import { useResponseStore } from '@/store/ResponseStore';

/**
 * Resource Management — inventory lines per community with utilization, low-stock warnings and assignment to incidents.
 * Inventory (`data/resourceData.ts`) feeds the Dashboard's "Critical resources" totals; assignments also show on the incident
 * in the Response Matrix. Mock / in-memory: a reload resets it.
 */
function DemoResourcesPage() {
  const { community } = useCommunity();
  const store = useResponseStore();
  const { incidents } = useMatrix(community.id);

  const inventory = useMemo(() => resolveAll(getInventory(community.id), store.resourceAdjust, store.allocations), [community.id, store.resourceAdjust, store.allocations]);
  const summary = useMemo(() => summarizeResources(inventory), [inventory]);
  const low = useMemo(() => inventory.filter((r) => r.status === 'low_stock'), [inventory]);
  const openIncidents = useMemo(() => incidents.filter((i) => i.status !== 'resolved').sort(byPriorityThenAge), [incidents]);

  const [filters, setFilters] = useState<ResourceFilters>(DEFAULT_RESOURCE_FILTERS);
  const [dialog, setDialog] = useState<{ id: string; focus: 'assign' | 'stock' } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 5000); }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { setDialog(null); setFilters(DEFAULT_RESOURCE_FILTERS); setToast(null); }, [community.id]);
  // Header search links here with ?q=…: start with that search applied.
  const [params] = useSearchParams();
  const q = params.get('q');
  useEffect(() => { if (q !== null) setFilters((f) => ({ ...f, query: q })); }, [q]);

  const visible = useMemo(() => filterResources(inventory, filters), [inventory, filters]);
  const filtered = filters.query.trim() !== '' || filters.category !== 'all' || filters.status !== 'all';
  const current = dialog ? inventory.find((r) => r.id === dialog.id) ?? null : null;
  const showingLow = filters.status === 'low_stock';

  const lowNames = low.slice(0, 3).map((r) => r.name).join(', ') + (low.length > 3 ? ` and ${low.length - 3} more` : '');

  return (
    <PageContainer width="wide" title="Resources" description={`Stock, deployment and low-stock warnings for ${community.name}.`}>
      <div className="rm">
        <EmergencyBanner status="info" title="Demo data">
          Inventory and every change made here are simulated and kept only in this browser session. Nothing is ordered or dispatched.
        </EmergencyBanner>

        <ResourceSummary s={summary} />

        {low.length > 0 && (
          <EmergencyBanner status="warning" title={`${low.length} ${low.length === 1 ? 'resource is' : 'resources are'} low on stock`}
            action={<Button size="md" onClick={() => setFilters((f) => ({ ...f, status: showingLow ? 'all' : 'low_stock', category: 'all' }))}>{showingLow ? 'Show all' : 'Show low stock'}</Button>}>
            {lowNames}.
          </EmergencyBanner>
        )}

        <CategoryOverview list={inventory} active={filters.category} onPick={(category) => setFilters((f) => ({ ...f, category }))} />

        <div className="rm-toolbar">
          <Input label="Search resources" type="search" value={filters.query} onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))} placeholder="Name, location or category" />
          <Select label="Category" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value as ResourceFilters['category'] }))}
            options={[{ value: 'all', label: 'All categories' }, ...RESOURCE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]} />
          <Select label="Status" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as ResourceStatus | 'all' }))}
            options={[{ value: 'all', label: 'All statuses' }, ...RESOURCE_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]} />
          {filtered && <Button variant="ghost" onClick={() => setFilters(DEFAULT_RESOURCE_FILTERS)}>Clear filters</Button>}
          <p className="mx-count" role="status" aria-live="polite">Showing {visible.length} of {inventory.length} resource lines</p>
        </div>

        {visible.length === 0 ? (
          <EmptyState icon={<SearchX size={28} />} title="No resources match" description="Try a different search, category or status."
            action={<Button variant="primary" onClick={() => setFilters(DEFAULT_RESOURCE_FILTERS)}>Clear filters</Button>} />
        ) : (
          RESOURCE_CATEGORIES.map((c) => {
            const rows = visible.filter((r) => r.category === c).sort(byAttention);
            if (rows.length === 0) return null;
            return (
              <section key={c} aria-labelledby={`rm-sec-${c}`} className="rm-section">
                <h2 id={`rm-sec-${c}`} className="rm-section__title">{CATEGORY_LABEL[c]} <span>{rows.length}</span></h2>
                <ul className="rm-grid">
                  {rows.map((r) => <ResourceCard key={r.id} r={r} onAssign={(x) => setDialog({ id: x.id, focus: 'assign' })} onManage={(x) => setDialog({ id: x.id, focus: 'stock' })} />)}
                </ul>
              </section>
            );
          })
        )}
      </div>

      <ResourceDialog resource={current} incidents={openIncidents} focus={dialog?.focus ?? 'assign'} onClose={() => setDialog(null)}
        onAssign={(r, incidentId, q) => { store.allocateResource(r, incidentId, q); say(`${fmtQty(q, r.unit)} of ${r.name} assigned to ${incidentId}.`); }}
        onRelease={(id) => store.releaseAllocation(id)}
        onAdjust={(r, n) => store.adjustResource(r.id, n)} />

      <div className="mx-toast-region" role="status" aria-live="polite">{toast && <p className="mx-toast">{toast}</p>}</div>
    </PageContainer>
  );
}

export default function ResourcesPage() {return incidentDemoMode?<DemoResourcesPage/>:<LiveResources/>;}
