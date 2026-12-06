/**
 * DEMO / SIMULATED DATA — every incident, time and count below is generated, fictional and deterministic (seeded).
 * It models ~200 days of operations for the three demo communities: a steady baseline plus a few "events" (floods, storms,
 * heat waves ...) that cause surges, with slower response during surges and slow improvement over time.
 * Shelters and inventory sizes come from the same files the Shelters / Resources pages use.
 * Replace `getAnalyticsData()` with an API call returning `AnalyticsData` (data/analyticsTypes.ts) to go live.
 */
import { getDashboardData } from './dashboardData';
import { getInventory } from './resourceData';
import { RESOURCE_CATEGORIES, type ResourceCategory } from './resourceTypes';
import {
  type AnalyticsArea, type AnalyticsData, type AnalyticsIncident, type AnalyticsSeverity, type AnalyticsShelter, type AssistKind,
  type DisasterType, type IncidentKind, type VolunteerRole,
} from './analyticsTypes';

const DAY = 86_400_000;
const DAYS = 200;
const COMMUNITY_IDS = ['riverside', 'hillcrest', 'harbor'];

/* ───────────── seeded random helpers ───────────── */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;
const normal = (r: Rng) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const logn = (r: Rng, median: number, sigma: number) => median * Math.exp(sigma * normal(r));
function poisson(r: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda > 30) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * normal(r)));
  const L = Math.exp(-lambda); let k = 0; let p = 1;
  do { k += 1; p *= r(); } while (p > L);
  return k - 1;
}
/** Index drawn with probability proportional to `weights`. */
function pickIdx(r: Rng, weights: readonly number[]): number {
  let total = 0;
  for (const w of weights) total += w;
  let x = r() * total;
  for (let i = 0; i < weights.length; i += 1) { x -= weights[i]; if (x <= 0) return i; }
  return weights.length - 1;
}
interface Table<T extends string> { keys: T[]; weights: number[] }
const table = <T extends string>(w: Partial<Record<T, number>>): Table<T> => ({ keys: Object.keys(w) as T[], weights: Object.values(w) as number[] });
const draw = <T extends string>(r: Rng, t: Table<T>): T => t.keys[pickIdx(r, t.weights)];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ───────────── areas (hotspot map) ───────────── */
const A = (communityId: string, id: string, name: string, x: number, y: number): AnalyticsArea => ({ id: `${communityId}:${id}`, communityId, name, x, y });
const AREAS: AnalyticsArea[] = [
  A('riverside', 'eastbank', 'Eastbank', 78, 46), A('riverside', 'canal', 'Canal Road', 60, 72), A('riverside', 'mill', 'Mill Street', 44, 50),
  A('riverside', 'birch', 'Birch Lane', 24, 30), A('riverside', 'northgate', 'Northgate', 54, 14), A('riverside', 'linden', 'Linden Park', 14, 62),
  A('riverside', 'oak', 'Oak Terrace', 30, 86), A('riverside', 'willow', 'Willow Avenue', 86, 80),
  A('hillcrest', 'ridge', 'Ridge Road', 50, 14), A('hillcrest', 'terrace', 'Terrace Court', 26, 38), A('hillcrest', 'pine', 'Pine Street', 68, 40),
  A('hillcrest', 'orchard', 'Orchard Lane', 18, 68), A('hillcrest', 'square', 'Hillcrest Square', 48, 60), A('hillcrest', 'quarry', 'Quarry Road', 82, 74),
  A('harbor', 'dock', 'Dockside', 28, 72), A('harbor', 'pier', 'Pier Road', 56, 84), A('harbor', 'market', 'Market District', 50, 46),
  A('harbor', 'seawall', 'Seawall', 78, 62), A('harbor', 'fishers', "Fisher's Row", 20, 44), A('harbor', 'lighthouse', 'Lighthouse Hill', 80, 20),
];
const areasOf = (communityId: string) => AREAS.filter((a) => a.communityId === communityId);

