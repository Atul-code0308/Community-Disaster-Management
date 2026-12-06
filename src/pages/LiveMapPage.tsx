import LiveDatabaseMap from '@/components/map/LiveDatabaseMap';
import {incidentDemoMode} from '@/lib/incidentBackend';
import {useAuth} from '@/layout/AuthContext';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Info, SearchX } from 'lucide-react';
import { DetailPanel, type SheetState } from '@/components/map/DetailPanel';
import { featurePoint } from '@/components/map/featurePoint';
import { makeProjection, ptInBounds } from '@/components/map/geo';
import { MapCanvas } from '@/components/map/MapCanvas';
import { LayersPanel, LegendPanel, MapControls, type MapPanel } from '@/components/map/MapControls';
import { MapSearch } from '@/components/map/MapSearch';
import { MapToolbar } from '@/components/map/MapToolbar';
import { KIND_ORDER } from '@/components/map/mapMeta';
import { useMapView } from '@/components/map/useMapView';
import { Button } from '@/components/ui';
import { getMapData } from '@/data/mapData';
import type { FeatureKind, FeatureRef, LatLng, MapFeature } from '@/data/mapTypes';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { useCommunity } from '@/layout/CommunityContext';
import { applyShelterOps } from '@/lib/shelterCore';
import { useResponseStore } from '@/store/ResponseStore';
import { PageContainer } from '@/layout/PageContainer';
import { cn } from '@/lib/cn';
import { allFeatures, countVisible, DEFAULT_FILTERS, filterCounts, findFeature, isVisible, visibleFeatures, type MapFilterState } from '@/lib/mapFilters';

/**
 * Live Map — incidents, hazard zones, shelters, facilities, teams and blocked roads for the selected community.
 * DEMO DATA ONLY. The map surface is a self-contained SVG/HTML renderer (no tile provider needed); swap `MapCanvas`
 * + `useMapView` for Leaflet / Mapbox / Google Maps later — the data (real lat/lng) and every panel stay the same.
 */
