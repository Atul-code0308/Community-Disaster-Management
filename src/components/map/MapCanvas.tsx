import { useMemo, type ReactNode } from 'react';
import { LocateFixed } from 'lucide-react';
import { HAZARD_META } from '@/components/dashboard/meta';
import type { FeatureKind, FeatureRef, LatLng, MapDataset } from '@/data/mapTypes';
import type { VisibleFeatures } from '@/lib/mapFilters';
import { relativeTime } from '@/lib/time';
import { cn } from '@/lib/cn';
import { centroid, midpoint, pathD, smoothD, UNITS_PER_M, type Projection, type Pt } from './geo';
import { MapMarker } from './MapMarker';
import { FACILITY_STATUS, LAYER_META, shelterTone, TEAM_STATUS } from './mapMeta';
import type { useMapView } from './useMapView';

export type MapViewApi = ReturnType<typeof useMapView>;

interface MapCanvasProps {
  data: MapDataset;
  proj: Projection;
  visible: VisibleFeatures;
  mv: MapViewApi;
  selected: FeatureRef | null;
  onSelect: (ref: FeatureRef | null) => void;
  showStreetLabels: boolean;
  userPosition: LatLng | null;
  now: number;
  children?: ReactNode;
}

const ZONE_CLASS: Record<string, string> = { flood_zone: 'flood', fire_zone: 'fire', evacuation_zone: 'evac', safe_zone: 'safe' };
const SEV_Z = { critical: 40, high: 30, warning: 20, info: 10 } as const;

/** Precomputed world-space geometry for one dataset (so panning only moves a transform). */
function useScene(data: MapDataset, proj: Projection) {
  return useMemo(() => {
    const W = (p: LatLng) => proj.toWorld(p);
    const { base } = data;
    const zoneGeo = new Map(data.zones.map((z) => { const pts = z.ring.map(W); return [z.id, { d: pathD(pts, true), c: centroid(pts) }]; }));
    const roadGeo = new Map(data.roads.map((r) => { const pts = r.path.map(W); return [r.id, { d: pathD(pts), mid: midpoint(pts) }]; }));
    return {
      water: base.water.map((r) => pathD(r.map(W), true)),
      parks: base.parks.map((r) => smoothD(r.map(W), true)),
      contours: base.contours.map((r) => smoothD(r.map(W), true)),
      minor: base.minorRoads.map((r) => pathD(r.map(W))).join(''),
      major: base.majorRoads.filter((r) => !r.bridge).map((r) => ({ name: r.name, d: pathD(r.path.map(W)), mid: midpoint(r.path.map(W)) })),
      bridges: base.majorRoads.filter((r) => r.bridge).map((r) => pathD(r.path.map(W))),
      labels: base.labels.map((l) => ({ ...l, p: W(l.at) })),
      zoneGeo, roadGeo,
    };
  }, [data, proj]);
}

function niceScale(metersPerPx: number, maxPx = 120) {
  const steps = [20, 50, 100, 200, 500, 1000, 2000, 5000];
  const m = [...steps].reverse().find((s) => s / metersPerPx <= maxPx) ?? steps[0];
  return { px: m / metersPerPx, label: m >= 1000 ? `${m / 1000} km` : `${m} m` };
}

