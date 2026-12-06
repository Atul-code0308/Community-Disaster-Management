/** Pure rules for the Analytics page (no React, no icons). Everything is computed from AnalyticsData so charts, KPIs and tables cannot disagree. */
import {
  ANALYTICS_SEVERITIES, ASSIST_KINDS, INCIDENT_KINDS, VOLUNTEER_ROLES,
  type AnalyticsData, type AnalyticsIncident, type AnalyticsSeverity, type AssistKind, type DisasterType, type IncidentKind, type VolunteerRole,
} from '@/data/analyticsTypes';
import { RESOURCE_CATEGORIES, type ResourceCategory } from '@/data/resourceTypes';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;

/* ───────────── labels ───────────── */
export const SEVERITY_LABEL: Record<AnalyticsSeverity, string> = { critical: 'Critical', high: 'High', warning: 'Warning', info: 'Info' };
export const KIND_LABEL: Record<IncidentKind, string> = {
  rescue: 'Rescue', medical: 'Medical emergency', evacuation: 'Evacuation assistance', road_blocked: 'Road blocked', property_damage: 'Property damage',
  utility_outage: 'Utility outage', welfare_check: 'Welfare check', fire: 'Fire', hazmat_release: 'Hazmat release',
};
export const ASSIST_LABEL: Record<AssistKind, string> = { evacuated: 'Evacuated', treated: 'Medical care', sheltered: 'Sheltered', supplied: 'Food & water' };
export const ROLE_LABEL: Record<VolunteerRole, string> = { medical: 'Medical & first aid', search_rescue: 'Search & rescue', logistics: 'Logistics & supplies', support: 'Communications & support' };
export const RESOURCE_LABEL: Record<ResourceCategory, string> = {
  ambulance: 'Ambulances', rescue_vehicle: 'Rescue vehicles', medical: 'Medical supplies', food: 'Food', water: 'Drinking water', equipment: 'Rescue equipment', personnel: 'Emergency personnel',
};

/* ───────────── filters ───────────── */
export type RangePreset = '7d' | '30d' | '90d' | 'custom';
export interface AnalyticsFilters {
  range: RangePreset;
  /** yyyy-mm-dd, used when range is 'custom'. */
  from: string; to: string;
  disaster: DisasterType | 'all';
  /** 'all' or a community id. */
  location: string;
  /** 'all' or an area id (only meaningful for a single community). */
  area: string;
  severity: AnalyticsSeverity | 'all';
}
export const defaultFilters = (location: string): AnalyticsFilters => ({ range: '30d', from: '', to: '', disaster: 'all', location, area: 'all', severity: 'all' });
export const RANGE_LABEL: Record<RangePreset, string> = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', custom: 'Custom' };

/** Number of non-default filters (the date range preset is not counted). */
export function activeFilterCount(f: AnalyticsFilters, defaultLocation: string): number {
  return (f.disaster !== 'all' ? 1 : 0) + (f.location !== defaultLocation ? 1 : 0) + (f.area !== 'all' ? 1 : 0) + (f.severity !== 'all' ? 1 : 0) + (f.range !== '30d' ? 1 : 0);
}

export const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export function toDateInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function fromDateInput(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isNaN(t) ? null : t;
}

export interface TimeWindow { start: number; /** exclusive */ end: number; days: number }
export interface ResolvedWindow { win: TimeWindow; /** Set when a custom range was invalid; the window then falls back to the last 30 days. */ error?: string }

export function resolveWindow(f: AnalyticsFilters, data: Pick<AnalyticsData, 'firstDay' | 'lastDay'>): ResolvedWindow {
  const end = data.lastDay + DAY;
  const preset = (days: number): TimeWindow => ({ start: Math.max(data.firstDay, end - days * DAY), end, days: Math.min(days, Math.round((end - data.firstDay) / DAY)) });
  if (f.range === '7d') return { win: preset(7) };
  if (f.range === '90d') return { win: preset(90) };
  if (f.range === 'custom') {
    const from = fromDateInput(f.from); const to = fromDateInput(f.to);
    if (from === null || to === null) return { win: preset(30), error: 'Choose both a start and an end date.' };
    if (from > to) return { win: preset(30), error: 'The start date must be on or before the end date.' };
    if (from < data.firstDay || to > data.lastDay) return { win: preset(30), error: `Dates must be between ${toDateInput(data.firstDay)} and ${toDateInput(data.lastDay)}.` };
    return { win: { start: from, end: to + DAY, days: Math.round((to + DAY - from) / DAY) } };
  }
  return { win: preset(30) };
}

