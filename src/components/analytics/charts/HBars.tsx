import type { ReactNode } from 'react';
import type { SeriesStyle } from './chartUtils';

export interface BarRow {
  key: string;
  label: string;
  /** Bar length as a value on the 0..max scale. */
  value: number;
  /** Text printed at the end of the row (always shown, so the bar never carries the number alone). */
  display: string;
  /** Optional tick on the same scale (e.g. peak). */
  marker?: number;
  sub?: ReactNode;
  style?: SeriesStyle;
}
interface Props {
  rows: BarRow[];
  max: number;
  /** Dashed threshold line on the same scale. */
  threshold?: { value: number; label: string };
  markerLabel?: string;
  ariaLabel: string;
}

/** Horizontal bars in plain HTML so long labels wrap naturally on phones. Bars are decoration; label + value are real text. */
export function HBars({ rows, max, threshold, markerLabel, ariaLabel }: Props) {
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  return (
    <ul className="hbars" aria-label={ariaLabel}>
      {rows.map((r) => (
        <li key={r.key} className="hbars__row">
          <div className="hbars__label"><span>{r.label}</span>{r.sub && <small>{r.sub}</small>}</div>
          <div className="hbars__track" aria-hidden="true">
            <span className="hbars__fill" style={{ width: pct(r.value), background: r.style?.color ?? 'var(--chart-1)' }} />
            {r.style && r.style.pattern !== 'solid' && <span className={`hbars__pat hbars__pat--${r.style.pattern}`} style={{ width: pct(r.value) }} />}
            {threshold && <span className="hbars__threshold" style={{ left: pct(threshold.value) }} />}
            {r.marker !== undefined && <span className="hbars__marker" style={{ left: pct(r.marker) }} title={markerLabel} />}
          </div>
          <strong className="hbars__value">{r.display}</strong>
        </li>
      ))}
      {(threshold || markerLabel) && (
        <li className="hbars__key" aria-hidden="true">
          {markerLabel && <span><i className="hbars__marker hbars__marker--key" />{markerLabel}</span>}
          {threshold && <span><i className="hbars__threshold hbars__threshold--key" />{threshold.label}</span>}
        </li>
      )}
    </ul>
  );
}

