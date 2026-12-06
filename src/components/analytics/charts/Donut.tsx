import { PatternDefs, useSvgId, patternRef } from './Patterns';
import type { SeriesStyle } from './chartUtils';

export interface DonutSlice { key: string; label: string; value: number; style: SeriesStyle }

const R_OUT = 80; const R_IN = 52; const C = 90;
const pt = (r: number, a: number) => `${C + r * Math.sin(a)} ${C - r * Math.cos(a)}`;
function arc(a0: number, a1: number): string {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(R_OUT, a0)}A${R_OUT} ${R_OUT} 0 ${large} 1 ${pt(R_OUT, a1)}L${pt(R_IN, a1)}A${R_IN} ${R_IN} 0 ${large} 0 ${pt(R_IN, a0)}Z`;
}

/** Donut with the total in the middle. Slices are labelled in the legend next to it (with counts and shares). */
export function Donut({ slices, centerLabel, ariaLabel }: { slices: DonutSlice[]; centerLabel: string; ariaLabel: string }) {
  const id = useSvgId();
  const total = slices.reduce((n, s) => n + s.value, 0);
  let angle = 0;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 0.02 : 0;
  return (
    <svg className="donut" viewBox="0 0 180 180" role="img" aria-label={ariaLabel}>
      <PatternDefs id={id} />
      {total === 0 ? <circle cx={C} cy={C} r={(R_OUT + R_IN) / 2} fill="none" strokeWidth={R_OUT - R_IN} className="chart__grid" /> : slices.map((s) => {
        if (s.value <= 0) return null;
        const a0 = angle; const a1 = angle + (s.value / total) * Math.PI * 2; angle = a1;
        const d = s.value === total ? null : arc(a0 + gap, a1 - gap);
        return d ? (
          <g key={s.key}>
            <path d={d} style={{ fill: s.style.color }} />
            {s.style.pattern !== 'solid' && <path d={d} fill={patternRef(id, s.style.pattern)} />}
          </g>
        ) : (
          <g key={s.key}>
            <circle cx={C} cy={C} r={(R_OUT + R_IN) / 2} fill="none" strokeWidth={R_OUT - R_IN} style={{ stroke: s.style.color }} />
          </g>
        );
      })}
      <text x={C} y={C - 2} textAnchor="middle" className="donut__total">{total.toLocaleString('en-US')}</text>
      <text x={C} y={C + 18} textAnchor="middle" className="chart__tick">{centerLabel}</text>
    </svg>
  );
}
