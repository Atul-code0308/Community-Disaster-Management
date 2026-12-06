import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Status } from '@/lib/status';
import type { MarkerShape } from './mapMeta';

export interface MapMarkerProps {
  x: number; y: number;
  icon: LucideIcon;
  shape: MarkerShape;
  /** Color family. 'primary' = neutral dark (facilities). */
  tone: Status | 'primary';
  /** Accessible name, read by screen readers. */
  label: string;
  /** Short visible caption (shown on hover/focus/selection, or always when `showLabel`). */
  caption?: string;
  selected?: boolean;
  showLabel?: boolean;
  /** Outlined instead of filled (e.g. staging teams). */
  hollow?: boolean;
  /** Resolved / closed items are shown muted. */
  muted?: boolean;
  /** Pulsing ring for the most urgent items. */
  pulse?: boolean;
  /** Tiny status dot (e.g. facility at limited capacity). */
  dot?: Status;
  z: number;
  onClick: () => void;
}

/** One map marker = one real <button> (keyboard + screen-reader reachable, 44px tap target). */
export function MapMarker({ x, y, icon: Icon, shape, tone, label, caption, selected, showLabel, hollow, muted, pulse, dot, z, onClick }: MapMarkerProps) {
  return (
    <button
      type="button"
      className={cn('mk', `mk--${shape}`, `mk--${tone}`, selected && 'is-selected', hollow && 'is-hollow', muted && 'is-muted', pulse && 'is-pulse', showLabel && 'show-label')}
      style={{ transform: `translate(${x}px, ${y}px)`, zIndex: selected ? 60 : z } as CSSProperties}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span className="mk__shape"><span className="mk__body"><Icon size={shape === 'diamond' ? 16 : 18} strokeWidth={2.4} aria-hidden="true" /></span></span>
      {dot && <span className={cn('mk__dot', `mk__dot--${dot}`)} aria-hidden="true" />}
      {caption && <span className="mk__label" aria-hidden="true">{caption}</span>}
    </button>
  );
}