export function MapCanvas({ data, proj, visible, mv, selected, onSelect, showStreetLabels, userPosition, now, children }: MapCanvasProps) {
  const { view, size, toScreen, wasDragged, containerProps } = mv;
  const scene = useScene(data, proj);
  const { k, tx, ty } = view;
  const isSel = (kind: FeatureKind, id: string) => selected?.kind === kind && selected.id === id;
  const pick = (kind: FeatureKind, id: string) => () => { if (!wasDragged()) onSelect({ kind, id }); };
  const showAllLabels = k >= 1.7;
  const pat = 9 / k;

  // Cull markers outside the viewport (+margin).
  const on = (p: Pt) => { const s = toScreen(p); return s.x > -70 && s.y > -70 && s.x < size.w + 70 && s.y < size.h + 70 ? s : null; };
  const markers: ReactNode[] = [];

  visible.zones.forEach((z) => {
    // Name pills only when zoomed in enough to read them (or when selected); the zone itself stays tappable and searchable.
    if (k < 0.62 && !isSel(z.kind, z.id)) return;
    const g = scene.zoneGeo.get(z.id); const s = g && on(g.c); if (!s) return;
    const I = LAYER_META[z.kind].icon;
    markers.push(
      <button key={`z-${z.id}`} type="button" className={cn('zone-pill', `zone-pill--${ZONE_CLASS[z.kind]}`, isSel(z.kind, z.id) && 'is-selected')} style={{ transform: `translate(${s.x}px, ${s.y}px)`, zIndex: isSel(z.kind, z.id) ? 60 : 2 }}
        aria-label={`${LAYER_META[z.kind].label}: ${z.name}`} aria-pressed={isSel(z.kind, z.id)} onClick={pick(z.kind, z.id)}>
        <I size={14} strokeWidth={2.4} aria-hidden="true" /><span>{z.name}</span>
      </button>,
    );
  });
  visible.roads.forEach((r) => {
    const g = scene.roadGeo.get(r.id); const s = g && on(g.mid); if (!s) return;
    markers.push(<MapMarker key={`r-${r.id}`} x={s.x} y={s.y} icon={LAYER_META.blocked_road.icon} shape="octagon" tone={r.severity} z={3 + SEV_Z[r.severity] / 10} selected={isSel('blocked_road', r.id)}
      label={`Blocked road: ${r.name}, ${r.severity} severity`} caption={r.name} showLabel={showAllLabels} onClick={pick('blocked_road', r.id)} />);
  });
  visible.facilities.forEach((f) => {
    const s = on(proj.toWorld(f.position)); if (!s) return;
    markers.push(<MapMarker key={`f-${f.id}`} x={s.x} y={s.y} icon={LAYER_META[f.kind].icon} shape="hex" tone="primary" z={8} selected={isSel(f.kind, f.id)}
      dot={f.status === 'operational' ? undefined : FACILITY_STATUS[f.status].status}
      label={`${LAYER_META[f.kind].label}: ${f.name}, ${FACILITY_STATUS[f.status].label}`} caption={f.name} showLabel={showAllLabels} onClick={pick(f.kind, f.id)} />);
  });
  visible.shelters.forEach((sh) => {
    const s = on(proj.toWorld(sh.position)); if (!s) return;
    const tone = shelterTone(sh);
    markers.push(<MapMarker key={`s-${sh.id}`} x={s.x} y={s.y} icon={LAYER_META.shelter.icon} shape="square" tone={tone.status} z={12} selected={isSel('shelter', sh.id)}
      label={`Shelter: ${sh.name}, ${tone.label}${sh.open ? `, ${Math.max(0, sh.capacity - sh.occupancy)} spaces free` : ''}`}
      caption={sh.open ? `${sh.name} · ${sh.occupancy}/${sh.capacity}` : `${sh.name} · standby`} showLabel={showAllLabels} onClick={pick('shelter', sh.id)} />);
  });
  visible.teams.forEach((t) => {
    const s = on(proj.toWorld(t.position)); if (!s) return;
    const active = TEAM_STATUS[t.status].active;
    markers.push(<MapMarker key={`t-${t.id}`} x={s.x} y={s.y} icon={LAYER_META.team.icon} shape="diamond" tone="info" hollow={!active} z={16} selected={isSel('team', t.id)}
      label={`Response team: ${t.name}, ${TEAM_STATUS[t.status].label}`} caption={t.name} showLabel={showAllLabels} onClick={pick('team', t.id)} />);
  });
  visible.incidents.forEach((i) => {
    const s = on(proj.toWorld(i.position)); if (!s) return;
    const resolved = i.stage === 'resolved';
    markers.push(<MapMarker key={`i-${i.id}`} x={s.x} y={s.y} icon={HAZARD_META[i.category].icon} shape="circle" tone={resolved ? 'inactive' : i.severity} muted={resolved}
      pulse={i.severity === 'critical' && !resolved} z={20 + SEV_Z[i.severity] + (resolved ? -30 : 0)} selected={isSel('incident', i.id)}
      label={`Incident ${i.id}: ${i.type}, ${resolved ? 'resolved' : `${i.severity} severity`}, ${i.location}, reported ${relativeTime(i.reportedAt, now)}`}
      caption={`${i.type}${resolved ? ' (resolved)' : ''}`} showLabel={showAllLabels} onClick={pick('incident', i.id)} />);
  });

  const user = userPosition ? on(proj.toWorld(userPosition)) : null;
  const scale = niceScale(1 / (UNITS_PER_M * k));

  return (
    <div className="mapview" {...containerProps} role="region" aria-label="Interactive demo map. Drag to pan, scroll or pinch to zoom. Arrow keys pan, plus and minus zoom, 0 resets.">
      <svg className="mapview__svg" width={size.w} height={size.h} aria-hidden="true" focusable="false">
        <defs>
          <pattern id="pat-flood" width={pat} height={pat} patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><line x1="0" y1="0" x2="0" y2={pat} className="pat pat--flood" strokeWidth="2" /></pattern>
          <pattern id="pat-fire" width={pat} height={pat} patternUnits="userSpaceOnUse"><path d={`M0 0L${pat} ${pat}M${pat} 0L0 ${pat}`} className="pat pat--fire" strokeWidth="1.6" /></pattern>
          <pattern id="pat-evac" width={pat * 1.4} height={pat * 1.4} patternUnits="userSpaceOnUse"><circle cx={pat * 0.7} cy={pat * 0.7} r="1.5" className="pat-dot pat-dot--evac" /></pattern>
        </defs>
        <g transform={`translate(${tx} ${ty}) scale(${k})`}>
          <rect x={-4000} y={-4000} width={9000} height={9000} className="bm-land" />
          {scene.parks.map((d, i) => <path key={`p${i}`} d={d} className="bm-park" />)}
          {scene.contours.map((d, i) => <path key={`c${i}`} d={d} className="bm-contour" vectorEffect="non-scaling-stroke" />)}
          <path d={scene.minor} className="bm-road-casing bm-road-casing--minor" /><path d={scene.minor} className="bm-road bm-road--minor" />
          {scene.water.map((d, i) => <path key={`w${i}`} d={d} className="bm-water" />)}
          {scene.major.map((r, i) => <path key={`mc${i}`} d={r.d} className="bm-road-casing bm-road-casing--major" />)}
          {scene.bridges.map((d, i) => <path key={`bc${i}`} d={d} className="bm-road-casing bm-road-casing--bridge" />)}
          {scene.major.map((r, i) => <path key={`m${i}`} d={r.d} className="bm-road bm-road--major" />)}
          {scene.bridges.map((d, i) => <path key={`b${i}`} d={d} className="bm-road bm-road--major" />)}
          {visible.zones.map((z) => {
            const g = scene.zoneGeo.get(z.id)!; const c = ZONE_CLASS[z.kind];
            return (
              <g key={z.id} className={cn('zone', `zone--${c}`, z.order && `zone--${z.order}`, z.severity && `zone--sev-${z.severity}`, isSel(z.kind, z.id) && 'is-selected')} onClick={pick(z.kind, z.id)}>
                <path d={g.d} className="zone__fill" /><path d={g.d} className="zone__hatch" style={c === 'safe' ? undefined : { fill: `url(#pat-${c})` }} />
                <path d={g.d} className="zone__edge" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
          {visible.roads.map((r) => { const g = scene.roadGeo.get(r.id)!; return (
            <g key={r.id} className={cn('blocked', `blocked--${r.severity}`, isSel('blocked_road', r.id) && 'is-selected')} onClick={pick('blocked_road', r.id)}>
              <path d={g.d} className="blocked__casing" /><path d={g.d} className="blocked__line" vectorEffect="non-scaling-stroke" /><path d={g.d} className="blocked__hit" />
            </g>); })}
        </g>
      </svg>

      <div className="mapview__labels" aria-hidden="true">
        {scene.labels.map((l, i) => { const s = on(l.p); return s && <span key={i} className={`maplabel maplabel--${l.kind}`} style={{ transform: `translate(${s.x}px, ${s.y}px)` }}>{l.text}</span>; })}
        {showStreetLabels && k >= 1.3 && scene.major.map((r, i) => { const s = on(r.mid); return s && <span key={`st${i}`} className="maplabel maplabel--street" style={{ transform: `translate(${s.x}px, ${s.y}px)` }}>{r.name}</span>; })}
      </div>

      <div className="mapview__markers">
        {markers}
        {user && <span className="you-are-here" style={{ transform: `translate(${user.x}px, ${user.y}px)` }} role="img" aria-label="Your location (simulated for the demo)"><LocateFixed size={16} aria-hidden="true" /><b>You</b></span>}
      </div>

      <div className="scalebar" aria-hidden="true"><span className="scalebar__bar" style={{ width: scale.px }} />{scale.label}</div>
      {children}
    </div>
  );
}
