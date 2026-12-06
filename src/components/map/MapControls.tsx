import type { ReactNode } from 'react';
import { Layers, ListChecks, LocateFixed, Minus, Plus, Maximize, X } from 'lucide-react';
import type { FeatureKind } from '@/data/mapTypes';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui';
import { KIND_ORDER, LAYER_META } from './mapMeta';

export type MapPanel = 'layers' | 'legend' | null;

interface MapControlsProps {
  panel: MapPanel; onPanel: (p: MapPanel) => void;
  onZoomIn: () => void; onZoomOut: () => void; onFit: () => void; onLocate: () => void; locating: boolean; located: boolean;
}

/** Right-hand control stack: zoom, fit, current location, layers, legend. */
export function MapControls({ panel, onPanel, onZoomIn, onZoomOut, onFit, onLocate, locating, located }: MapControlsProps) {
  const toggle = (p: Exclude<MapPanel, null>) => onPanel(panel === p ? null : p);
  return (
    <div className="mapctl" role="toolbar" aria-label="Map controls" aria-orientation="vertical" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mapctl__group">
        <button type="button" className="mapctl__btn" onClick={onZoomIn} aria-label="Zoom in"><Plus size={20} aria-hidden="true" /></button>
        <button type="button" className="mapctl__btn" onClick={onZoomOut} aria-label="Zoom out"><Minus size={20} aria-hidden="true" /></button>
      </div>
      <div className="mapctl__group">
        <button type="button" className="mapctl__btn" onClick={onFit} aria-label="Reset view to the active area"><Maximize size={19} aria-hidden="true" /></button>
        <button type="button" className={cn('mapctl__btn', located && 'is-on')} onClick={onLocate} disabled={locating} aria-label="Show my current location" aria-busy={locating}><LocateFixed size={19} aria-hidden="true" /></button>
      </div>
      <div className="mapctl__group">
        <button type="button" className={cn('mapctl__btn', panel === 'layers' && 'is-on')} onClick={() => toggle('layers')} aria-label="Layers" aria-expanded={panel === 'layers'} aria-controls="map-panel"><Layers size={19} aria-hidden="true" /></button>
        <button type="button" className={cn('mapctl__btn', panel === 'legend' && 'is-on')} onClick={() => toggle('legend')} aria-label="Legend" aria-expanded={panel === 'legend'} aria-controls="map-panel"><ListChecks size={19} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

interface PopoverProps { title: string; onClose: () => void; children: ReactNode }
function Popover({ title, onClose, children }: PopoverProps) {
  return (
    <section id="map-panel" className="mappop" aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
      <header className="mappop__head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}><X size={18} aria-hidden="true" /></button></header>
      <div className="mappop__body">{children}</div>
    </section>
  );
}

interface LayersPanelProps {
  hiddenKinds: FeatureKind[]; onToggleKind: (k: FeatureKind) => void;
  counts: Record<FeatureKind, number>;
  showResolved: boolean; onResolved: (v: boolean) => void;
  streetLabels: boolean; onStreetLabels: (v: boolean) => void;
  chipFilterActive: boolean; onClose: () => void; onShowAll: () => void;
}

export function LayersPanel({ hiddenKinds, onToggleKind, counts, showResolved, onResolved, streetLabels, onStreetLabels, chipFilterActive, onClose, onShowAll }: LayersPanelProps) {
  return (
    <Popover title="Layers" onClose={onClose}>
      {chipFilterActive && <p className="mappop__note">A filter chip is limiting what is shown. <button type="button" className="linklike" onClick={onShowAll}>Show all layers</button></p>}
      <ul className="layerlist">
        {KIND_ORDER.map((k) => {
          const { icon: Icon, plural } = LAYER_META[k]; const on = !hiddenKinds.includes(k); const id = `layer-${k}`;
          return (
            <li key={k}>
              <label htmlFor={id} className="layerlist__row">
                <input id={id} type="checkbox" checked={on} onChange={() => onToggleKind(k)} />
                <Icon size={18} aria-hidden="true" /><span className="layerlist__name">{plural}</span><Badge className="layerlist__n">{counts[k]}</Badge>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mappop__sep" />
      <label className="layerlist__row"><input type="checkbox" checked={showResolved} onChange={(e) => onResolved(e.target.checked)} /><span className="layerlist__name">Show resolved incidents</span></label>
      <label className="layerlist__row"><input type="checkbox" checked={streetLabels} onChange={(e) => onStreetLabels(e.target.checked)} /><span className="layerlist__name">Street names (when zoomed in)</span></label>
    </Popover>
  );
}

export function LegendPanel({ onClose }: { onClose: () => void }) {
  const sev = [['critical', 'Critical'], ['high', 'High'], ['warning', 'Warning'], ['info', 'Information'], ['inactive', 'Resolved']] as const;
  return (
    <Popover title="Legend" onClose={onClose}>
      <h3 className="mappop__h">Severity (incidents, hazard zones, roads)</h3>
      <ul className="legend-sev">{sev.map(([s, label]) => <li key={s}><span className={`legend-dot legend-dot--${s}`} aria-hidden="true" />{label}</li>)}</ul>
      <h3 className="mappop__h">Map features</h3>
      <ul className="legend-list">
        {KIND_ORDER.map((k) => {
          const { icon: Icon, label, legend, shape } = LAYER_META[k];
          const zone = k === 'flood_zone' || k === 'fire_zone' || k === 'evacuation_zone' || k === 'safe_zone';
          return (
            <li key={k}>
              {zone ? <span className={`legend-swatch legend-swatch--${k}`} aria-hidden="true"><Icon size={14} /></span>
                : <span className={`mk-legend mk--${shape} mk--${k === 'shelter' ? 'safe' : k === 'team' ? 'info' : k === 'incident' ? 'critical' : k === 'blocked_road' ? 'high' : 'primary'}`} aria-hidden="true"><span className="mk__shape"><span className="mk__body"><Icon size={14} strokeWidth={2.4} /></span></span></span>}
              <span><strong>{label}</strong><small>{legend}</small></span>
            </li>
          );
        })}
      </ul>
      <p className="mappop__note">All data is simulated demo data.</p>
    </Popover>
  );
}
