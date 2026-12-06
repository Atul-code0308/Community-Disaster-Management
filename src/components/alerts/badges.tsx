import { Badge } from '@/components/ui';
import type { AlertSeverity, AlertSource } from '@/data/alertTypes';
import { SEVERITY_META, SOURCE_META } from '@/lib/alerts';
import { cn } from '@/lib/cn';

/** Severity pill: tint + icon + upper-case word, so it never relies on colour alone. */
export function SeverityBadge({ severity, size = 'md' }: { severity: AlertSeverity; size?: 'sm' | 'md' }) {
  const m = SEVERITY_META[severity]; const Icon = m.icon;
  return <Badge tone={m.tone} className={cn('severity-badge', size === 'sm' && 'badge--sm')}><Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.4} aria-hidden="true" />{m.label}</Badge>;
}

/** Who issued it. Official = solid dark pill, community = info, unverified = dashed warning. */
export function SourceBadge({ source, size = 'md' }: { source: AlertSource; size?: 'sm' | 'md' }) {
  const m = SOURCE_META[source]; const Icon = m.icon;
  return <span className={cn('badge', 'source-badge', `source-badge--${source}`, size === 'sm' && 'badge--sm')}><Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.4} aria-hidden="true" />{m.label}</span>;
}