/* ───────────── community models ───────────── */
interface Episode {
  disaster: DisasterType;
  /** Days before today when it started. */
  startAgo: number; length: number;
  /** Extra incidents per day at the peak. */
  peak: number;
  /** Area weights (by short id) for this event. */
  focus?: Record<string, number>;
}
interface CommunityModel {
  id: string; base: number;
  mix: Partial<Record<DisasterType, number>>;
  episodes: Episode[];
  /** Area weights by disaster (short ids); areas not listed weigh 1. */
  affinity?: Partial<Record<DisasterType, Record<string, number>>>;
  seed: number;
}
const MODELS: CommunityModel[] = [
  {
    id: 'riverside', base: 6, seed: 1181,
    mix: { flood: 0.2, storm: 0.2, power: 0.17, structural: 0.1, heat: 0.08, hazmat: 0.08, landslide: 0.07, wildfire: 0.1 },
    affinity: { flood: { eastbank: 5, canal: 4, mill: 3 }, hazmat: { canal: 4, mill: 2 }, landslide: { birch: 4, northgate: 3 }, wildfire: { northgate: 3, birch: 3 }, power: { birch: 3, willow: 2 } },
    episodes: [
      { disaster: 'heat', startAgo: 168, length: 9, peak: 4 },
      { disaster: 'storm', startAgo: 129, length: 5, peak: 8 },
      { disaster: 'power', startAgo: 97, length: 4, peak: 5, focus: { birch: 4, willow: 3 } },
      { disaster: 'wildfire', startAgo: 83, length: 7, peak: 5, focus: { northgate: 5, birch: 3 } },
      { disaster: 'storm', startAgo: 42, length: 4, peak: 9 },
      { disaster: 'hazmat', startAgo: 20, length: 3, peak: 6, focus: { canal: 6, mill: 2 } },
      { disaster: 'flood', startAgo: 5, length: 9, peak: 22, focus: { eastbank: 6, canal: 5, mill: 3 } },
    ],
  },
  {
    id: 'hillcrest', base: 2.6, seed: 2207,
    mix: { landslide: 0.22, storm: 0.2, wildfire: 0.15, power: 0.15, heat: 0.1, structural: 0.1, flood: 0.05, hazmat: 0.03 },
    affinity: { landslide: { ridge: 4, terrace: 4, quarry: 3 }, wildfire: { ridge: 3, orchard: 3 }, flood: { orchard: 3 } },
    episodes: [
      { disaster: 'heat', startAgo: 141, length: 6, peak: 3 },
      { disaster: 'wildfire', startAgo: 104, length: 10, peak: 6, focus: { ridge: 5, orchard: 4, terrace: 2 } },
      { disaster: 'storm', startAgo: 61, length: 3, peak: 5 },
      { disaster: 'landslide', startAgo: 4, length: 8, peak: 5, focus: { ridge: 5, terrace: 4, quarry: 3 } },
    ],
  },
  {
    id: 'harbor', base: 2.2, seed: 3319,
    mix: { storm: 0.3, flood: 0.15, power: 0.18, structural: 0.1, heat: 0.1, hazmat: 0.1, landslide: 0.02, wildfire: 0.05 },
    affinity: { flood: { dock: 5, pier: 4, seawall: 4 }, storm: { seawall: 3, pier: 2 }, hazmat: { dock: 4 } },
    episodes: [
      { disaster: 'structural', startAgo: 151, length: 2, peak: 3 },
      { disaster: 'power', startAgo: 111, length: 3, peak: 4 },
      { disaster: 'storm', startAgo: 57, length: 4, peak: 8, focus: { seawall: 5, pier: 4, dock: 4 } },
      { disaster: 'heat', startAgo: 22, length: 6, peak: 4 },
    ],
  },
];

