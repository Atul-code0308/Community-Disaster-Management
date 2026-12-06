import { useId } from 'react';
import type { PatternKind, SeriesStyle } from './chartUtils';

/** Stable, selector-safe id for SVG <pattern> references. */
export function useSvgId(): string { return `c${useId().replace(/[^a-zA-Z0-9]/g, '')}`; }
export const patternRef = (id: string, kind: PatternKind) => `url(#${id}-${kind})`;

/** Fill patterns drawn over the series colour. Strokes use --chart-hatch, which contrasts with every series colour in both themes. */
export function PatternDefs({ id }: { id: string }) {
  const stroke = { stroke: 'var(--chart-hatch)', strokeWidth: 1.6 } as const;
  return (
    <defs>
      <pattern id={`${id}-diag`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" {...stroke} /></pattern>
      <pattern id={`${id}-back`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="7" {...stroke} /></pattern>
      <pattern id={`${id}-horiz`} width="6" height="6" patternUnits="userSpaceOnUse"><line x1="0" y1="3" x2="6" y2="3" {...stroke} /></pattern>
      <pattern id={`${id}-dots`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.4" style={{ fill: 'var(--chart-hatch)' }} /></pattern>
      <pattern id={`${id}-cross`} width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 0L7 7M7 0L0 7" fill="none" {...stroke} /></pattern>
    </defs>
  );
}

/** A filled rectangle in a series style: colour first, pattern on top. */
export function StyledRect({ id, style, x, y, width, height, rx = 0 }: { id: string; style: SeriesStyle; x: number; y: number; width: number; height: number; rx?: number }) {
  return (
    <>
      <rect x={x} y={y} width={width} height={height} rx={rx} style={{ fill: style.color }} />
      {style.pattern !== 'solid' && <rect x={x} y={y} width={width} height={height} rx={rx} fill={patternRef(id, style.pattern)} />}
    </>
  );
}

/** Small legend swatch with its own pattern definitions. */
export function Swatch({ style, shape = 'square' }: { style: SeriesStyle; shape?: 'square' | 'line' | 'dashed' }) {
  const id = useSvgId();
  if (shape !== 'square') {
    return (
      <svg className="swatch" width="22" height="14" viewBox="0 0 22 14" aria-hidden="true" focusable="false">
        <line x1="1" y1="7" x2="21" y2="7" style={{ stroke: style.color }} strokeWidth="3" strokeLinecap="round" strokeDasharray={shape === 'dashed' ? '5 4' : undefined} />
      </svg>
    );
  }
  return (
    <svg className="swatch" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <PatternDefs id={id} />
      <StyledRect id={id} style={style} x={0} y={0} width={14} height={14} rx={3} />
    </svg>
  );
}
