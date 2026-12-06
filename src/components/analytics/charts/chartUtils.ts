import type { AnalyticsSeverity } from '@/data/analyticsTypes';

/** A series is told apart by colour AND a fill pattern (never colour alone). */
export type PatternKind = 'solid' | 'diag' | 'dots' | 'cross' | 'back' | 'horiz';
export interface SeriesStyle { color: string; pattern: PatternKind }

/** Categorical palette (tokens in styles/tokens.css, light + dark). */
export const CATEGORICAL: SeriesStyle[] = [
  { color: 'var(--chart-1)', pattern: 'solid' }, { color: 'var(--chart-2)', pattern: 'diag' }, { color: 'var(--chart-3)', pattern: 'dots' },
  { color: 'var(--chart-4)', pattern: 'cross' }, { color: 'var(--chart-5)', pattern: 'back' }, { color: 'var(--chart-6)', pattern: 'horiz' }, { color: 'var(--chart-7)', pattern: 'solid' },
];
export const SEVERITY_STYLE: Record<AnalyticsSeverity, SeriesStyle> = {
  critical: { color: 'var(--s-critical-solid)', pattern: 'solid' },
  high: { color: 'var(--s-high-solid)', pattern: 'diag' },
  warning: { color: 'var(--s-warning-solid)', pattern: 'dots' },
  info: { color: 'var(--s-info-solid)', pattern: 'horiz' },
};

export interface NiceScale { max: number; ticks: number[] }
/** Round axis maximum and evenly spaced ticks (about `target` of them). */
export function niceScale(max: number, target = 4): NiceScale {
  if (!(max > 0)) return { max: 1, ticks: [0, 1] };
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const niceMax = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= niceMax + step / 1000; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { max: niceMax, ticks };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 1200 -> "1.2k"; small numbers unchanged. */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (a >= 10_000) return `${Math.round(n / 1000)}k`;
  if (a >= 1000) return `${+(n / 1000).toFixed(1)}k`;
  return String(Math.round(n * 10) / 10);
}

/** Every Nth label so labels keep at least `minPx` between them. */
export const labelStep = (band: number, minPx = 58) => Math.max(1, Math.ceil(minPx / Math.max(1, band)));
