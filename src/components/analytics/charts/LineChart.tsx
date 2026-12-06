import { useState, type PointerEvent, type ReactNode } from 'react';
import { ChartTooltip } from './ChartTooltip';
import { PatternDefs, useSvgId } from './Patterns';
import { clamp, compact, labelStep, niceScale, type SeriesStyle } from './chartUtils';
import { useElementWidth } from './useElementWidth';

export interface LineSeries {
  key: string; label: string; style: SeriesStyle;
  values: (number | null)[];
  /** Fill under the line. */
  area?: boolean; dashed?: boolean; step?: boolean;
}
export interface RefLine { value: number; label: string }
interface Props {
  buckets: { label: string; full: string }[];
  series: LineSeries[];
  height?: number;
  format: (v: number) => string;
  /** Fixed axis maximum (otherwise derived from the data and reference lines). */
  yMax?: number;
  refLines?: RefLine[];
  ariaLabel: string;
  tipFoot?: (i: number) => ReactNode;
}

const M = { top: 10, right: 12, bottom: 26, left: 42 };

/** Line chart over time buckets with gaps for missing values, optional area / step / dashed series and labelled reference lines. */
export function LineChart({ buckets, series, height = 260, format, yMax, refLines = [], ariaLabel, tipFoot }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const id = useSvgId();
  const [active, setActive] = useState<number | null>(null);
  const n = buckets.length;
  const dataMax = Math.max(0, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)), ...refLines.map((r) => r.value * 1.02));
  const scale = niceScale(yMax ?? dataMax);
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const band = n ? plotW / n : 0;
  const x = (i: number) => M.left + band * i + band / 2;
  const y = (v: number) => M.top + plotH - (v / scale.max) * plotH;
  const step = labelStep(band);

  const path = (s: LineSeries): string[] => {
    // one sub-path per run of non-null values, so gaps are real gaps
    const runs: string[] = []; let cur = '';
    s.values.forEach((v, i) => {
      if (v === null) { if (cur) runs.push(cur); cur = ''; return; }
      if (!cur) cur = `M${x(i)} ${y(v)}`;
      else if (s.step) cur += `H${x(i)}V${y(v)}`;
      else cur += `L${x(i)} ${y(v)}`;
    });
    if (cur) runs.push(cur);
    return runs;
  };
  const areaPath = (s: LineSeries): string[] => {
    const out: string[] = []; let from = -1;
    s.values.forEach((v, i) => {
      if (v !== null && from < 0) from = i;
      if (from < 0 || (v !== null && i < n - 1)) return;
      const to = v === null ? i - 1 : i;
      let d = '';
      for (let k = from; k <= to; k += 1) d += `${k === from ? 'M' : 'L'}${x(k)} ${y(s.values[k] as number)}`;
      out.push(`${d}L${x(to)} ${y(0)}L${x(from)} ${y(0)}Z`);
      from = -1;
    });
    return out;
  };

  const at = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setActive(clamp(Math.floor((e.clientX - r.left) / band), 0, n - 1));
  };
  const showDots = band >= 9;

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
          {refLines.map((r) => (
            <g key={r.label}>
              <line x1={M.left} x2={width - M.right} y1={y(r.value)} y2={y(r.value)} className="chart__ref" />
              <text x={width - M.right - 2} y={y(r.value) - 5} textAnchor="end" className="chart__reflabel">{r.label}</text>
            </g>
          ))}
          {buckets.map((b, i) => i % step === 0 && <text key={b.full} x={x(i)} y={height - 8} textAnchor="middle" className="chart__tick">{b.label}</text>)}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + plotH} className="chart__cursor" />}
          {series.map((s) => (
            <g key={s.key}>
              {s.area && areaPath(s).map((d, k) => <path key={k} d={d} style={{ fill: s.style.color }} opacity="0.14" />)}
              {path(s).map((d, k) => <path key={k} d={d} fill="none" style={{ stroke: s.style.color }} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '6 4' : undefined} />)}
              {showDots && !s.step && s.values.map((v, i) => v !== null && <circle key={i} cx={x(i)} cy={y(v)} r="3" style={{ fill: s.style.color }} className="chart__dot" />)}
              {active !== null && s.values[active] !== null && <circle cx={x(active)} cy={y(s.values[active] as number)} r="5" style={{ fill: s.style.color }} className="chart__dot chart__dot--on" />}
            </g>
          ))}
          <rect x={M.left} y={M.top} width={plotW} height={plotH} fill="transparent" onPointerMove={at} onPointerDown={at}
            onPointerLeave={(e) => { if (e.pointerType !== 'touch') setActive(null); }} />
        </svg>
      )}
      {active !== null && width > 0 && (
        <ChartTooltip x={x(active)} width={width} title={buckets[active].full}
          rows={series.map((s) => ({ label: s.label, value: s.values[active] === null ? 'no data' : format(s.values[active] as number), style: s.style, shape: s.dashed ? 'dashed' : 'line' }))}
          foot={tipFoot?.(active)} />
      )}
    </div>
  );
}
