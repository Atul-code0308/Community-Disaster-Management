import type { ReactNode } from 'react';

/** Placeholder rows shown while a panel's data is loading. The visible blocks are decorative; screen readers get one polite message. */
export function PanelSkeleton({ rows = 3, label = 'Loading…', tall }: { rows?: number; label?: string; tall?: boolean }) {
  return (
    <div className="skel" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={tall ? 'skel__row skel__row--tall' : 'skel__row'} aria-hidden="true">
          <span className="skel__bar skel__bar--short" />
          <span className="skel__bar" />
          <span className="skel__bar skel__bar--mid" />
        </div>
      ))}
    </div>
  );
}

/** Shows the skeleton while loading, the real content afterwards. */
export function PanelBody({ loading, rows, label, tall, children }: { loading?: boolean; rows?: number; label?: string; tall?: boolean; children: ReactNode }) {
  return loading ? <PanelSkeleton rows={rows} label={label} tall={tall} /> : <>{children}</>;
}

/** Scrolls to a dashboard panel and moves keyboard focus into it (panels are focusable containers with tabIndex -1). */
export function goToPanel(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  el.focus({ preventScroll: true });
}
