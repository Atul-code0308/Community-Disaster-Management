import { useState, type PointerEvent } from 'react';
import { ChartTooltip } from './ChartTooltip';
import { PatternDefs, StyledRect, useSvgId } from './Patterns';
import { clamp, compact, labelStep, niceScale, type SeriesStyle } from './chartUtils';
import { useElementWidth } from './useElementWidth';

export interface ColumnSeries { key: string; label: string; style: SeriesStyle; values: number[] }
interface Props {
  buckets: { label: string; full: string }[];
  /** Drawn bottom to top. */
  series: ColumnSeries[];
  height?: number;
  /** Singular/plural noun for the total in the tooltip, e.g. "incidents". */
  unit: string;
  ariaLabel: string;
}

const M = { top: 10, right: 8, bottom: 26, left: 38 };

/** Stacked column chart over time buckets. Hover / tap a column for exact values; the card's data table is the accessible alternative. */
export function StackedColumns({ buckets, series, height = 260, unit, ariaLabel }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const id = useSvgId();
  const [active, setActive] = useState<number | null>(null);
  const n = buckets.length;
  const totals = buckets.map((_, i) => series.reduce((s, x) => s + x.values[i], 0));
  const scale = niceScale(Math.max(0, ...totals));
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const band = n ? plotW / n : 0;
  const barW = clamp(band * 0.72, 2, 38);
  const y = (v: number) => M.top + plotH - (v / scale.max) * plotH;
  const step = labelStep(band);

  const at = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setActive(clamp(Math.floor((e.clientX - r.left) / band), 0, n - 1));
  };

  return (
    <div className="chart" ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          <PatternDefs id={id} />
          {scale.ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'chart__axis' : 'chart__grid'} />
              <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="chart__tick">{compact(t)}</text>
            </g>
          ))}
          {active !== null && <rect x={M.left + active * band} y={M.top} width={band} height={plotH} className="chart__hover" />}
          {buckets.map((b, i) => {
            const cx = M.left + band * i + band / 2;
            let acc = 0;
            return (
              <g key={b.full}>
                {series.map((s) => {
                  const v = s.values[i];
                  if (v <= 0) return null;
                  const y0 = y(acc); acc += v; const y1 = y(acc);
                  return <StyledRect key={s.key} id={id} style={s.style} x={cx - barW / 2} y={y1} width={barW} height={Math.max(0, y0 - y1 - (barW > 6 ? 0.8 : 0))} />;
                })}
                {i % step === 0 && <text x={cx} y={height - 8} textAnchor="middle" className="chart__tick">{b.label}</text>}
              </g>
            );
          })}
          <rect x={M.left} y={M.top} width={plotW} height={plotH} fill="transparent" onPointerMove={at} onPointerDown={at}
            onPointerLeave={(e) => { if (e.pointerType !== 'touch') setActive(null); }} />
        </svg>
      )}
      {active !== null && width > 0 && (
        <ChartTooltip x={M.left + active * band + band / 2} width={width} title={buckets[active].full}
          rows={[...series].reverse().map((s) => ({ label: s.label, value: s.values[active], style: s.style }))}
          foot={<>Total <strong>{totals[active]}</strong> {unit}</>} />
      )}
    </div>
  );
}