/* ───────────── behaviour tables ───────────── */
const KIND_BY_DISASTER: Record<DisasterType, Partial<Record<IncidentKind, number>>> = {
  flood: { rescue: 0.25, evacuation: 0.2, property_damage: 0.25, road_blocked: 0.15, medical: 0.05, welfare_check: 0.1 },
  storm: { property_damage: 0.3, road_blocked: 0.3, utility_outage: 0.2, medical: 0.05, rescue: 0.1, welfare_check: 0.05 },
  wildfire: { fire: 0.35, evacuation: 0.3, medical: 0.1, road_blocked: 0.1, welfare_check: 0.1, rescue: 0.05 },
  landslide: { road_blocked: 0.35, rescue: 0.2, property_damage: 0.2, evacuation: 0.15, medical: 0.05, welfare_check: 0.05 },
  heat: { medical: 0.45, welfare_check: 0.4, utility_outage: 0.1, rescue: 0.05 },
  hazmat: { hazmat_release: 0.55, evacuation: 0.2, medical: 0.15, road_blocked: 0.1 },
  power: { utility_outage: 0.6, welfare_check: 0.2, medical: 0.1, road_blocked: 0.1 },
  structural: { rescue: 0.3, property_damage: 0.3, medical: 0.2, evacuation: 0.1, road_blocked: 0.1 },
};
/** Severity weights [critical, high, warning, info] by incident kind. */
const SEV_BY_KIND: Record<IncidentKind, [number, number, number, number]> = {
  rescue: [0.28, 0.4, 0.25, 0.07], medical: [0.2, 0.4, 0.3, 0.1], evacuation: [0.1, 0.35, 0.4, 0.15], road_blocked: [0.03, 0.17, 0.5, 0.3],
  property_damage: [0.04, 0.2, 0.5, 0.26], utility_outage: [0.03, 0.15, 0.5, 0.32], welfare_check: [0.05, 0.25, 0.45, 0.25],
  fire: [0.3, 0.4, 0.2, 0.1], hazmat_release: [0.3, 0.4, 0.2, 0.1],
};
const KIND_TABLE = Object.fromEntries(Object.entries(KIND_BY_DISASTER).map(([k, v]) => [k, table<IncidentKind>(v)])) as Record<DisasterType, Table<IncidentKind>>;
const SEVERITIES: AnalyticsSeverity[] = ['critical', 'high', 'warning', 'info'];
const VERIFY_MEDIAN: Record<AnalyticsSeverity, number> = { critical: 2.5, high: 4, warning: 7, info: 12 };
const ARRIVE_MEDIAN: Record<AnalyticsSeverity, number> = { critical: 7, high: 10, warning: 18, info: 30 };
const WORK_MEDIAN: Record<AnalyticsSeverity, number> = { critical: 150, high: 110, warning: 70, info: 35 };
const AFFECTED_MEDIAN: Record<AnalyticsSeverity, number> = { critical: 14, high: 6, warning: 2, info: 0.9 };
const AFFECTED_FACTOR: Partial<Record<IncidentKind, number>> = { evacuation: 2.5, hazmat_release: 3, welfare_check: 1.5, utility_outage: 2, road_blocked: 0.6, medical: 0.4 };
const ASSIST_BY_KIND: Record<IncidentKind, Record<AssistKind, number>> = {
  rescue: { evacuated: 0.7, treated: 0.2, sheltered: 0.1, supplied: 0 }, medical: { evacuated: 0.15, treated: 0.85, sheltered: 0, supplied: 0 },
  evacuation: { evacuated: 0.65, treated: 0, sheltered: 0.3, supplied: 0.05 }, road_blocked: { evacuated: 0.2, treated: 0, sheltered: 0.1, supplied: 0.7 },
  property_damage: { evacuated: 0.2, treated: 0, sheltered: 0.4, supplied: 0.4 }, utility_outage: { evacuated: 0, treated: 0.2, sheltered: 0.2, supplied: 0.6 },
  welfare_check: { evacuated: 0.3, treated: 0.35, sheltered: 0, supplied: 0.35 }, fire: { evacuated: 0.6, treated: 0.25, sheltered: 0.15, supplied: 0 },
  hazmat_release: { evacuated: 0.7, treated: 0.2, sheltered: 0.1, supplied: 0 },
};
const ROLE_BY_KIND: Record<IncidentKind, Record<VolunteerRole, number>> = {
  rescue: { medical: 0.1, search_rescue: 0.55, logistics: 0.15, support: 0.2 }, medical: { medical: 0.6, search_rescue: 0.05, logistics: 0.15, support: 0.2 },
  evacuation: { medical: 0.1, search_rescue: 0.2, logistics: 0.35, support: 0.35 }, road_blocked: { medical: 0, search_rescue: 0.2, logistics: 0.6, support: 0.2 },
  property_damage: { medical: 0.05, search_rescue: 0.15, logistics: 0.5, support: 0.3 }, utility_outage: { medical: 0.1, search_rescue: 0, logistics: 0.5, support: 0.4 },
  welfare_check: { medical: 0.25, search_rescue: 0, logistics: 0.15, support: 0.6 }, fire: { medical: 0.15, search_rescue: 0.4, logistics: 0.25, support: 0.2 },
  hazmat_release: { medical: 0.2, search_rescue: 0.2, logistics: 0.3, support: 0.3 },
};
const HOUR_WEIGHT = [0.3, 0.2, 0.2, 0.2, 0.3, 0.5, 1, 1.4, 1.6, 1.5, 1.4, 1.3, 1.3, 1.4, 1.4, 1.5, 1.5, 1.6, 1.5, 1.3, 1.1, 0.9, 0.6, 0.4];

