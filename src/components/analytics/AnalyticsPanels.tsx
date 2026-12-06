import { ANALYTICS_SEVERITIES, ASSIST_KINDS, VOLUNTEER_ROLES, type AnalyticsIncident } from '@/data/analyticsTypes';
import {
  areaHotspots, assistedByKind, countByKind, countBySeverity, fmtInt, fmtMinutes, fmtPct, heatGrid, incidentsBySeverity, KIND_LABEL, ASSIST_LABEL,
  RESOURCE_LABEL, ROLE_LABEL, SEVERITY_LABEL, STRAIN_AT, timingByBucket, volunteersByRole, type AnalyticsFilters, type Bucket, type ShelterDay, type ShelterRow, type UtilizationRow,
} from '@/lib/analyticsCore';
import type { AnalyticsData } from '@/data/analyticsTypes';
import { ChartCard } from './charts/ChartCard';
import { ChartLegend } from './charts/ChartLegend';
import { Donut } from './charts/Donut';
import { HBars } from './charts/HBars';
import { HEAT_LEVEL_OPACITY, HotspotMap } from './charts/HotspotMap';
import { LineChart } from './charts/LineChart';
import { StackedColumns } from './charts/StackedColumns';
import { CATEGORICAL, SEVERITY_STYLE } from './charts/chartUtils';

interface BucketProps { incidents: AnalyticsIncident[]; buckets: Bucket[] }
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
const per = (b: Bucket[]) => (b.length > 0 && b[0].end - b[0].start > 86_400_000 ? 'week' : 'day');

/* ───────────── incidents over time ───────────── */
export function IncidentsOverTime({ incidents, buckets }: BucketProps) {
  const by = incidentsBySeverity(incidents, buckets);
  const order = ANALYTICS_SEVERITIES; // critical at the bottom so the most serious band is easiest to compare
  const series = order.map((k) => ({ key: k, label: SEVERITY_LABEL[k], style: SEVERITY_STYLE[k], values: by[k] }));
  const totals = buckets.map((_, i) => sum(order.map((k) => by[k][i])));
  return (
    <ChartCard title="Incidents over time" description={`New incidents reported per ${per(buckets)}, split by severity`} empty={incidents.length === 0}
      legend={<ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, style: s.style, detail: fmtInt(sum(s.values)) }))} label="Severity key" />}
      table={{ caption: 'Incidents by severity', columns: ['Period', ...order.map((k) => SEVERITY_LABEL[k]), 'Total'], rows: buckets.map((b, i) => [b.full, ...order.map((k) => by[k][i]), totals[i]]) }}>
      <StackedColumns buckets={buckets} series={series} unit="incidents" height={280}
        ariaLabel={`Stacked column chart of ${fmtInt(incidents.length)} incidents per ${per(buckets)}. Busiest ${per(buckets)}: ${buckets[totals.indexOf(Math.max(...totals))]?.full ?? 'none'} with ${Math.max(0, ...totals)} incidents. Use "View as table" for every value.`} />
    </ChartCard>
  );
}

/* ───────────── verification, response and resolution time ───────────── */
export function ResponseTimes({ incidents, buckets }: BucketProps) {
  const t = timingByBucket(incidents, buckets);
  const counts = incidentsBySeverity(incidents, buckets);
  const n = buckets.map((_, i) => sum(ANALYTICS_SEVERITIES.map((k) => counts[k][i])));
  const avg = (v: (number | null)[]) => { const x = v.filter((a): a is number => a !== null); return x.length ? sum(x) / x.length : null; };
  const series = [
    { key: 'verify', label: 'Verification', style: CATEGORICAL[0], values: t.verify },
    { key: 'respond', label: 'Response (first team on site)', style: CATEGORICAL[1], values: t.respond, dashed: true },
  ];
  return (
    <ChartCard title="Verification and response time" description={`Average minutes from report, per ${per(buckets)}`} empty={incidents.length === 0}
      legend={<ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, style: s.style, shape: s.dashed ? 'dashed' : 'line' }))} label="Chart key" />}
      note="Verification = report to verified. Response = report to the first team arriving on site. Only incidents that reached that step are averaged."
      table={{ caption: 'Average verification and response time (minutes)', columns: ['Period', 'Verification (min)', 'Response (min)', 'Incidents'], rows: buckets.map((b, i) => [b.full, t.verify[i] === null ? '–' : Math.round(t.verify[i]!), t.respond[i] === null ? '–' : Math.round(t.respond[i]!), n[i]]) }}>
      <LineChart buckets={buckets} series={series} format={(v) => fmtMinutes(v)} tipFoot={(i) => `${n[i]} incidents reported`}
        ariaLabel={`Line chart of average verification time (overall ${fmtMinutes(avg(t.verify))}) and response time (overall ${fmtMinutes(avg(t.respond))}) per ${per(buckets)}.`} />
    </ChartCard>
  );
}

