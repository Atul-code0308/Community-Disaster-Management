import { HEAT_COLS, HEAT_ROWS, type AreaHotspot } from '@/lib/analyticsCore';
import { useElementWidth } from './useElementWidth';

const LEVELS = [0.1, 0.24, 0.4, 0.58, 0.78];
const level = (v: number) => (v <= 0.02 ? -1 : Math.min(LEVELS.length - 1, Math.floor(v * LEVELS.length)));
export const HEAT_LEVEL_OPACITY = LEVELS;

/**
 * Schematic area map: a smoothed density grid plus one numbered marker per area. Positions are schematic (not geographic).
 * The ranked list next to it repeats every number, so the colour scale is never the only carrier of information.
 */
export function HotspotMap({ grid, areas, ariaLabel }: { grid: number[][]; areas: AreaHotspot[]; ariaLabel: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const height = Math.round((width * HEAT_ROWS) / HEAT_COLS);
  const cw = width / HEAT_COLS; const ch = height / HEAT_ROWS;
  const max = Math.max(1, ...areas.map((a) => a.count));
  const rank = new Map(areas.filter((a) => a.count > 0).slice(0, 3).map((a, i) => [a.id, i + 1]));
  const small = width < 520;
  return (
    <div className="heatmap" ref={ref} style={{ height: height || undefined }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          <rect width={width} height={height} className="heatmap__land" rx="10" />
          {grid.map((row, r) => row.map((v, c) => {
            const l = level(v);
            return <rect key={`${r}-${c}`} x={c * cw} y={r * ch} width={cw + 0.5} height={ch + 0.5} className="heatmap__cell" opacity={l < 0 ? 0 : LEVELS[l]} />;
          }))}
          {Array.from({ length: HEAT_COLS - 1 }, (_, i) => <line key={`v${i}`} x1={(i + 1) * cw} x2={(i + 1) * cw} y1={0} y2={height} className="heatmap__line" />)}
          {Array.from({ length: HEAT_ROWS - 1 }, (_, i) => <line key={`h${i}`} x1={0} x2={width} y1={(i + 1) * ch} y2={(i + 1) * ch} className="heatmap__line" />)}
          {[...areas].reverse().map((a) => {
            const cx = (a.x / 100) * width; const cy = (a.y / 100) * height;
            const r = 9 + Math.sqrt(a.count / max) * (small ? 8 : 13);
            const top = rank.get(a.id);
            return (
              <g key={a.id}>
                <circle cx={cx} cy={cy} r={r} className={top ? 'heatmap__pin heatmap__pin--top' : 'heatmap__pin'} />
                <text x={cx} y={cy} dy="0.35em" textAnchor="middle" className="heatmap__count">{a.count}</text>
                <text x={cx} y={cy + r + 13} textAnchor="middle" className="heatmap__name">{top ? `${top}. ` : ''}{a.name}</text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
