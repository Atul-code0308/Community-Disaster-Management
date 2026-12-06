import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import type { Status } from '@/lib/status';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Neutral by default; pass a status for tinted variants. Prefer <StatusBadge> for status semantics. */
  tone?: Status | 'neutral';
}

export function Badge({ tone = 'neutral', className, ...rest }: BadgeProps) {
  return <span className={cn('badge', `badge--${tone}`, className)} {...rest} />;
}