export function ResolutionTime({ incidents, buckets }: BucketProps) {
  const t = timingByBucket(incidents, buckets);
  const hours = t.resolve.map((v) => (v === null ? null : v / 60));
  const series = [{ key: 'resolve', label: 'Resolution', style: CATEGORICAL[2], values: hours, area: true }];
  const done = incidents.filter((i) => i.resolveMin !== null).length;
  return (
    <ChartCard title="Resolution time" description={`Average hours from report to resolved, per ${per(buckets)}`} empty={incidents.length === 0 || done === 0}
      legend={<ChartLegend items={[{ key: 'resolve', label: 'Resolution (all severities)', style: series[0].style, shape: 'line' }]} label="Chart key" />}
      note={`${fmtInt(done)} of ${fmtInt(incidents.length)} incidents are resolved; open incidents are not averaged.`}
      table={{ caption: 'Average resolution time (hours)', columns: ['Period', 'Resolution (h)'], rows: buckets.map((b, i) => [b.full, hours[i] === null ? '–' : hours[i]!.toFixed(1)]) }}>
      <LineChart buckets={buckets} series={series} format={(v) => fmtMinutes(v * 60)} ariaLabel={`Line chart of average resolution time in hours per ${per(buckets)}.`} />
    </ChartCard>
  );
}

/* ───────────── people assisted ───────────── */
export function PeopleAssisted({ incidents, buckets }: BucketProps) {
  const by = assistedByKind(incidents, buckets);
  const series = ASSIST_KINDS.map((k, i) => ({ key: k, label: ASSIST_LABEL[k], style: CATEGORICAL[i], values: by[k] }));
  const total = sum(series.flatMap((s) => s.values));
  return (
    <ChartCard title="People assisted" description={`People helped per ${per(buckets)}, by type of help`} empty={total === 0}
      legend={<ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, style: s.style, detail: fmtInt(sum(s.values)) }))} label="Type of help key" />}
      table={{ caption: 'People assisted by type of help', columns: ['Period', ...ASSIST_KINDS.map((k) => ASSIST_LABEL[k]), 'Total'], rows: buckets.map((b, i) => [b.full, ...ASSIST_KINDS.map((k) => by[k][i]), sum(ASSIST_KINDS.map((k) => by[k][i]))]) }}>
      <StackedColumns buckets={buckets} series={series} unit="people" ariaLabel={`Stacked column chart: ${fmtInt(total)} people assisted in total per ${per(buckets)}, by type of help.`} />
    </ChartCard>
  );
}

/* ───────────── volunteer deployment ───────────── */
export function VolunteerDeployment({ incidents, buckets }: BucketProps) {
  const by = volunteersByRole(incidents, buckets);
  const series = VOLUNTEER_ROLES.map((k, i) => ({ key: k, label: ROLE_LABEL[k], style: CATEGORICAL[i], values: by[k] }));
  const total = sum(series.flatMap((s) => s.values));
  return (
    <ChartCard title="Volunteer deployment" description={`Volunteer assignments to incidents per ${per(buckets)}, by role`} empty={total === 0}
      legend={<ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, style: s.style, detail: fmtInt(sum(s.values)) }))} label="Volunteer role key" />}
      note="One deployment = one volunteer sent to one incident, so a volunteer who attends several incidents counts several times."
      table={{ caption: 'Volunteer deployments by role', columns: ['Period', ...VOLUNTEER_ROLES.map((k) => ROLE_LABEL[k]), 'Total'], rows: buckets.map((b, i) => [b.full, ...VOLUNTEER_ROLES.map((k) => by[k][i]), sum(VOLUNTEER_ROLES.map((k) => by[k][i]))]) }}>
      <StackedColumns buckets={buckets} series={series} unit="deployments" ariaLabel={`Stacked column chart: ${fmtInt(total)} volunteer deployments per ${per(buckets)}, by role.`} />
    </ChartCard>
  );
}

