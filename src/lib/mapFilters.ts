import type { Severity } from '@/data/dashboardTypes';
import type { FeatureKind, FeatureRef, MapDataset, MapFeature, MapFilter, SeverityFilter } from '@/data/mapTypes';
import { FILTER_META, LAYER_META } from '@/components/map/mapMeta';
import { HAZARD_META, STAGE_META } from '@/components/dashboard/meta';
import { bySeverity } from '@/lib/dashboard';

export interface MapFilterState {
  filter: MapFilter;
  severity: SeverityFilter;
  /** Layers the user switched off in the Layers panel (on top of the chip filter). */
  hiddenKinds: FeatureKind[];
  showResolved: boolean;
}
export const DEFAULT_FILTERS: MapFilterState = { filter: 'all', severity: 'all', hiddenKinds: [], showResolved: false };

export interface VisibleFeatures {
  incidents: MapDataset['incidents']; shelters: MapDataset['shelters']; zones: MapDataset['zones'];
  facilities: MapDataset['facilities']; teams: MapDataset['teams']; roads: MapDataset['roads'];
}

export const featureKey = (f: FeatureRef) => `${f.kind}:${f.id}`;

/** Severity only exists on hazards (incidents, hazard zones, blocked roads); other features are never hidden by it. */
export function featureSeverity(f: MapFeature): Severity | undefined {
  return 'severity' in f ? f.severity : undefined;
}

export function allFeatures(d: MapDataset): MapFeature[] {
  return [...d.incidents, ...d.shelters, ...d.zones, ...d.facilities, ...d.teams, ...d.roads];
}

/** Is this feature currently shown? Single rule used by the map, counts and "reveal on search". */
export function isVisible(f: MapFeature, s: MapFilterState): boolean {
  if (!FILTER_META[s.filter].kinds.includes(f.kind)) return false;
  if (s.hiddenKinds.includes(f.kind)) return false;
  if (f.kind === 'incident' && f.stage === 'resolved' && !s.showResolved) return false;
  const sev = featureSeverity(f);
  if (s.severity !== 'all' && sev && sev !== s.severity) return false;
  return true;
}

export function visibleFeatures(d: MapDataset, s: MapFilterState): VisibleFeatures {
  const v = <T extends MapFeature>(list: T[]) => list.filter((f) => isVisible(f, s));
  return { incidents: v(d.incidents), shelters: v(d.shelters), zones: v(d.zones), facilities: v(d.facilities), teams: v(d.teams), roads: v(d.roads) };
}

export const countVisible = (v: VisibleFeatures) => v.incidents.length + v.shelters.length + v.zones.length + v.facilities.length + v.teams.length + v.roads.length;

/** How many features each chip would show right now (respecting severity, layers and resolved toggle). */
export function filterCounts(d: MapDataset, s: MapFilterState): Record<MapFilter, number> {
  const feats = allFeatures(d);
  const out = {} as Record<MapFilter, number>;
  (Object.keys(FILTER_META) as MapFilter[]).forEach((k) => { out[k] = feats.filter((f) => isVisible(f, { ...s, filter: k })).length; });
  return out;
}

export function findFeature(d: MapDataset, ref: FeatureRef | null): MapFeature | undefined {
  return ref ? allFeatures(d).find((f) => f.kind === ref.kind && f.id === ref.id) : undefined;
}

export const featureName = (f: MapFeature): string => (f.kind === 'incident' ? `${f.id} · ${f.type}` : f.name);
export function featureSubtitle(f: MapFeature): string {
  switch (f.kind) {
    case 'incident': return `${f.location} · ${HAZARD_META[f.category].label} · ${STAGE_META[f.stage].label}`;
    case 'shelter': case 'hospital': case 'police': case 'fire_station': return f.address;
    case 'team': return f.note;
    case 'blocked_road': return f.reason;
    default: return f.summary;
  }
}

/** Case-insensitive match on id, name, location, address and type. Best matches first. */
export function searchFeatures(d: MapDataset, query: string, limit = 8): MapFeature[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hay = (f: MapFeature) => [f.id, featureName(f), featureSubtitle(f), 'location' in f ? f.location : '', LAYER_META[f.kind].label].join(' ').toLowerCase();
  return allFeatures(d)
    .map((f) => ({ f, text: hay(f) }))
    .filter(({ text }) => text.includes(q))
    .map(({ f, text }) => ({ f, score: (featureName(f).toLowerCase().includes(q) || f.id.toLowerCase() === q ? 0 : 2) + (text.indexOf(q) < 20 ? 0 : 1) }))
    .sort((a, b) => {
      const sa = featureSeverity(a.f), sb = featureSeverity(b.f);
      return a.score - b.score || (sa && sb ? bySeverity({ severity: sa }, { severity: sb }) : 0);
    })
    .slice(0, limit).map((x) => x.f);
}
