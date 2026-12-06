import {incidentDemoMode} from '@/lib/incidentBackend';
import LiveAnalytics from '@/components/analytics/LiveAnalytics';
import { useEffect, useMemo, useState } from 'react';
import { AnalyticsFilterBar } from '@/components/analytics/AnalyticsFilterBar';
import {
  Hotspots, IncidentsOverTime, IncidentTypes, PeopleAssisted, ResolutionTime, ResourceUtilizationPanel, ResponseTimes, SeverityMix, ShelterOccupancyPanel, VolunteerDeployment,
} from '@/components/analytics/AnalyticsPanels';
import { KpiGrid } from '@/components/analytics/KpiGrid';
import { Badge, EmergencyBanner } from '@/components/ui';
import { getAnalyticsData } from '@/data/analyticsData';
import { COMMUNITIES, useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import {
  activeFilterCount, computeKpis, defaultFilters, fmtInt, fmtRange, inWindow, makeBuckets, matchesScope, previousWindow, resolveWindow, resourceUtilization, shelterSeries,
  type AnalyticsFilters,
} from '@/lib/analyticsCore';

/**
 * Analytics — trends and after-action insight. ALL DATA IS SIMULATED (data/analyticsData.ts) and is labelled as demo data.
 * Filters (date range, disaster type, location, severity) apply to every chart; the location follows the community selector in the header.
 * Shelter occupancy follows only the date and location filters (it is a state, not a count of incidents).
 */
function DemoAnalyticsPage() {
  const { community } = useCommunity();
  const data = useMemo(() => getAnalyticsData(), []);
  const [filters, setFilters] = useState<AnalyticsFilters>(() => defaultFilters(community.id));
  const patch = (p: Partial<AnalyticsFilters>) => setFilters((f) => ({ ...f, ...p }));

  // Choosing another community in the header re-scopes the page to it.
  useEffect(() => { setFilters((f) => (f.location === community.id ? f : { ...f, location: community.id, area: 'all' })); }, [community.id]);

  const { win, error } = useMemo(() => resolveWindow(filters, data), [filters, data]);
  const prevWin = useMemo(() => previousWindow(win, data), [win, data]);
  const scoped = useMemo(() => data.incidents.filter((i) => matchesScope(i, filters)), [data, filters]);
  const incidents = useMemo(() => scoped.filter((i) => inWindow(i, win)), [scoped, win]);
  const previous = useMemo(() => (prevWin ? scoped.filter((i) => inWindow(i, prevWin)) : null), [scoped, prevWin]);

  const buckets = useMemo(() => makeBuckets(win), [win]);
  const dayBuckets = useMemo(() => makeBuckets(win, 'day'), [win]);
  const kpis = useMemo(() => computeKpis(incidents), [incidents]);
  const prevKpis = useMemo(() => (previous ? computeKpis(previous) : null), [previous]);
  const utilization = useMemo(() => resourceUtilization(scoped, data.capacity, filters.location === 'all' ? COMMUNITIES.map((c) => c.id) : [filters.location], win, Date.now()), [scoped, data, filters.location, win]);
  const shelters = useMemo(() => shelterSeries(data, filters, win), [data, filters, win]);

  const where = filters.location === 'all' ? 'All communities' : (COMMUNITIES.find((c) => c.id === filters.location)?.name ?? '');
  const area = filters.area === 'all' ? '' : ` · ${data.areas.find((a) => a.id === filters.area)?.name ?? ''}`;
  const summary = `${fmtInt(incidents.length)} incidents · ${fmtRange(win)} · ${where}${area}`;
  const reset = () => setFilters(defaultFilters(community.id));

  return (
    <PageContainer width="wide" title="Analytics" description="Trends in incidents, response speed, people helped and capacity, for planning and after-action review."
      actions={<Badge tone="info" title="All data on this page is simulated">DEMO DATA</Badge>}>
      <div className="an">
        <EmergencyBanner status="info" title="Demo data">
          Every chart on this page is generated for demonstration. No real incidents, people or response times are shown; do not use it for real decisions.
        </EmergencyBanner>

        <AnalyticsFilterBar filters={filters} onChange={patch} onReset={reset} areas={data.areas} activeCount={activeFilterCount(filters, community.id)}
          error={error} bounds={{ first: data.firstDay, last: data.lastDay }} summary={summary} />

        <KpiGrid kpis={kpis} previous={prevKpis} previousLabel={prevWin ? `the previous ${win.days} days` : ''} />

        <div className="an-grid">
          <div className="an-cell an-cell--wide"><IncidentsOverTime incidents={incidents} buckets={buckets} /></div>
          <div className="an-cell"><ResponseTimes incidents={incidents} buckets={buckets} /></div>
          <div className="an-cell"><ResolutionTime incidents={incidents} buckets={buckets} /></div>
          <div className="an-cell"><PeopleAssisted incidents={incidents} buckets={buckets} /></div>
          <div className="an-cell"><VolunteerDeployment incidents={incidents} buckets={buckets} /></div>
          <div className="an-cell"><ResourceUtilizationPanel rows={utilization} /></div>
          <div className="an-cell"><ShelterOccupancyPanel daily={shelters.daily} rows={shelters.rows} buckets={dayBuckets} /></div>
          <div className="an-cell"><IncidentTypes incidents={incidents} /></div>
          <div className="an-cell"><SeverityMix incidents={incidents} /></div>
          <div className="an-cell an-cell--wide"><Hotspots incidents={incidents} data={data} filters={filters} /></div>
        </div>
      </div>
    </PageContainer>
  );
}

export default function AnalyticsPage(){return incidentDemoMode?<DemoAnalyticsPage/>:<LiveAnalytics/>;}