/* ───────────── resource utilization ───────────── */
const UNIT: Record<string, string> = { water: ' L', food: ' packs', medical: ' kits', personnel: ' people' };

export function ResourceUtilizationPanel({ rows }: { rows: UtilizationRow[] }) {
  const shown = rows.filter((r) => r.capacity > 0).sort((a, b) => b.highest - a.highest || b.typicalPeak - a.typicalPeak);
  const used = shown.some((r) => r.highest > 0);
  return (
    <ChartCard title="Resource utilization" description="Share of each inventory category out in the field" empty={!used}
      note="Bar = average of each day's busiest hour. Tick = busiest single hour in the range. Measured against the whole community's inventory."
      table={{ caption: 'Resource utilization', columns: ['Resource', 'Stock', 'Typical daily peak', 'Busiest hour', `Days at ${fmtPct(STRAIN_AT)} or more`], rows: shown.map((r) => [RESOURCE_LABEL[r.category], `${fmtInt(r.capacity)}${UNIT[r.category] ?? ''}`, fmtPct(r.typicalPeak), fmtPct(r.highest), r.strainDays]) }}>
      <HBars max={1} ariaLabel="Resource utilization by category" markerLabel="Busiest hour" threshold={{ value: STRAIN_AT, label: `High strain (${fmtPct(STRAIN_AT)})` }}
        rows={shown.map((r) => ({
          key: r.category, label: RESOURCE_LABEL[r.category], value: r.typicalPeak, marker: r.highest, style: CATEGORICAL[0],
          display: fmtPct(r.typicalPeak), sub: <>Busiest hour {fmtPct(r.highest)}{r.strainDays > 0 ? ` · high strain on ${r.strainDays} ${r.strainDays === 1 ? 'day' : 'days'}` : ''}</>,
        }))} />
    </ChartCard>
  );
}

/* ───────────── shelter occupancy ───────────── */
export function ShelterOccupancyPanel({ daily, rows, buckets }: { daily: ShelterDay[]; rows: ShelterRow[]; buckets: Bucket[] }) {
  const used = daily.some((d) => d.occupied > 0);
  const series = [
    { key: 'occupied', label: 'People in shelters', style: CATEGORICAL[2], values: daily.map((d) => d.occupied), area: true },
    { key: 'capacity', label: 'Capacity of shelters in use', style: CATEGORICAL[6], values: daily.map((d) => (d.openCapacity > 0 ? d.openCapacity : null)), dashed: true, step: true },
  ];
  const peak = Math.max(0, ...daily.map((d) => d.occupied));
  return (
    <ChartCard title="Shelter occupancy" description="People in shelters each day against the capacity of shelters in use" empty={!used}
      legend={<ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, style: s.style, shape: s.dashed ? 'dashed' : 'line' }))} label="Chart key" />}
      note="Follows the date range and location filters only. A shelter counts as in use on days it held people."
      table={{ caption: 'Shelter occupancy by day', columns: ['Day', 'People in shelters', 'Capacity in use'], rows: buckets.map((b, i) => [b.full, daily[i]?.occupied ?? 0, daily[i]?.openCapacity ?? 0]) }}>
      <LineChart buckets={buckets} series={series} format={(v) => `${fmtInt(v)} people`} height={240}
        tipFoot={(i) => (daily[i]?.openCapacity ? `${fmtPct(daily[i].occupied / daily[i].openCapacity)} of capacity in use` : 'No shelter open')}
        ariaLabel={`Line chart of daily shelter occupancy. Peak ${fmtInt(peak)} people.`} />
      <h3 className="chart-subhead">By shelter while in use</h3>
      <HBars max={1} ariaLabel="Occupancy by shelter" markerLabel="Peak" threshold={{ value: 0.85, label: 'Near capacity (85%)' }}
        rows={rows.map((r) => ({
          key: r.id, label: r.name, value: r.average ?? 0, marker: r.average === null ? undefined : r.peak, style: CATEGORICAL[2],
          display: r.average === null ? 'Not used' : fmtPct(r.average), sub: r.average === null ? `Capacity ${r.capacity}` : `Peak ${fmtPct(r.peak)} of ${r.capacity} · in use ${r.daysUsed} ${r.daysUsed === 1 ? 'day' : 'days'}`,
        }))} />
    </ChartCard>
  );
}