function DemoLiveMapPage() {
  const { community } = useCommunity();
  const baseData = useMemo(() => getMapData(community.id), [community.id]);
  // Shelter Management changes (occupancy, open/closed) are shown here too; the map itself is not reset by them.
  const { shelterOps } = useResponseStore();
  const data = useMemo(() => ({ ...baseData, shelters: baseData.shelters.map((s) => applyShelterOps(s, shelterOps[s.id])) }), [baseData, shelterOps]);
  const proj = useMemo(() => makeProjection(baseData.center, baseData.halfWidthM, baseData.halfHeightM), [baseData]);
  const now = useNow();
  const isMobile = useMediaQuery('(max-width: 767px)');

  const [fs, setFs] = useState<MapFilterState>(DEFAULT_FILTERS);
  const [selected, setSelected] = useState<FeatureRef | null>(null);
  const [panel, setPanel] = useState<MapPanel>(null);
  const [sheet, setSheet] = useState<SheetState>('half');
  const [streetLabels, setStreetLabels] = useState(true);
  const [user, setUser] = useState<LatLng | null>(null);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  // Initial view: every open incident + open shelter on desktop; only the urgent ones on small screens (otherwise markers crowd).
  const fitPoints = useMemo(() => {
    const open = data.incidents.filter((i) => i.stage !== 'resolved');
    const urgent = open.filter((i) => i.severity === 'critical' || i.severity === 'high');
    const pts = isMobile && urgent.length ? urgent.map((i) => i.position) : [...open.map((i) => i.position), ...data.shelters.filter((s) => s.open).map((s) => s.position)];
    return (pts.length ? pts : data.shelters.map((s) => s.position)).map((p) => proj.toWorld(p));
  }, [data, proj, isMobile]);

  const mv = useMapView(proj.world, fitPoints, community.id);
  const visible = useMemo(() => visibleFeatures(data, fs), [data, fs]);
  const shown = countVisible(visible);
  const chipCounts = useMemo(() => filterCounts(data, fs), [data, fs]);
  const kindCounts = useMemo(() => {
    const out = Object.fromEntries(KIND_ORDER.map((k) => [k, 0])) as Record<FeatureKind, number>;
    allFeatures(data).forEach((f) => { if (!(f.kind === 'incident' && f.stage === 'resolved' && !fs.showResolved)) out[f.kind] += 1; });
    return out;
  }, [data, fs.showResolved]);
  const selectedFeature = findFeature(data, selected);
  const sheetMode = isMobile;

  const say = useCallback((msg: string) => {
    setToast(msg); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), 6500);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Switching community = fresh map.
  useEffect(() => { setSelected(null); setUser(null); setPanel(null); setToast(null); }, [baseData]);

  /** Space covered by the detail panel / sheet, so selected items are centered in the visible part of the map. */
  const coverPad = useCallback((open: boolean) => {
    if (!open) return {};
    return sheetMode ? { bottom: mv.size.h * 0.56 } : { right: Math.min(400, mv.size.w * 0.44) + 24 };
  }, [mv.size, sheetMode]);

  const select = useCallback((ref: FeatureRef | null) => {
    setSelected(ref);
    if (!ref) return;
    setSheet('half'); if (sheetMode) setPanel(null);
    const f = findFeature(data, ref); if (!f) return;
    const isArea = f.kind.endsWith('_zone');
    mv.flyTo(featurePoint(f, proj), isArea ? undefined : Math.max(mv.view.k, 1.3), coverPad(true));
  }, [data, proj, mv, coverPad, sheetMode]);

  // Deep link from Shelters: /live-map?shelter=S-1 selects that shelter once the map has a size.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('shelter');
    if (!id || mv.size.w === 0) return;
    if (data.shelters.some((s) => s.id === id)) select({ kind: 'shelter', id });
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [mv.size.w, data, select]);

  const pickFromSearch = (f: MapFeature) => {
    if (!isVisible(f, fs)) {
      setFs((p) => ({ ...DEFAULT_FILTERS, showResolved: p.showResolved || (f.kind === 'incident' && f.stage === 'resolved') }));
      say('Filters were reset so the result is visible on the map.');
    }
    select({ kind: f.kind, id: f.id });
  };

  const locate = () => {
    if (locating) return;
    setLocating(true);
    let settled = false; // first outcome wins; late browser callbacks are ignored
    let watchdog: number | undefined;
    const finish = (p: LatLng, msg: string) => {
      if (settled) return; settled = true; window.clearTimeout(watchdog);
      setUser(p); setLocating(false); say(msg); mv.flyTo(proj.toWorld(p), Math.max(mv.view.k, 1.2), coverPad(!!selectedFeature));
    };
    const simulate = (why: string) => finish(data.demoUserPosition, `${why} Showing a simulated position for the demo.`);
    if (!('geolocation' in navigator)) { simulate('Location is not available on this device.'); return; }
    // The API's own timeout only starts after permission is granted, so an unanswered prompt would hang forever.
    watchdog = window.setTimeout(() => simulate('Location did not respond in time.'), 8000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const ll = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (ptInBounds(proj.toWorld(ll), proj.world.w, proj.world.h)) finish(ll, 'Showing your current location.');
        else simulate('Your device is outside this demo map’s fictional area.');
      },
      (err) => simulate(err.code === err.PERMISSION_DENIED ? 'Location permission was not granted.' : 'Your location could not be determined.'),
      { timeout: 6000, maximumAge: 60_000 },
    );
  };

  const fitAll = () => mv.fit(fitPoints, true, coverPad(!!selectedFeature));
  const onStageKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (panel) setPanel(null); else if (selected) setSelected(null);
  };
  const resetFilters = () => setFs((p) => ({ ...DEFAULT_FILTERS, showResolved: p.showResolved }));

  return (
    <PageContainer width="wide" title="Live Map" description="Incidents, hazard zones, shelters, services and response teams for your community.">
      <div className="livemap">
        <div className="livemap__demo" role="note"><Info size={18} aria-hidden="true" /><p><strong>Demo data.</strong> <span className="livemap__demo-long">Every incident, place and number on this map is simulated. Do not use it for real decisions.</span><span className="livemap__demo-short">All information is simulated.</span></p></div>

        <MapToolbar filter={fs.filter} onFilter={(filter) => setFs((p) => ({ ...p, filter }))} severity={fs.severity} onSeverity={(severity) => setFs((p) => ({ ...p, severity }))} counts={chipCounts} shown={shown} />

        <div className={cn('livemap__stage', selectedFeature && !sheetMode && 'has-detail')} onKeyDown={onStageKey}>
          <MapCanvas data={data} proj={proj} visible={visible} mv={mv} selected={selected} onSelect={select} showStreetLabels={streetLabels} userPosition={user} now={now} />

          <div className="livemap__search"><MapSearch data={data} onPick={pickFromSearch} /></div>
          <span className="livemap__chip" aria-hidden="true">DEMO DATA</span>

          <MapControls panel={panel} onPanel={setPanel} onZoomIn={() => mv.zoomBy(1.5)} onZoomOut={() => mv.zoomBy(1 / 1.5)} onFit={fitAll} onLocate={locate} locating={locating} located={!!user} />
          {panel === 'layers' && (
            <LayersPanel hiddenKinds={fs.hiddenKinds} counts={kindCounts} showResolved={fs.showResolved} streetLabels={streetLabels} chipFilterActive={fs.filter !== 'all'}
              onToggleKind={(k) => setFs((p) => ({ ...p, hiddenKinds: p.hiddenKinds.includes(k) ? p.hiddenKinds.filter((x) => x !== k) : [...p.hiddenKinds, k] }))}
              onResolved={(showResolved) => setFs((p) => ({ ...p, showResolved }))} onStreetLabels={setStreetLabels}
              onShowAll={() => setFs((p) => ({ ...p, filter: 'all', hiddenKinds: [] }))} onClose={() => setPanel(null)} />
          )}
          {panel === 'legend' && <LegendPanel onClose={() => setPanel(null)} />}

          {shown === 0 && (
            <div className="livemap__empty" role="status">
              <SearchX size={26} aria-hidden="true" /><p><strong>Nothing matches these filters</strong></p><p>Try a different severity, filter or layer.</p>
              <Button size="sm" variant="primary" onClick={resetFilters}>Reset filters</Button>
            </div>
          )}

          {toast && <p className="livemap__toast" role="status">{toast}</p>}

          {selectedFeature && (
            <DetailPanel feature={selectedFeature} data={data} now={now} mode={sheetMode ? 'sheet' : 'panel'} sheet={sheet} onSheet={setSheet} onClose={() => setSelected(null)} />
          )}
        </div>
      </div>
    </PageContainer>
  );
}

export default function LiveMapPage(){const {session,membership}=useAuth();return incidentDemoMode?<DemoLiveMapPage/>:<LiveDatabaseMap key={`${session?.user.id}:${membership?.community_id}:${membership?.role}:${membership?.account_status}`}/>;}
