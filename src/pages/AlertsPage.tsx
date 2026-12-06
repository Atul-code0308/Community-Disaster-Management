import {incidentDemoMode} from '@/lib/incidentBackend';
import LiveAlerts from '@/components/alerts/LiveAlerts';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BellRing, CircleCheck, CircleHelp, OctagonAlert, Plus, SearchX, ShieldCheck } from 'lucide-react';
import { Button, Card, EmergencyBanner, EmptyState, Modal, StatCard } from '@/components/ui';
import { AlertCard } from '@/components/alerts/AlertCard';
import { AlertFilters } from '@/components/alerts/AlertFilters';
import { AlertPreview } from '@/components/alerts/AlertPreview';
import { CreateAlertModal } from '@/components/alerts/CreateAlertModal';
import { HAZARD_META } from '@/components/dashboard/meta';
import type { CommunityAlert } from '@/data/alertTypes';
import { DEFAULT_FILTERS, effectiveStatus, filterAlerts, hasActiveFilters, type AlertFilters as Filters } from '@/lib/alerts';
import { useNow } from '@/hooks/useNow';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { useResponseStore } from '@/store/ResponseStore';

function DemoAlertsPage() {
  const { community } = useCommunity();
  const { alerts, publishAlert } = useResponseStore();
  const now = useNow(30_000);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<CommunityAlert | null>(null);
  // Header search links here with ?q=…: start with that search applied.
  const [params] = useSearchParams();
  const q = params.get('q');
  useEffect(() => { if (q !== null) setFilters((f) => ({ ...f, query: q })); }, [q]);
  const [published, setPublished] = useState<CommunityAlert | null>(null);

  const visible = useMemo(() => filterAlerts(alerts, filters, now, (c) => HAZARD_META[c as keyof typeof HAZARD_META]?.label ?? c), [alerts, filters, now]);
  const locations = useMemo(() => [...new Set(alerts.map((a) => a.location))].sort(), [alerts]);
  const categories = useMemo(() => [...new Set(alerts.map((a) => a.category))].sort(), [alerts]);

  const live = alerts.filter((a) => effectiveStatus(a, now) !== 'expired');
  const count = (f: (a: CommunityAlert) => boolean) => live.filter(f).length;

  return (
    <PageContainer title="Alert Center" description={`Official alerts, community reports and unverified reports for ${community.name}.`}
      actions={<Button variant="danger" size="lg" leadingIcon={<Plus size={20} aria-hidden="true" />} onClick={() => setCreating(true)}>CREATE EMERGENCY ALERT</Button>}>
      <div className="stack">
        <EmergencyBanner status="info" title="Demo data">Alerts here are simulated and kept only in this browser session. Nothing is sent to residents or real emergency services.</EmergencyBanner>

        {published && (
          <EmergencyBanner status="safe" title="Alert published" onDismiss={() => setPublished(null)}
            action={<Button size="sm" onClick={() => { setSelected(published); }}>View alert</Button>}>
            “{published.title}” ({published.id}) is now live in the Alert Center{published.source === 'official' ? ' and on the Dashboard' : ''}.
          </EmergencyBanner>
        )}

        <div className="grid-4 alert-stats" aria-label="Alert summary">
          <StatCard label="Live alerts" value={live.length} icon={<BellRing size={18} />} />
          <StatCard label="Critical" value={count((a) => a.severity === 'critical')} status="critical" icon={<OctagonAlert size={18} />} />
          <StatCard label="Official" value={count((a) => a.source === 'official')} icon={<ShieldCheck size={18} />} />
          <StatCard label="Unconfirmed reports" value={count((a) => a.source !== 'official')} status="warning" icon={<CircleHelp size={18} />} />
        </div>

        <Card title="Find alerts" description="Search and narrow the list">
          <AlertFilters filters={filters} onChange={setFilters} locations={locations} categories={categories} />
        </Card>

        <p className="alert-count" role="status" aria-live="polite">
          Showing {visible.length} of {alerts.length} {alerts.length === 1 ? 'alert' : 'alerts'}{hasActiveFilters(filters) ? ' (filtered)' : ''}
        </p>

        {visible.length === 0 ? (
          <Card>
            {alerts.length === 0
              ? <EmptyState icon={<CircleCheck size={26} />} title="No alerts" description="Nothing has been issued for this community." action={<Button variant="primary" onClick={() => setCreating(true)}>Create emergency alert</Button>} />
              : <EmptyState icon={<SearchX size={26} />} title="No alerts match your filters" description="Try a different search or clear the filters." action={<Button onClick={() => setFilters(DEFAULT_FILTERS)}>Clear all filters</Button>} />}
          </Card>
        ) : (
          <Card flush as="section" aria-label="Alerts">
            <ul className="alert-card-list">{visible.map((a) => <AlertCard key={a.id} alert={a} now={now} onOpen={setSelected} />)}</ul>
          </Card>
        )}
      </div>

      <CreateAlertModal open={creating} onClose={() => setCreating(false)} onPublish={publishAlert} onPublished={(a) => { setPublished(a); setFilters(DEFAULT_FILTERS); }} />

      <Modal open={!!selected} onClose={() => setSelected(null)} size="lg" title="Alert details" footer={<Button onClick={() => setSelected(null)}>Close</Button>}>
        {selected && <AlertPreview alert={{ ...selected, location: selected.location }} />}
      </Modal>
    </PageContainer>
  );
}

export default function AlertsPage(){return incidentDemoMode?<DemoAlertsPage/>:<LiveAlerts/>;}