/** Split `total` across weights with integer parts that add up exactly (largest remainder). */
function split<K extends string>(total: number, weights: Record<K, number>): Record<K, number> {
  const keys = Object.keys(weights) as K[];
  const sum = keys.reduce((n, k) => n + weights[k], 0) || 1;
  const out = {} as Record<K, number>; let used = 0;
  const rem: { k: K; r: number }[] = [];
  keys.forEach((k) => { const exact = (total * weights[k]) / sum; out[k] = Math.floor(exact); used += out[k]; rem.push({ k, r: exact - out[k] }); });
  rem.sort((a, b) => b.r - a.r);
  for (let i = 0; used < total && i < rem.length; i += 1, used += 1) out[rem[i].k] += 1;
  return out;
}

/** Event intensity (extra incidents per day) for day index `d` (0 = oldest, DAYS-1 = today). */
function episodeIntensity(e: Episode, d: number): number {
  const t = (d - (DAYS - 1 - e.startAgo)) / e.length;
  if (t < 0 || t > 1) return 0;
  return e.peak * Math.sin(Math.PI * Math.pow(t, 0.8));
}

/* ───────────── generation ───────────── */
function resourcesFor(r: Rng, kind: IncidentKind, sev: AnalyticsSeverity, affected: number): Partial<Record<ResourceCategory, number>> {
  const s = { critical: 3, high: 2, warning: 1, info: 0 }[sev];
  const out: Partial<Record<ResourceCategory, number>> = {};
  const add = (c: ResourceCategory, n: number) => { const v = Math.round(n); if (v > 0) out[c] = v; };
  if (kind === 'medical') add('ambulance', sev === 'critical' ? 2 : sev === 'high' ? 1 : r() < 0.3 ? 1 : 0);
  if (kind === 'rescue' || kind === 'fire' || kind === 'hazmat_release') add('ambulance', r() < 0.5 ? 1 : 0);
  if (kind === 'rescue') add('rescue_vehicle', 1 + (s > 2 ? 1 : 0) + (r() < 0.3 ? 1 : 0));
  if (kind === 'fire') add('rescue_vehicle', 1 + s / 2);
  if (kind === 'evacuation' || kind === 'hazmat_release') add('rescue_vehicle', r() < 0.6 ? 1 : 0);
  if (kind === 'road_blocked' || kind === 'property_damage') add('rescue_vehicle', r() < 0.25 ? 1 : 0);
  add('medical', kind === 'medical' ? 2 + s * 2.5 : kind === 'rescue' || kind === 'fire' ? 1 + s : r() < 0.3 ? 1 : 0);
  if (kind === 'evacuation' || kind === 'property_damage' || kind === 'utility_outage' || kind === 'welfare_check' || kind === 'rescue') add('water', affected * (kind === 'utility_outage' ? 20 : 15));
  if (kind === 'evacuation' || kind === 'welfare_check' || kind === 'utility_outage' || kind === 'property_damage') add('food', affected * 1.4);
  if (kind === 'road_blocked') add('equipment', 2 + s * 1.5);
  if (kind === 'rescue' || kind === 'fire' || kind === 'property_damage') add('equipment', 3 + s * 3);
  add('personnel', s === 0 ? (r() < 0.4 ? 1 : 0) : s * 2 + 1 + r() * s * 1.5);
  return out;
}