/** The same-length window immediately before `w`, or null if the data does not reach back that far. */
export function previousWindow(w: TimeWindow, data: Pick<AnalyticsData, 'firstDay'>): TimeWindow | null {
  const start = w.start - (w.end - w.start);
  return start < data.firstDay ? null : { start, end: w.start, days: w.days };
}

export function matchesScope(i: AnalyticsIncident, f: AnalyticsFilters): boolean {
  if (f.location !== 'all' && i.communityId !== f.location) return false;
  if (f.area !== 'all' && i.areaId !== f.area) return false;
  if (f.disaster !== 'all' && i.disaster !== f.disaster) return false;
  if (f.severity !== 'all' && i.severity !== f.severity) return false;
  return true;
}
export const inWindow = (i: AnalyticsIncident, w: TimeWindow) => i.reportedAt >= w.start && i.reportedAt < w.end;
export const filterIncidents = (data: AnalyticsData, f: AnalyticsFilters, w: TimeWindow) => data.incidents.filter((i) => inWindow(i, w) && matchesScope(i, f));

/* ───────────── buckets ───────────── */
export type BucketSize = 'day' | 'week';
export interface Bucket { start: number; end: number; /** Axis label. */ label: string; /** Tooltip / table label. */ full: string }
const fmtDay = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const bucketSizeFor = (days: number): BucketSize => (days <= 45 ? 'day' : 'week');

export function makeBuckets(w: TimeWindow, size: BucketSize = bucketSizeFor(w.days)): Bucket[] {
  const step = size === 'day' ? DAY : 7 * DAY;
  const out: Bucket[] = [];
  for (let s = w.start; s < w.end; s += step) {
    const e = Math.min(w.end, s + step);
    const lastDay = e - DAY;
    out.push({ start: s, end: e, label: fmtDay(s), full: size === 'day' || lastDay <= s ? fmtDay(s) : `${fmtDay(s)} – ${fmtDay(lastDay)}` });
  }
  return out;
}
export function bucketIndex(buckets: Bucket[], t: number): number {
  // buckets are contiguous and sorted
  let lo = 0; let hi = buckets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t < buckets[mid].start) hi = mid - 1; else if (t >= buckets[mid].end) lo = mid + 1; else return mid;
  }
  return -1;
}

/* ───────────── statistics ───────────── */
export function mean(v: number[]): number | null { return v.length ? v.reduce((n, x) => n + x, 0) / v.length : null; }
export function percentile(v: number[], p: number): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const idx = (s.length - 1) * p; const lo = Math.floor(idx); const hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}
const present = (list: (number | null)[]): number[] => list.filter((x): x is number => x !== null);
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
const total = (r: Record<string, number>) => sum(Object.values(r));

export interface TimingStat { mean: number | null; median: number | null; p90: number | null; n: number }
function timing(values: number[]): TimingStat { return { mean: mean(values), median: percentile(values, 0.5), p90: percentile(values, 0.9), n: values.length }; }

export interface Kpis {
  incidents: number; critical: number; open: number;
  verify: TimingStat; respond: TimingStat; resolve: TimingStat;
  assisted: number; volunteers: number;
}
export function computeKpis(list: AnalyticsIncident[]): Kpis {
  return {
    incidents: list.length,
    critical: list.filter((i) => i.severity === 'critical').length,
    open: list.filter((i) => i.resolveMin === null).length,
    verify: timing(present(list.map((i) => i.verifyMin))),
    respond: timing(present(list.map((i) => i.respondMin))),
    resolve: timing(present(list.map((i) => i.resolveMin))),
    assisted: sum(list.map((i) => total(i.assisted))),
    volunteers: sum(list.map((i) => total(i.volunteers))),
  };
}

export interface Change { pct: number; direction: 'up' | 'down' | 'flat'; /** For measures where lower is better. */ tone: 'better' | 'worse' | 'same' }
export function change(current: number | null, previous: number | null, lowerIsBetter = false): Change | null {
  if (current === null || previous === null || previous === 0) return null;
  const pct = ((current - previous) / previous) * 100;
  if (Math.abs(pct) < 1) return { pct: 0, direction: 'flat', tone: 'same' };
  const up = pct > 0;
  return { pct: Math.abs(pct), direction: up ? 'up' : 'down', tone: up !== lowerIsBetter ? 'better' : 'worse' };
}

/* ───────────── per-bucket series ───────────── */
function bucketed<K extends string>(list: AnalyticsIncident[], buckets: Bucket[], keys: readonly K[], value: (i: AnalyticsIncident) => Record<K, number>): Record<K, number[]> {
  const out = Object.fromEntries(keys.map((k) => [k, new Array<number>(buckets.length).fill(0)])) as Record<K, number[]>;
  for (const i of list) {
    const b = bucketIndex(buckets, i.reportedAt);
    if (b < 0) continue;
    const v = value(i);
    for (const k of keys) out[k][b] += v[k];
  }
  return out;
}
export const incidentsBySeverity = (list: AnalyticsIncident[], b: Bucket[]) =>
  bucketed(list, b, ANALYTICS_SEVERITIES, (i) => ({ critical: 0, high: 0, warning: 0, info: 0, [i.severity]: 1 }));
