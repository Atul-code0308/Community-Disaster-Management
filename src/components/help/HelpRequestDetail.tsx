import { ArrowLeft, CircleCheck, FastForward, ListChecks, Plus } from 'lucide-react';
import { Button, Card, EmergencyBanner } from '@/components/ui';
import { HELP_STAGES, type HelpRequest } from '@/data/helpTypes';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/cn';
import { HELP_STAGE_META, assignedTeamLabel, helpTypeMeta, lastUpdate, peopleLabel, requestLabel, specialNeedLabel, stageIndex } from '@/lib/help';
import { relativeTime } from '@/lib/time';
import { formatBytes } from '@/lib/files';
import { HelpStageBadge, UrgencyBadge } from './badges';
import { HelpTracker } from './HelpTracker';

interface Props {
  request: HelpRequest;
  /** true right after sending: shows the "request received" confirmation hero. */
  justSubmitted?: boolean;
  onAdvance: (id: number) => void;
  onNew: () => void;
  /** "View my requests" (after sending) or "Back to my requests" (when opened from the list). */
  onBack: () => void;
  backLabel: string;
}

/** Confirmation after sending AND the detail view for any request in "My requests". */
export function HelpRequestDetail({ request: r, justSubmitted, onAdvance, onNew, onBack, backLabel }: Props) {
  const now = useNow(10_000);
  const idx = stageIndex(r.stage);
  const pct = Math.round((idx / (HELP_STAGES.length - 1)) * 100);
  const m = HELP_STAGE_META[r.stage];
  const type = helpTypeMeta(r.type); const TypeIcon = type.icon;
  const updated = lastUpdate(r);
  const closed = r.stage === 'provided';

  return (
    <div className="stack">
      <div className={cn('confirm-hero', 'help-hero', !justSubmitted && !closed && 'help-hero--open')} role="status">
        <p className="confirm-hero__eyebrow">
          {justSubmitted ? <CircleCheck size={28} aria-hidden="true" /> : <m.icon size={28} aria-hidden="true" />}
          {justSubmitted ? 'REQUEST RECEIVED' : m.label}
        </p>
        <p><span className="confirm-hero__id">{requestLabel(r)}</span></p>
        <p>{justSubmitted ? 'Keep this number. You can follow your request below or in My requests.' : m.hint}</p>
      </div>

      {justSubmitted && (
        <EmergencyBanner status="info" title="Demo only">
          This request stays in this browser session and was not sent to any real emergency service. If someone is in immediate danger, call your local emergency number.
        </EmergencyBanner>
      )}

      <Card title="Request summary" description={<span className="help-summary-badges"><UrgencyBadge urgency={r.urgency} size="sm" /><HelpStageBadge stage={r.stage} size="sm" /></span>}>
        <dl className="confirm-facts help-facts">
          <div><dt>Request ID</dt><dd>#{r.id}</dd></div>
          <div><dt>Location</dt><dd>{r.location}{r.locationFromGps && <span className="help-facts__sub"> (detected location)</span>}</dd></div>
          <div><dt>Help type</dt><dd className="help-facts__type"><TypeIcon size={18} aria-hidden="true" />{type.label}</dd></div>
          <div><dt>Number of people</dt><dd>{peopleLabel(r.people)}</dd></div>
          <div><dt>Current status</dt><dd>{m.label}</dd></div>
          <div><dt>Assigned team</dt><dd>{assignedTeamLabel(r)}</dd></div>
          <div><dt>Last update</dt><dd>{relativeTime(updated, now)}<span className="help-facts__sub"> · {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></dd></div>
          <div><dt>Urgency</dt><dd>{urgencyLabel(r)}</dd></div>
          {r.specialNeeds.length > 0 && <div className="help-facts__wide"><dt>Special requirements</dt><dd>{r.specialNeeds.map(specialNeedLabel).join(' · ')}</dd></div>}
          {r.description && <div className="help-facts__wide"><dt>Description</dt><dd className="help-facts__text">{r.description}</dd></div>}
          {r.attachments.length > 0 && (
            <div className="help-facts__wide"><dt>Photos / videos</dt><dd className="help-facts__text">{r.attachments.map((a) => `${a.name} (${formatBytes(a.size)})`).join(', ')}</dd></div>
          )}
        </dl>
      </Card>

      <Card title="Where is my help?" description={`${m.label}. ${m.hint}`}>
        <div className="progress-meter">
          <div className="progress-meter__text"><span>Step {idx + 1} of {HELP_STAGES.length}</span><span>{pct}%</span></div>
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Help request progress"><span className={`meter__fill ${closed ? 'meter__fill--safe' : ''}`} style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="help-tracker-wrap"><HelpTracker request={r} /></div>
        {!closed && (
          <div className="help-demo">
            <Button size="md" leadingIcon={<FastForward size={18} aria-hidden="true" />} onClick={() => onAdvance(r.id)}>
              {r.stage === 'on_the_way' ? 'Simulate: assistance provided (demo)' : 'Simulate next update (demo)'}
            </Button>
            {r.session && idx < stageIndex('on_the_way') && <p className="form-note help-demo__note">Progress is simulated and moves forward every few seconds for demonstration.</p>}
          </div>
        )}
      </Card>

      <div className="help-actions-row">
        <Button variant="primary" size="lg" leadingIcon={<Plus size={20} aria-hidden="true" />} onClick={onNew}>Request more help</Button>
        <Button size="lg" leadingIcon={justSubmitted ? <ListChecks size={20} aria-hidden="true" /> : <ArrowLeft size={20} aria-hidden="true" />} onClick={onBack}>{backLabel}</Button>
      </div>
    </div>
  );
}

const urgencyLabel = (r: HelpRequest) => ({ critical: 'CRITICAL – life in immediate danger', high: 'HIGH – help needed very soon', medium: 'MEDIUM – help needed today', low: 'LOW – can wait' })[r.urgency];