function generateIncidents(model: CommunityModel, now: number, today0: number): AnalyticsIncident[] {
  const r = mulberry32(model.seed);
  const areas = areasOf(model.id);
  const list: AnalyticsIncident[] = [];
  let seq = 0;
  const baselineLoad = model.base * 1.5;
  const mixTable = table<DisasterType>(model.mix);
  const areaShort = areas.map((a) => a.id.split(':')[1]);
  const areaWeights = new Map<string, number[]>();
  const weightsFor = (disaster: DisasterType, ep: number) => {
    const key = `${disaster}|${ep}`;
    let w = areaWeights.get(key);
    if (!w) {
      const affinity = { ...(model.affinity?.[disaster] ?? {}), ...(ep >= 0 ? model.episodes[ep].focus ?? {} : {}) };
      w = areaShort.map((id) => affinity[id] ?? 1);
      areaWeights.set(key, w);
    }
    return w;
  };

  for (let d = 0; d < DAYS; d += 1) {
    const dayStart = today0 - (DAYS - 1 - d) * DAY;
    const weekday = new Date(dayStart).getDay();
    const baseToday = model.base * (weekday === 0 || weekday === 6 ? 0.88 : 1.04) * (0.85 + r() * 0.3);
    const contrib = model.episodes.map((e) => episodeIntensity(e, d));
    const surge = contrib.reduce((n, v) => n + v, 0);
    const count = poisson(r, baseToday + surge);
    const load = 1 + Math.max(0, baseToday + surge - baselineLoad) * 0.03; // busier day = slower service
    const aging = 1 + 0.2 * ((DAYS - 1 - d) / DAYS); // service gets faster over the months
    const surgeShare = surge / Math.max(1, baseToday + surge);

    for (let n = 0; n < count; n += 1) {
      // which driver produced this incident: baseline or one of the active events
      const driver = pickIdx(r, [baseToday, ...contrib]) - 1; // -1 = baseline, otherwise the index of the event
      const episode = driver < 0 ? undefined : model.episodes[driver];
      const disaster = episode ? episode.disaster : draw(r, mixTable);
      const kind = draw(r, KIND_TABLE[disaster]);
      const severity = SEVERITIES[pickIdx(r, SEV_BY_KIND[kind].map((w, i) => (i < 2 ? w * (1 + surgeShare * 0.7) : w)))];

      // time of day (never in the future)
      let at = 0; let ok = false;
      for (let tries = 0; tries < 6 && !ok; tries += 1) {
        const h = pickIdx(r, HOUR_WEIGHT);
        at = dayStart + (h * 60 + Math.floor(r() * 60)) * 60_000;
        ok = at <= now - 60_000;
      }
      if (!ok) continue;

      // where
      const area = areas[pickIdx(r, weightsFor(disaster, driver))];
      const x = clamp(area.x + normal(r) * 6, 2, 98);
      const y = clamp(area.y + normal(r) * 6, 2, 98);

      // times
      const verify = Math.max(1, logn(r, VERIFY_MEDIAN[severity], 0.45) * load * aging);
      const arrive = verify + Math.max(2, logn(r, ARRIVE_MEDIAN[severity], 0.5) * load * aging);
      const done = arrive + Math.max(8, logn(r, WORK_MEDIAN[severity], 0.6) * (0.85 + (load - 1)));
      const elapsed = (now - at) / 60_000;
      const verifyMin = verify <= elapsed ? Math.round(verify * 10) / 10 : null;
      const respondMin = verifyMin !== null && arrive <= elapsed ? Math.round(arrive * 10) / 10 : null;
      const resolveMin = respondMin !== null && done <= elapsed ? Math.round(done) : null;

      // people
      const affected = Math.max(severity === 'info' ? 0 : 1, Math.round(logn(r, AFFECTED_MEDIAN[severity], 0.9) * (AFFECTED_FACTOR[kind] ?? 1)));
      const assistedTotal = respondMin === null ? 0 : Math.round(affected * (0.75 + r() * 0.25));
      const assisted = split(assistedTotal, ASSIST_BY_KIND[kind]);
      const volCount = respondMin === null ? 0 : Math.max(0, Math.round({ critical: 5, high: 3, warning: 1.2, info: 0.4 }[severity] * (0.6 + r() * 0.8) * (1 + surgeShare * 0.3)));
      const volunteers = split(volCount, ROLE_BY_KIND[kind]);

      seq += 1;
      list.push({
        id: `${model.id.slice(0, 2).toUpperCase()}-${String(seq).padStart(4, '0')}`, communityId: model.id, areaId: area.id, disaster, kind, severity,
        reportedAt: at, verifyMin, respondMin, resolveMin, x, y, peopleAffected: affected, assisted, volunteers,
        resources: respondMin === null ? {} : resourcesFor(r, kind, severity, affected),
      });
    }
  }
  return list.sort((a, b) => a.reportedAt - b.reportedAt);
}

