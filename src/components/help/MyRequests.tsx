import { ChevronRight, LifeBuoy, MapPin, Plus } from 'lucide-react';
import { Button, Card, EmptyState } from '@/components/ui';
import { HELP_STAGES, type HelpRequest } from '@/data/helpTypes';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/cn';
import { HELP_STAGE_META, assignedTeamLabel, helpTypeMeta, isOpen, lastUpdate, peopleLabel, sortMyRequests, stageIndex } from '@/lib/help';
import { relativeTime } from '@/lib/time';
import { HelpStageBadge, UrgencyBadge } from './badges';

interface Props { requests: HelpRequest[]; onOpen: (id: number) => void; onNew: () => void }

/** The resident's previous and current requests, newest/most urgent first, with live status. */
export function MyRequests({ requests, onOpen, onNew }: Props) {
  const now = useNow(10_000);
  const sorted = sortMyRequests(requests);
  const open = sorted.filter(isOpen);
  const closed = sorted.filter((r) => !isOpen(r));

  if (requests.length === 0) {
    return (
      <Card>
        <EmptyState icon={<LifeBuoy size={26} />} title="No requests yet" description="When you ask for help, you will see it here with its current status."
          action={<Button variant="primary" size="lg" leadingIcon={<Plus size={20} aria-hidden="true" />} onClick={onNew}>Request help</Button>} />
      </Card>
    );
  }

  const group = (title: string, list: HelpRequest[], id: string) => list.length > 0 && (
    <section aria-labelledby={id} className="stack stack--sm">
      <h2 id={id} className="help-group-title">{title} <span className="tabs__count">{list.length}</span></h2>
      <ul className="req-list">
        {list.map((r) => <li key={r.id}><RequestCard r={r} now={now} onOpen={onOpen} /></li>)}
      </ul>
    </section>
  );

  return (
    <div className="stack">
      {group('Open requests', open, 'mr-open')}
      {group('Past requests', closed, 'mr-past')}
    </div>
  );
}

function RequestCard({ r, now, onOpen }: { r: HelpRequest; now: number; onOpen: (id: number) => void }) {
  const type = helpTypeMeta(r.type); const Icon = type.icon;
  const idx = stageIndex(r.stage);
  const m = HELP_STAGE_META[r.stage];
  return (
    <button type="button" className={cn('req-card', `req-card--${r.urgency}`, !isOpen(r) && 'is-closed')} onClick={() => onOpen(r.id)}
      aria-label={`Help request ${r.id}, ${type.label}, ${m.label}. Open details.`}>
      <span className="req-card__top">
        <span className="req-card__id">#{r.id}</span>
        <UrgencyBadge urgency={r.urgency} size="sm" />
        <span className="req-card__status"><HelpStageBadge stage={r.stage} size="sm" /></span>
      </span>
      <span className="req-card__title"><Icon size={22} aria-hidden="true" />{type.label}<span className="req-card__people"> · {peopleLabel(r.people)}</span></span>
      <span className="req-card__loc"><MapPin size={16} aria-hidden="true" />{r.location}</span>
      <span className="req-steps" aria-hidden="true">
        {HELP_STAGES.map((s, i) => <span key={s} className={cn('req-steps__seg', i <= idx && 'is-on', r.stage === 'provided' && 'is-safe')} />)}
      </span>
      <span className="req-card__meta">
        <span>Last update {relativeTime(lastUpdate(r), now)}</span>
        <span>Team: {assignedTeamLabel(r)}</span>
      </span>
      <ChevronRight className="req-card__chev" size={22} aria-hidden="true" />
    </button>
  );
}
