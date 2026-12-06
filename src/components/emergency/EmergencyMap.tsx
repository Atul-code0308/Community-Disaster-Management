import { useMemo, useState } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MapCanvas } from '@/components/map/MapCanvas';
import { makeProjection } from '@/components/map/geo';
import { FILTER_META } from '@/components/map/mapMeta';
import { useMapView } from '@/components/map/useMapView';
import { StatusBadge } from '@/components/ui';
import { getMapData } from '@/data/mapData';
import type { FeatureRef, MapFilter } from '@/data/mapTypes';
import { useNow } from '@/hooks/useNow';
import { useCommunity } from '@/layout/CommunityContext';
import { cn } from '@/lib/cn';
import { DEFAULT_FILTERS, featureName, featureSubtitle, filterCounts, findFeature, visibleFeatures } from '@/lib/mapFilters';
import { applyShelterOps } from '@/lib/shelterCore';
import { useResponseStore } from '@/store/ResponseStore';

const CHIPS: MapFilter[] = ['all', 'incidents', 'shelters', 'teams'];

/** Compact Live Map for the Emergency overview: same data, renderer and shelter changes as /live-map, with only the filters that matter in a crisis. */
export function EmergencyMap() {
  const { community } = useCommunity();
  const baseData = useMemo(() => getMapData(community.id), [community.id]);
  const { shelterOps } = useResponseStore();
  const data = useMemo(() => ({ ...baseData, shelters: baseData.shelters.map((s) => applyShelterOps(s, shelterOps[s.id])) }), [baseData, shelterOps]);
  const proj = useMemo(() => makeProjection(baseData.center, baseData.halfWidthM, baseData.halfHeightM), [baseData]);
  const now = useNow();
  const [filter, setFilter] = useState<MapFilter>('all');
  const [selected, setSelected] = useState<FeatureRef | null>(null);

  const fs = useMemo(() => ({ ...DEFAULT_FILTERS, filter }), [filter]);
  const visible = useMemo(() => visibleFeatures(data, fs), [data, fs]);
  const counts = useMemo(() => filterCounts(data, DEFAULT_FILTERS), [data]);
  const fitPoints = useMemo(() => {
    const open = data.incidents.filter((i) => i.stage !== 'resolved').map((i) => i.position);
    const shelters = data.shelters.filter((s) => s.open).map((s) => s.position);
    return [...open, ...shelters].map((p) => proj.toWorld(p));
  }, [data, proj]);
  const mv = useMapView(proj.world, fitPoints, community.id);
  const feature = findFeature(data, selected);

  return (
    <div className="livemap emap">
      <div className="emap__chips" role="group" aria-label="Map filter">
        {CHIPS.map((k) => (
          <button key={k} type="button" className={cn('chip-btn', filter === k && 'is-active')} aria-pressed={filter === k} onClick={() => { setFilter(k); setSelected(null); }}>
            {FILTER_META[k].label}<span className="chip-btn__count">{counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="livemap__stage emap__stage">
        <MapCanvas data={data} proj={proj} visible={visible} mv={mv} selected={selected} onSelect={setSelected} showStreetLabels={false} userPosition={null} now={now} />
        <span className="livemap__chip" aria-hidden="true">DEMO DATA</span>
        <div className="mapctl" role="toolbar" aria-label="Map zoom" aria-orientation="vertical" onPointerDown={(e) => e.stopPropagation()}>
          <div className="mapctl__group">
            <button type="button" className="mapctl__btn" onClick={() => mv.zoomBy(1.5)} aria-label="Zoom in"><Plus size={20} aria-hidden="true" /></button>
            <button type="button" className="mapctl__btn" onClick={() => mv.zoomBy(1 / 1.5)} aria-label="Zoom out"><Minus size={20} aria-hidden="true" /></button>
            <button type="button" className="mapctl__btn" onClick={() => mv.fit(fitPoints, true)} aria-label="Show all open incidents and shelters"><Maximize size={19} aria-hidden="true" /></button>
          </div>
        </div>
      </div>
      <div className="emap__selected" aria-live="polite">
        {feature ? (
          <>
            <div>
              <p className="emap__selected-name">{featureName(feature)}</p>
              <p className="emap__selected-sub">{featureSubtitle(feature)}</p>
            </div>
            {'severity' in feature && feature.kind === 'incident' && <StatusBadge status={feature.severity} size="sm" />}
            <Link className="btn btn--secondary btn--sm" to={feature.kind === 'shelter' ? `/live-map?shelter=${feature.id}` : '/live-map'}>Open on Live Map</Link>
          </>
        ) : <p className="emap__hint">Select a marker for details. Drag to move, use + and − to zoom.</p>}
      </div>
    </div>
  );
}
