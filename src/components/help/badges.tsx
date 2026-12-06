import { Badge } from '@/components/ui';
import { HELP_STAGE_META, urgencyMeta } from '@/lib/help';
import { cn } from '@/lib/cn';
import type { HelpStage, HelpUrgency } from '@/data/helpTypes';

/** Urgency pill: tint + icon + upper-case word (never colour alone). */
export function UrgencyBadge({ urgency, size = 'md' }: { urgency: HelpUrgency; size?: 'sm' | 'md' }) {
  const m = urgencyMeta(urgency); const Icon = m.icon;
  return <Badge tone={m.tone} className={cn('severity-badge', size === 'sm' && 'badge--sm')}><Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.4} aria-hidden="true" />{m.label}</Badge>;
}

/** Current-status pill for a help request. */
export function HelpStageBadge({ stage, size = 'md' }: { stage: HelpStage; size?: 'sm' | 'md' }) {
  const m = HELP_STAGE_META[stage]; const Icon = m.icon;
  return <Badge tone={m.tone} className={cn('severity-badge', size === 'sm' && 'badge--sm')}><Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.4} aria-hidden="true" />{m.label}</Badge>;
}
