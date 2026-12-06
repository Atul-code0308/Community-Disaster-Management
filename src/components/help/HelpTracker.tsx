import { Check } from 'lucide-react';
import { Badge } from '@/components/ui';
import { HELP_STAGES, type HelpRequest } from '@/data/helpTypes';
import { cn } from '@/lib/cn';
import { HELP_STAGE_META, stageIndex } from '@/lib/help';

/**
 * REQUEST RECEIVED ↓ VERIFIED ↓ TEAM ASSIGNED ↓ HELP ON THE WAY ↓ ASSISTANCE PROVIDED
 * Reuses the .stage-track styles. State is text + icon + badge, never colour alone.
 */
export function HelpTracker({ request }: { request: HelpRequest }) {
  const current = stageIndex(request.stage);
  const finished = request.stage === 'provided';
  return (
    <ol className="stage-track" aria-label="Help request progress">
      {HELP_STAGES.map((stage, i) => {
        const m = HELP_STAGE_META[stage]; const Icon = m.icon;
        const done = i < current || (finished && i === current);
        const isCurrent = i === current && !done;
        const at = request.history.find((h) => h.stage === stage)?.at;
        return (
          <li key={stage} className={cn('stage-track__item', done && 'is-done', isCurrent && 'is-current', i > current && 'is-upcoming')} aria-current={isCurrent ? 'step' : undefined}>
            <span className="stage-track__dot">{done ? <Check size={20} strokeWidth={3} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}</span>
            <div>
              <p className="stage-track__label help-track__label">
                {m.label}
                {done && <Badge tone="safe" className="badge--sm">Done</Badge>}
                {isCurrent && <Badge tone="info" className="badge--sm">Now</Badge>}
                {i > current && <Badge tone="inactive" className="badge--sm">Next</Badge>}
              </p>
              <p className="stage-track__hint">{m.hint}</p>
              {at && <p className="stage-track__time">{at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