export const assistedByKind = (list: AnalyticsIncident[], b: Bucket[]) => bucketed(list, b, ASSIST_KINDS, (i) => i.assisted);
export const volunteersByRole = (list: AnalyticsIncident[], b: Bucket[]) => bucketed(list, b, VOLUNTEER_ROLES, (i) => i.volunteers);

export interface TimingSeries { verify: (number | null)[]; respond: (number | null)[]; resolve: (number | null)[] }
/** Mean verification / response / resolution minutes per bucket (null where nothing was measured). */
export function timingByBucket(list: AnalyticsIncident[], buckets: Bucket[]): TimingSeries {
  const acc = { verify: buckets.map(() => [] as number[]), respond: buckets.map(() => [] as number[]), resolve: buckets.map(() => [] as number[]) };
  for (const i of list) {
    const b = bucketIndex(buckets, i.reportedAt);
    if (b < 0) continue;
    if (i.verifyMin !== null) acc.verify[b].push(i.verifyMin);
    if (i.respondMin !== null) acc.respond[b].push(i.respondMin);
    if (i.resolveMin !== null) acc.resolve[b].push(i.resolveMin);
  }
  const m = (a: number[][]) => a.map(mean);
  return { verify: m(acc.verify), respond: m(acc.respond), resolve: m(acc.resolve) };
}

export interface Counted<K extends string> { key: K; count: number; share: number }
export function countBy<K extends string>(list: AnalyticsIncident[], keys: readonly K[], pick: (i: AnalyticsIncident) => K): Counted<K>[] {
  const counts = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  for (const i of list) counts[pick(i)] += 1;
  return keys.map((key) => ({ key, count: counts[key], share: list.length ? counts[key] / list.length : 0 })).sort((a, b) => b.count - a.count);
}
export const countByKind = (list: AnalyticsIncident[]) => countBy(list, INCIDENT_KINDS, (i) => i.kind);
export const countBySeverity = (list: AnalyticsIncident[]) => countBy(list, ANALYTICS_SEVERITIES, (i) => i.severity);

/* ───────────── resource utilization ───────────── */
export interface UtilizationRow {
  category: ResourceCategory;
  capacity: number;
  /** Average over the days of each day's busiest hour (0-1). */
  typicalPeak: number;
  /** Busiest single hour in the range (0-1). */
  highest: number;
  /** Days on which the busiest hour was at or above `STRAIN_AT`. */
  strainDays: number;
}
export const STRAIN_AT = 0.85;

/**
 * Share of each inventory category that was out in the field, measured per hour: a unit counts from the first team's arrival until the
 * incident is resolved (or until `now` while it is still open). `incidents` must already be filtered by scope but NOT by date,
 * so incidents reported just before the window that were still being worked inside it are counted.
 */
export function resourceUtilization(incidents: AnalyticsIncident[], capacityByCommunity: AnalyticsData['capacity'], communities: string[], w: TimeWindow, now: number): UtilizationRow[] {
  const hours = Math.max(1, Math.round((w.end - w.start) / HOUR));
  const days = Math.round(hours / 24);
  const capacityOf = (c: ResourceCategory) => sum(communities.map((id) => capacityByCommunity[id]?.[c] ?? 0));
  return RESOURCE_CATEGORIES.map((category) => {
    const capacity = capacityOf(category);
    const diff = new Array<number>(hours + 1).fill(0);
    for (const i of incidents) {
      const units = i.resources[category] ?? 0;
      if (units <= 0 || i.respondMin === null) continue;
      const from = i.reportedAt + i.respondMin * MIN;
      const to = i.resolveMin !== null ? i.reportedAt + i.resolveMin * MIN : now;
      if (to <= w.start || from >= w.end) continue;
      const a = Math.max(0, Math.floor((from - w.start) / HOUR));
      const b = Math.min(hours, Math.ceil((to - w.start) / HOUR));
      diff[a] += units; diff[b] -= units;
    }
    let running = 0; let highest = 0; let peakSum = 0; let strainDays = 0;
    for (let d = 0; d < days; d += 1) {
      let dayPeak = 0;
      for (let h = d * 24; h < Math.min(hours, d * 24 + 24); h += 1) { running += diff[h]; dayPeak = Math.max(dayPeak, running); }
      const u = capacity > 0 ? Math.min(1, dayPeak / capacity) : 0;
      peakSum += u; highest = Math.max(highest, u); if (u >= STRAIN_AT) strainDays += 1;
    }
    return { category, capacity, typicalPeak: days ? peakSum / days : 0, highest, strainDays };
  });
}

