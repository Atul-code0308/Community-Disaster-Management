import type { ReactNode } from 'react';
import { Swatch } from './Patterns';
import type { SeriesStyle } from './chartUtils';

export interface TipRow { label: string; value: ReactNode; style?: SeriesStyle; shape?: 'square' | 'line' | 'dashed' }

/** Floating readout inside a chart wrapper (`.chart` is position:relative). x is the pointer column in px. */
export function ChartTooltip({ x, width, title, rows, foot }: { x: number; width: number; title: string; rows: TipRow[]; foot?: ReactNode }) {
  const flip = x > width * 0.55;
  return (
    <div className="chart-tip" role="status" data-side={flip ? 'left' : 'right'} style={{ left: flip ? x - 14 : x + 14 }}>
      <p className="chart-tip__title">{title}</p>
      <ul>
        {rows.map((r) => (
          <li key={r.label}>{r.style ? <Swatch style={r.style} shape={r.shape} /> : <span className="swatch swatch--none" />}<span>{r.label}</span><strong>{r.value}</strong></li>
        ))}
      </ul>
      {foot && <p className="chart-tip__foot">{foot}</p>}
    </div>
  );
}