/** People in shelters per day: arrivals from evacuation / sheltering, a 2-3 day average stay, spread over shelters in opening order. */
function generateShelters(incidents: AnalyticsIncident[], today0: number, shelters: AnalyticsShelter[], current: Record<string, number>) {
  const arrivals = new Array<number>(DAYS).fill(0);
  for (const i of incidents) {
    const d = Math.floor((startOfDay(i.reportedAt) - (today0 - (DAYS - 1) * DAY)) / DAY);
    // Only serious incidents send people to shelters; routine call-outs do not.
    if (d >= 0 && d < DAYS && (i.severity === 'critical' || i.severity === 'high')) arrivals[d] += i.assisted.evacuated * 0.45 + i.assisted.sheltered * 0.9;
  }
  const demand = new Array<number>(DAYS).fill(0);
  for (let d = 0; d < DAYS; d += 1) demand[d] = (d > 0 ? demand[d - 1] * 0.68 : 0) + arrivals[d] * 0.75;
  const currentTotal = shelters.reduce((n, s) => n + (current[s.id] ?? 0), 0);
  const last = demand[DAYS - 1];
  const scale = currentTotal > 0 && last > 0 ? clamp(currentTotal / last, 0.5, 3) : 1;

  const out: Record<string, number[]> = Object.fromEntries(shelters.map((s) => [s.id, new Array<number>(DAYS).fill(0)]));
  for (let d = 0; d < DAYS; d += 1) {
    // Shelters only open once demand is real; small residual numbers mean none was needed that day.
    let left = demand[d] * scale < 25 ? 0 : Math.round(demand[d] * scale);
    // fill shelters in order up to 85%, then push the rest towards 100%
    for (const pass of [0.85, 1]) {
      for (const s of shelters) {
        const room = Math.max(0, Math.floor(s.capacity * pass) - out[s.id][d]);
        const put = Math.min(room, left);
        out[s.id][d] += put; left -= put;
      }
    }
  }
  // today is the real current state shown by the Dashboard and Shelters pages
  for (const s of shelters) out[s.id][DAYS - 1] = current[s.id] ?? out[s.id][DAYS - 1];
  return out;
}

let cache: AnalyticsData | null = null;

export function getAnalyticsData(): AnalyticsData {
  if (cache) return cache;
  const now = Date.now();
  const today0 = startOfDay(now);
  const incidents = MODELS.flatMap((m) => generateIncidents(m, now, today0));

  const shelters: AnalyticsShelter[] = [];
  const shelterDaily: Record<string, number[]> = {};
  for (const c of COMMUNITY_IDS) {
    const dash = getDashboardData(c);
    const list = dash.shelters.map((s) => ({ id: s.id, communityId: c, name: s.name, capacity: s.capacity }));
    shelters.push(...list);
    Object.assign(shelterDaily, generateShelters(incidents.filter((i) => i.communityId === c), today0, list, Object.fromEntries(dash.shelters.map((s) => [s.id, s.occupancy]))));
  }

  const capacity: AnalyticsData['capacity'] = {};
  for (const c of COMMUNITY_IDS) {
    const cap = Object.fromEntries(RESOURCE_CATEGORIES.map((k) => [k, 0])) as Record<ResourceCategory, number>;
    // Sandbags are consumables rather than deployable rescue equipment, so they are left out of the equipment count.
    for (const line of getInventory(c)) if (line.unit !== 'bags') cap[line.category] += Math.max(0, line.quantity - line.outOfService);
    capacity[c] = cap;
  }

  cache = { firstDay: today0 - (DAYS - 1) * DAY, lastDay: today0, incidents, areas: AREAS, shelters, capacity, shelterDaily };
  return cache;
}

