import { useEffect, useState } from 'react';
import { Check, Circle, CircleCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui';
import { HAZARD_META } from '@/components/dashboard/meta';
import type { CommunityAlert } from '@/data/alertTypes';
import type { MatrixIncident, MatrixResource, MatrixStatus, Priority } from '@/data/matrixTypes';
import { SEVERITY_META } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { diffResources, editableResources, RESOURCE_STATE_LABEL, STATUS_LABEL, timelineSteps } from '@/lib/matrixCore';
import { STATUS_META } from '@/lib/status';
import { clockTime, relativeTime } from '@/lib/time';
import { ActionBar, NoteForm, PriorityForm, ResolveForm, ResourcesForm, StatusForm, TeamForm, type ActionKind } from './IncidentActions';
import { MATRIX_STATUS_META } from './meta';

export interface DetailHandlers {
  /** Returns false when the move was blocked (it then opens the team form itself). */
  onStatus: (to: MatrixStatus) => boolean;
  onPriority: (p: Priority) => void;
  onAssignTeam: (team: string, pendingTo?: MatrixStatus) => void;
  onUnassign: () => void;
  onResources: (list: MatrixResource[]) => void;
  onNote: (text: string) => void;
  onResolve: (note: string) => void;
}

interface DetailProps extends DetailHandlers {
  incident: MatrixIncident;
  now: number;
  teams: string[];
  /** team name -> ids of open incidents it is assigned to */
  teamLoad: Record<string, string[]>;
  relatedAlerts: CommunityAlert[];
  action: ActionKind | null;
  pendingTo?: MatrixStatus;
  onAction: (a: ActionKind | null, pendingTo?: MatrixStatus) => void;
}

export function IncidentDetail(p: DetailProps) {
  const { incident: i, now, action, pendingTo, onAction } = p;
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { setNotice(null); }, [i.id]);

  const done = (msg: string) => { setNotice(msg); onAction(null); };
  const pr = SEVERITY_META[i.priority];
  const st = MATRIX_STATUS_META[i.status];
  const StatusIcon = st.icon;
  const HazardIcon = HAZARD_META[i.category].icon;
  const steps = timelineSteps(i);

  return (
    <div className={cn('mx-detail', `mx-detail--${i.priority}`, i.status === 'resolved' && 'is-resolved')}>
      <div className="mx-detail__summary">
        <StatusBadge status={pr.tone} label={`${pr.label} priority`} />
        <Badge tone={st.tone}><StatusIcon size={16} aria-hidden="true" />{STATUS_LABEL[i.status]}</Badge>
        {i.fromReport && <Badge tone="info">Filed this session</Badge>}
      </div>

      <p className="mx-notice-slot" role="status" aria-live="polite">
        {notice && <span className="mx-notice"><Check size={16} aria-hidden="true" />{notice}</span>}
      </p>

      <section aria-labelledby="mx-sec-actions" className="mx-section">
        <h3 id="mx-sec-actions" className="mx-section__title">ACTIONS</h3>
        <ActionBar incident={i} open={action} onOpen={(a) => onAction(a)} />
        {action === 'team' && (
          <TeamForm key={`team-${pendingTo ?? ''}`} incident={i} teams={p.teams} load={p.teamLoad} pendingTo={pendingTo} onCancel={() => onAction(null)}
            onSubmit={(team) => { p.onAssignTeam(team, pendingTo); done(pendingTo ? `${team} assigned. Moved to ${STATUS_LABEL[pendingTo]}.` : `${team} assigned.`); }}
            onUnassign={() => { p.onUnassign(); done('Team unassigned.'); }} />
        )}
        {action === 'resources' && (
          <ResourcesForm incident={i} onCancel={() => onAction(null)}
            onSave={(list) => { p.onResources(list); done(`Resources saved (${diffResources(editableResources(i.resources), list).summary}).`); }} />
        )}
        {action === 'priority' && (
          <PriorityForm incident={i} onCancel={() => onAction(null)} onSubmit={(np) => { p.onPriority(np); done(`Priority changed to ${SEVERITY_META[np].label}.`); }} />
        )}
        {action === 'note' && <NoteForm onCancel={() => onAction(null)} onSubmit={(t) => { p.onNote(t); done('Note added.'); }} />}
        {action === 'status' && (
          <StatusForm incident={i} onCancel={() => onAction(null)} onNeedTeam={(to) => onAction('team', to)}
            onSubmit={(to) => { if (p.onStatus(to)) done(`Status updated to ${STATUS_LABEL[to]}.`); }} />
        )}
        {action === 'resolve' && <ResolveForm incident={i} onCancel={() => onAction(null)} onSubmit={(note) => { p.onResolve(note); done(`${i.id} resolved.`); }} />}
      </section>

      <section aria-labelledby="mx-sec-details" className="mx-section">
        <h3 id="mx-sec-details" className="mx-section__title">INCIDENT DETAILS</h3>
        <dl className="mx-dl">
          <div><dt>ID</dt><dd>{i.id}</dd></div>
          <div><dt>Type</dt><dd className="mx-dl__icon"><HazardIcon size={16} aria-hidden="true" />{i.type}</dd></div>
          <div><dt>Severity</dt><dd><StatusBadge status={i.severity} size="sm" label={STATUS_META[i.severity].label} /></dd></div>
          <div><dt>Priority</dt><dd><StatusBadge status={pr.tone} size="sm" label={pr.label} /></dd></div>
          <div><dt>Location</dt><dd>{i.location}</dd></div>
          <div className="mx-dl__wide"><dt>Description</dt><dd>{i.description}</dd></div>
          <div><dt>People affected</dt><dd>{i.peopleAffected.toLocaleString()}</dd></div>
          <div><dt>Current status</dt><dd>{STATUS_LABEL[i.status]}</dd></div>
          <div><dt>Assigned team</dt><dd className={cn(!i.team && 'is-muted')}>{i.team ?? 'No team assigned'}</dd></div>
          <div><dt>Reported</dt><dd title={clockTime(i.reportedAt)}>{relativeTime(i.reportedAt, now)} · {i.reporter}</dd></div>
          <div className="mx-dl__wide">
            <dt>Resources</dt>
            <dd>
              {i.resources.length === 0 ? <span className="is-muted">None listed</span> : (
                <ul className="mx-res-list">
                  {i.resources.map((r) => (
                    <li key={r.id}>
                      <span>{r.name}{r.quantity > 1 && <span className="mx-res-list__qty"> × {r.quantity.toLocaleString()}</span>}</span>
                      <span className="mx-res-list__tags">
                        {r.allocationId && <Badge className="badge--sm">From inventory</Badge>}
                        <Badge className="badge--sm" tone={r.state === 'assigned' ? 'safe' : r.state === 'requested' ? 'info' : 'warning'}>{RESOURCE_STATE_LABEL[r.state]}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mx-form__hint"><Link to="/resources">Assign from inventory</Link></p>
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="mx-sec-timeline" className="mx-section">
        <h3 id="mx-sec-timeline" className="mx-section__title">TIMELINE</h3>
        <ol className="mx-steps">
          {steps.map((s) => (
            <li key={s.status} className={cn('mx-step', `is-${s.state}`)} aria-current={s.state === 'current' ? 'step' : undefined}>
              <span className="mx-step__dot" aria-hidden="true">{s.state === 'done' ? <Check size={14} /> : s.state === 'current' ? <CircleCheck size={14} /> : <Circle size={12} />}</span>
              <span className="mx-step__label">{s.label}<span className="sr-only"> — {s.state === 'done' ? 'completed' : s.state === 'current' ? 'current step' : 'not reached yet'}</span></span>
              <span className="mx-step__time">
                {s.at ? <time dateTime={s.at.toISOString()}>{clockTime(s.at)}</time> : s.state === 'todo' ? 'Pending' : 'Time not recorded'}
              </span>
            </li>
          ))}
        </ol>
        <h4 className="mx-subtitle">Activity</h4>
        <ol className="mx-log" aria-label="Activity log, newest first">
          {i.log.map((e) => (
            <li key={e.id} className={cn('mx-log__item', `is-${e.kind}`)}>
              <time dateTime={e.at.toISOString()} title={relativeTime(e.at, now)}>{clockTime(e.at)}</time>
              <span className="mx-log__text">{e.kind === 'note' && <strong>Note: </strong>}{e.text}{e.author && e.kind !== 'reported' && <span className="mx-log__by"> — {e.author}</span>}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="mx-sec-alerts" className="mx-section">
        <h3 id="mx-sec-alerts" className="mx-section__title">RELATED ALERTS</h3>
        {p.relatedAlerts.length === 0 ? <p className="mx-form__hint">No live alerts for this hazard type.</p> : (
          <ul className="mx-related">
            {p.relatedAlerts.map((a) => {
              const sev = SEVERITY_META[a.severity];
              return <li key={a.id}><StatusBadge status={sev.tone} label={sev.label} size="sm" /><span>{a.title}<span className="mx-related__meta"> · {a.id} · {a.location}</span></span></li>;
            })}
          </ul>
        )}
        <p className="mx-form__hint"><Link to="/alerts">Open the Alert Center</Link></p>
      </section>
    </div>
  );
}
