import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type { Status } from '@/lib/status';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  /** Tints the icon chip; the label/icon still carry meaning without color. */
  status?: Status | 'neutral';
  /** Trend text, e.g. "+3 since 08:00". */
  trend?: { direction: 'up' | 'down' | 'flat'; text: string };
  /** Status pill under the number, e.g. <StatusBadge status="critical" label="2 critical" size="sm" />. */
  badge?: ReactNode;
  /** One line of supporting context, e.g. "4 awaiting assignment". */
  context?: ReactNode;
  /** Makes the whole card a link to the related page. */
  to?: string;
  /** For a figure that lives further down the same page: the card is an in-page link to `href` (e.g. "#panel-id") and runs `onClick` (scroll + focus). Ignored when `to` is set. */
  onClick?: () => void;
  href?: string;
  /** Spoken name for a linked / clickable card; defaults to the visible text. */
  ariaLabel?: string;
  /** Adds a colored top edge (use for the most urgent cards). Meaning must still be in `badge`. */
  emphasis?: Status;
  className?: string;
}

export function StatCard({ label, value, icon, status = 'neutral', trend, badge, context, to, onClick, href, ariaLabel, emphasis, className }: StatCardProps) {
  const TrendIcon = trend?.direction === 'up' ? ArrowUpRight : trend?.direction === 'down' ? ArrowDownRight : Minus;
  const classes = cn('stat-card', (to || onClick) && 'stat-card--link', emphasis && `stat-card--${emphasis}`, className);
  const body = (
    <>
      <div className="stat-card__top">
        <p className="stat-card__label">{label}</p>
        {icon && <span className={cn('stat-card__icon', `badge--${status}`)} aria-hidden="true">{icon}</span>}
      </div>
      <p className="stat-card__value">{value}</p>
      {badge && <div className="stat-card__badge">{badge}</div>}
      {context && <p className="stat-card__context">{context}</p>}
      {trend && <p className="stat-card__trend"><TrendIcon size={16} aria-hidden="true" />{trend.text}</p>}
    </>
  );
  if (to) return <Link to={to} className={classes} aria-label={ariaLabel}>{body}</Link>;
  if (onClick) return <a href={href ?? '#'} className={classes} aria-label={ariaLabel} onClick={(e) => { e.preventDefault(); onClick(); }}>{body}</a>;
  return <div className={classes}>{body}</div>;
}