/* ───────────── shelters ───────────── */
export interface ShelterDay { occupied: number; /** Capacity of shelters that had people that day. */ openCapacity: number }
export interface ShelterRow { id: string; name: string; capacity: number; /** Average occupancy while it held people (0-1), null if never used in the range. */ average: number | null; peak: number; daysUsed: number }

export function shelterSeries(data: AnalyticsData, f: AnalyticsFilters, w: TimeWindow): { daily: ShelterDay[]; rows: ShelterRow[]; start: number } {
  const shelters = data.shelters.filter((s) => f.location === 'all' || s.communityId === f.location);
  const first = Math.round((w.start - data.firstDay) / DAY);
  const days = Math.round((w.end - w.start) / DAY);
  const daily: ShelterDay[] = Array.from({ length: days }, (_, d) => {
    let occupied = 0; let openCapacity = 0;
    for (const s of shelters) { const n = data.shelterDaily[s.id]?.[first + d] ?? 0; if (n > 0) { occupied += n; openCapacity += s.capacity; } }
    return { occupied, openCapacity };
  });
  const rows = shelters.map((s): ShelterRow => {
    const series = (data.shelterDaily[s.id] ?? []).slice(first, first + days);
    const used = series.filter((n) => n > 0);
    return { id: s.id, name: s.name, capacity: s.capacity, average: used.length ? mean(used)! / s.capacity : null, peak: used.length ? Math.max(...used) / s.capacity : 0, daysUsed: used.length };
  });
  return { daily, rows: rows.sort((a, b) => b.peak - a.peak || a.name.localeCompare(b.name)), start: w.start };
}

/* ───────────── hotspots ───────────── */
export interface AreaHotspot { id: string; name: string; communityId: string; x: number; y: number; count: number; serious: number; people: number }
export function areaHotspots(list: AnalyticsIncident[], data: Pick<AnalyticsData, 'areas'>, f: AnalyticsFilters): AreaHotspot[] {
  const areas = data.areas.filter((a) => (f.location === 'all' || a.communityId === f.location) && (f.area === 'all' || a.id === f.area));
  const byId = new Map(areas.map((a) => [a.id, { id: a.id, name: a.name, communityId: a.communityId, x: a.x, y: a.y, count: 0, serious: 0, people: 0 }]));
  for (const i of list) {
    const h = byId.get(i.areaId);
    if (!h) continue;
    h.count += 1; h.people += i.peopleAffected;
    if (i.severity === 'critical' || i.severity === 'high') h.serious += 1;
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const HEAT_COLS = 12;
export const HEAT_ROWS = 8;
/** Smoothed incident density on a HEAT_COLS x HEAT_ROWS grid, scaled 0-1 against the busiest cell. */
export function heatGrid(list: AnalyticsIncident[]): number[][] {
  const raw = Array.from({ length: HEAT_ROWS }, () => new Array<number>(HEAT_COLS).fill(0));
  for (const i of list) {
    const c = Math.min(HEAT_COLS - 1, Math.floor((i.x / 100) * HEAT_COLS));
    const r = Math.min(HEAT_ROWS - 1, Math.floor((i.y / 100) * HEAT_ROWS));
    raw[r][c] += 1;
  }
  const k = [[1, 2, 1], [2, 4, 2], [1, 2, 1]];
  const out = raw.map((row, r) => row.map((_, c) => {
    let v = 0;
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      const rr = r + dr; const cc = c + dc;
      if (rr >= 0 && rr < HEAT_ROWS && cc >= 0 && cc < HEAT_COLS) v += raw[rr][cc] * k[dr + 1][dc + 1];
    }
    return v / 16;
  }));
  const max = Math.max(0, ...out.flat());
  return max === 0 ? out : out.map((row) => row.map((v) => v / max));
}

/* ───────────── formatting ───────────── */
/** "8 min", "2 h 15 min", "1 d 4 h". */
export function fmtMinutes(m: number | null): string {
  if (m === null) return '–';
  const r = Math.round(m);
  if (r < 60) return `${r} min`;
  if (r < 1440) { const h = Math.floor(r / 60); const mm = r % 60; return mm === 0 ? `${h} h` : `${h} h ${mm} min`; }
  return `${Math.floor(r / 1440)} d ${Math.round((r % 1440) / 60)} h`;
}
export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
export const fmtPct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
export const fmtRange = (w: TimeWindow) => `${fmtDay(w.start)} – ${fmtDay(w.end - DAY)}, ${new Date(w.end - DAY).getFullYear()}`;
