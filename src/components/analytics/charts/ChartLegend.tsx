import type { ReactNode } from 'react';
import { Swatch } from './Patterns';
import type { SeriesStyle } from './chartUtils';

export interface LegendItem { key: string; label: ReactNode; style: SeriesStyle; shape?: 'square' | 'line' | 'dashed'; detail?: ReactNode }

/** Legend with a colour+pattern swatch per series; an optional detail (e.g. total) is printed so values never depend on colour. */
export function ChartLegend({ items, label = 'Legend' }: { items: LegendItem[]; label?: string }) {
  return (
    <ul className="chart-legend" aria-label={label}>
      {items.map((it) => (
        <li key={it.key}><Swatch style={it.style} shape={it.shape} /><span>{it.label}</span>{it.detail !== undefined && <strong>{it.detail}</strong>}</li>
      ))}
    </ul>
  );
}