/* ───────────── incident types and severity mix ───────────── */
export function IncidentTypes({ incidents }: { incidents: AnalyticsIncident[] }) {
  const counts = countByKind(incidents).filter((c) => c.count > 0);
  const top = counts[0]?.count ?? 1;
  return (
    <ChartCard title="Incident types" description="What responders were called out for" empty={incidents.length === 0}
      table={{ caption: 'Incidents by type', columns: ['Type', 'Incidents', 'Share'], rows: counts.map((c) => [KIND_LABEL[c.key], c.count, fmtPct(c.share, 1)]) }}>
      <HBars max={top} ariaLabel="Incidents by type"
        rows={counts.map((c) => ({ key: c.key, label: KIND_LABEL[c.key], value: c.count, display: `${fmtInt(c.count)} · ${fmtPct(c.share)}`, style: CATEGORICAL[0] }))} />
    </ChartCard>
  );
}

export function SeverityMix({ incidents }: { incidents: AnalyticsIncident[] }) {
  const counts = countBySeverity(incidents);
  const ordered = ANALYTICS_SEVERITIES.map((k) => counts.find((c) => c.key === k)!);
  return (
    <ChartCard title="Severity mix" description="Share of incidents at each severity" empty={incidents.length === 0}
      table={{ caption: 'Incidents by severity', columns: ['Severity', 'Incidents', 'Share'], rows: ordered.map((c) => [SEVERITY_LABEL[c.key], c.count, fmtPct(c.share, 1)]) }}>
      <div className="severity-mix">
        <Donut centerLabel="incidents" ariaLabel={`Donut chart of ${fmtInt(incidents.length)} incidents by severity.`}
          slices={ordered.map((c) => ({ key: c.key, label: SEVERITY_LABEL[c.key], value: c.count, style: SEVERITY_STYLE[c.key] }))} />
        <ChartLegend label="Severity" items={ordered.map((c) => ({ key: c.key, label: SEVERITY_LABEL[c.key], style: SEVERITY_STYLE[c.key], detail: `${fmtInt(c.count)} · ${fmtPct(c.share)}` }))} />
      </div>
    </ChartCard>
  );
}

/* ───────────── geographic hotspots ───────────── */
export function Hotspots({ incidents, data, filters }: { incidents: AnalyticsIncident[]; data: AnalyticsData; filters: AnalyticsFilters }) {
  const areas = areaHotspots(incidents, data, filters);
  const single = filters.location !== 'all';
  const grid = heatGrid(incidents);
  const top = areas[0]?.count ?? 1;
  const nameOf = (id: string) => (single ? '' : ` · ${id.split(':')[0][0].toUpperCase()}${id.split(':')[0].slice(1)}`);
  return (
    <ChartCard title="Geographic hotspots" description="Where incidents cluster. Darker cells mean more incidents nearby" empty={incidents.length === 0} className="chart-card--wide"
      note="Schematic map, not to scale. Each circle is an area and shows its incident count; the three busiest are numbered."
      table={{ caption: 'Incidents by area', columns: ['Area', 'Incidents', 'Critical or high', 'People affected'], rows: areas.map((a) => [`${a.name}${nameOf(a.id)}`, a.count, a.serious, a.people]) }}>
      <div className={`hotspots${single ? '' : ' hotspots--list'}`}>
        {single && (
          <div className="hotspots__map">
            <HotspotMap grid={grid} areas={areas} ariaLabel={`Schematic hotspot map. Busiest area: ${areas[0]?.name ?? 'none'} with ${areas[0]?.count ?? 0} incidents.`} />
            <p className="heat-key" aria-hidden="true">Fewer<span className="heat-key__scale">{HEAT_LEVEL_OPACITY.map((o) => <i key={o} style={{ opacity: o }} />)}</span>More incidents</p>
          </div>
        )}
        <div className="hotspots__list">
          <h3 className="chart-subhead chart-subhead--first">Areas ranked by incidents</h3>
          <HBars max={top} ariaLabel="Areas ranked by incidents"
            rows={areas.map((a, i) => ({
              key: a.id, label: `${i + 1}. ${a.name}${nameOf(a.id)}`, value: a.count, display: fmtInt(a.count), style: CATEGORICAL[1],
              sub: `${a.serious} critical or high · ${fmtInt(a.people)} people affected`,
            }))} />
        </div>
      </div>
    </ChartCard>
  );
}

