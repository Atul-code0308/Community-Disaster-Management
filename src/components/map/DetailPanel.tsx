import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { HAZARD_META } from '@/components/dashboard/meta';
import type { MapDataset, MapFeature } from '@/data/mapTypes';
import { cn } from '@/lib/cn';
import { FeatureDetails, IncidentDetails, ShelterDetails } from './details';
import { LAYER_META } from './mapMeta';

export type SheetState = 'half' | 'full';

interface DetailPanelProps {
  feature: MapFeature; data: MapDataset; now: number;
  /** 'panel' = desktop side panel, 'sheet' = mobile bottom sheet. */
  mode: 'panel' | 'sheet';
  sheet: SheetState; onSheet: (s: SheetState) => void;
  onClose: () => void;
}

function titleOf(f: MapFeature): { title: string; sub: string; icon: ReactNode } {
  const meta = LAYER_META[f.kind]; const I = f.kind === 'incident' ? HAZARD_META[f.category].icon : meta.icon;
  const icon = <I size={20} aria-hidden="true" />;
  if (f.kind === 'incident') return { title: f.type, sub: `Incident · ${f.id}`, icon };
  return { title: f.name, sub: meta.label, icon };
}

/** Desktop: floating side panel. Mobile: bottom sheet (drag the handle, or tap it, to expand/collapse). */
export function DetailPanel({ feature, data, now, mode, sheet, onSheet, onClose }: DetailPanelProps) {
  const head = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const { title, sub, icon } = titleOf(feature);
  const key = `${feature.kind}:${feature.id}`;

  // New selection: reset scroll and move focus to the heading so keyboard / screen-reader users land in the panel.
  useEffect(() => { body.current?.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); }, [key]);

  const incidentName = (id?: string) => { const i = data.incidents.find((x) => x.id === id); return i ? `${i.type} · ${i.location}` : undefined; };

  const onHandleDown = (e: PointerEvent) => { drag.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onHandleUp = (e: PointerEvent) => {
    if (drag.current === null) return;
    const dy = e.clientY - drag.current; drag.current = null;
    if (dy < -36) onSheet('full'); else if (dy > 36) { if (sheet === 'full') onSheet('half'); else onClose(); } else onSheet(sheet === 'full' ? 'half' : 'full');
  };

  return (
    <aside className={cn('detail', mode === 'sheet' ? `detail--sheet detail--${sheet}` : 'detail--panel')} aria-label={`${sub} details`} onPointerDown={(e) => e.stopPropagation()}>
      {mode === 'sheet' && (
        <div className="detail__handle" onPointerDown={onHandleDown} onPointerUp={onHandleUp} onPointerCancel={() => { drag.current = null; }}>
          <span aria-hidden="true" />
        </div>
      )}
      <header className="detail__head">
        <span className="detail__icon">{icon}</span>
        <div className="detail__titles">
          <p className="detail__kind">{sub}</p>
          <h2 ref={head} tabIndex={-1} className="detail__title">{title}</h2>
        </div>
        {mode === 'sheet' && <button type="button" className="icon-btn" onClick={() => onSheet(sheet === 'full' ? 'half' : 'full')} aria-label={sheet === 'full' ? 'Collapse details' : 'Expand details'}>{sheet === 'full' ? <ChevronDown size={20} aria-hidden="true" /> : <ChevronUp size={20} aria-hidden="true" />}</button>}
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close details"><X size={20} aria-hidden="true" /></button>
      </header>
      <div ref={body} className="detail__body">
        {feature.kind === 'incident' ? <IncidentDetails i={feature} now={now} />
          : feature.kind === 'shelter' ? <ShelterDetails s={feature} />
          : <FeatureDetails f={feature} now={now} incidentName={incidentName} />}
        <p className="demo-foot"><span className="demo-tag">DEMO DATA</span>Simulated information for demonstration only.</p>
      </div>
    </aside>
  );
}
