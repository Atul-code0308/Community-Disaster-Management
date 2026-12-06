/**
 * Self-check for the Analytics rules. Run: `npx tsx scripts/check-analytics.ts` (exits non-zero on failure; adds no dependency to the project).
 * It verifies that every chart total can be reconciled with the KPI totals, whatever the filters.
 */
import assert from 'node:assert/strict';
import { getAnalyticsData } from '../src/data/analyticsData';
import { ANALYTICS_SEVERITIES, DISASTER_TYPES } from '../src/data/analyticsTypes';
import {
  areaHotspots, assistedByKind, bucketIndex, change, computeKpis, countByKind, countBySeverity, defaultFilters, filterIncidents, fromDateInput, heatGrid, incidentsBySeverity,
  makeBuckets, matchesScope, previousWindow, resolveWindow, resourceUtilization, shelterSeries, toDateInput, volunteersByRole, type AnalyticsFilters,
} from '../src/lib/analyticsCore';

const data = getAnalyticsData();
const DAY = 86_400_000;
let checks = 0;
const ok = (cond: unknown, msg: string) => { checks += 1; assert.ok(cond, msg); };
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

// ---- data sanity ----
ok(data.incidents.length > 1000, 'enough simulated incidents');
for (const i of data.incidents) {
  if (i.verifyMin !== null && i.respondMin !== null) ok(i.respondMin >= i.verifyMin, `respond >= verify (${i.id})`);
  if (i.respondMin !== null && i.resolveMin !== null) ok(i.resolveMin >= i.respondMin, `resolve >= respond (${i.id})`);
  if (i.resolveMin !== null) ok(i.respondMin !== null && i.verifyMin !== null, `resolved implies responded and verified (${i.id})`);
  ok(i.reportedAt <= Date.now(), `not in the future (${i.id})`);
  ok(i.x >= 0 && i.x <= 100 && i.y >= 0 && i.y <= 100, `position inside map (${i.id})`);
}

// ---- windows ----
const base = defaultFilters('riverside');
const { win } = resolveWindow(base, data);
ok(win.days === 30 && win.end === data.lastDay + DAY, '30-day window ends today');
const prev = previousWindow(win, data);
ok(prev !== null && prev.end === win.start && prev.end - prev.start === win.end - win.start, 'previous window is adjacent and equal length');
ok(resolveWindow({ ...base, range: 'custom', from: '2099-01-01', to: '2099-01-02' }, data).error !== undefined, 'out-of-range custom dates are rejected');
ok(resolveWindow({ ...base, range: 'custom', from: toDateInput(win.start + 3 * DAY), to: toDateInput(win.start + 1 * DAY) }, data).error !== undefined, 'start after end is rejected');
const rt = fromDateInput(toDateInput(win.start));
ok(rt === win.start, 'date input round-trips');

// ---- every filter combination reconciles ----
const combos: AnalyticsFilters[] = [];
for (const range of ['7d', '30d', '90d'] as const) for (const location of ['all', 'riverside', 'hillcrest', 'harbor']) for (const severity of ['all', ...ANALYTICS_SEVERITIES] as const)
  for (const disaster of ['all', ...DISASTER_TYPES.slice(0, 3)] as const) combos.push({ ...base, range, location, severity, disaster });

for (const f of combos) {
  const w = resolveWindow(f, data).win;
  const list = filterIncidents(data, f, w);
  const buckets = makeBuckets(w);
  ok(buckets[0].start === w.start && buckets[buckets.length - 1].end === w.end, 'buckets cover the window');
  for (let b = 1; b < buckets.length; b += 1) ok(buckets[b].start === buckets[b - 1].end, 'buckets are contiguous');

  const sev = incidentsBySeverity(list, buckets);
  ok(sum(ANALYTICS_SEVERITIES.flatMap((k) => sev[k])) === list.length, `incidents-over-time total equals KPI total (${JSON.stringify(f)})`);
  ok(sum(countBySeverity(list).map((c) => c.count)) === list.length, 'severity mix total');
  ok(sum(countByKind(list).map((c) => c.count)) === list.length, 'incident type total');
  const k = computeKpis(list);
  ok(k.incidents === list.length, 'kpi incident count');
  ok(sum(Object.values(assistedByKind(list, buckets)).flat()) === k.assisted, 'people-assisted chart total equals KPI');
  ok(sum(Object.values(volunteersByRole(list, buckets)).flat()) === k.volunteers, 'volunteer chart total equals KPI');
  if (f.severity !== 'all') ok(list.every((i) => i.severity === f.severity), 'severity filter is exact');
  if (f.location !== 'all') ok(list.every((i) => i.communityId === f.location), 'location filter is exact');
  if (f.disaster !== 'all') ok(list.every((i) => i.disaster === f.disaster), 'disaster filter is exact');
  for (const i of list) ok(bucketIndex(buckets, i.reportedAt) >= 0, 'every incident falls in a bucket');

  // timings are means of values that exist
  if (k.respond.n > 0) ok(k.respond.mean! >= k.verify.mean! * 0.5, 'timings are plausible');
  if (k.respond.n > 0) ok(k.respond.median! <= k.respond.p90!, 'median <= p90');

  // hotspots
  const spots = areaHotspots(list, data, f);
  ok(sum(spots.map((a) => a.count)) === list.length, 'hotspot counts add up to incidents');
  const grid = heatGrid(list);
  ok(grid.flat().every((v) => v >= 0 && v <= 1), 'heat grid is normalised');

  // resource utilization stays within 0..1 and highest >= typical
  const communities = f.location === 'all' ? ['riverside', 'hillcrest', 'harbor'] : [f.location];
  const scoped = data.incidents.filter((i) => matchesScope(i, f));
  for (const r of resourceUtilization(scoped, data.capacity, communities, w, Date.now())) {
    ok(r.typicalPeak >= 0 && r.highest <= 1 + 1e-9 && r.highest + 1e-9 >= r.typicalPeak, `utilization bounds (${r.category})`);
    ok(r.strainDays <= w.days, 'strain days within range');
  }

  // shelters
  const sh = shelterSeries(data, f, w);
  ok(sh.daily.length === w.days, 'one shelter point per day');
  ok(sh.daily.every((d) => d.occupied <= d.openCapacity || d.openCapacity === 0), 'occupancy never exceeds capacity in use');
}

// ---- shelters agree with the Dashboard / Shelters pages for today ----
{
  const f = { ...base, location: 'riverside' };
  const w = resolveWindow(f, data).win;
  const today = shelterSeries(data, f, w).daily.at(-1)!;
  ok(today.occupied === 215 + 186 + 120 + 34, `today's occupancy equals the Dashboard shelters (${today.occupied})`);
}

// ---- change() semantics ----
{
  const slower = change(12, 10, true)!; ok(slower.direction === 'up' && slower.tone === 'worse', 'longer time is worse');
  const faster = change(8, 10, true)!; ok(faster.direction === 'down' && faster.tone === 'better', 'shorter time is better');
  const more = change(12, 10)!; ok(more.direction === 'up' && more.tone === 'better', 'more of a good thing is better');
  ok(change(10, 10)!.direction === 'flat', 'no change is flat');
  ok(change(null, 10) === null && change(5, 0) === null, 'no comparison without a baseline');
}

console.log(`analytics: ${checks} checks passed across ${combos.length} filter combinations`);
