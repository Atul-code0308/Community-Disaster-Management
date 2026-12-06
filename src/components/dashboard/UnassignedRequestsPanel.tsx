import { useState } from 'react';
import { CircleCheck, Clock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, StatusBadge } from '@/components/ui';
import type { HelpRequest } from '@/data/helpTypes';
import { isUrgentRequest } from '@/lib/coordinator';
import { HELP_STAGE_META, helpTypeMeta, peopleLabel, requestLabel, urgencyMeta } from '@/lib/help';
import { durationSince } from '@/lib/time';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

const MAX = 5;

interface Props {
  requests: HelpRequest[];
  now: number;
  loading?: boolean;
  onOpen: (r: HelpRequest) => void;
  onVerify: (r: HelpRequest) => void;
}

/** Help requests nobody has been sent to yet: the most urgent and longest-waiting first. The card opens the request; the buttons act on it. */
export function UnassignedRequestsPanel({ requests, now, loading, onOpen, onVerify }: Props) {
  const [all, setAll] = useState(false);
  const urgent = requests.filter(isUrgentRequest).length;
  const people = requests.reduce((n, r) => n + r.people, 0);
  const shown = all ? requests : requests.slice(0, MAX);
  const hidden = requests.length - shown.length;
  return (
    <Card id="panel-requests" tabIndex={-1} className="panel-focus" title="Unassigned help requests" flush actions={<ViewAll to="/request-help" label="Open the Request Help page" />}
      description={loading ? undefined : requests.length ? `${requests.length} waiting · ${peopleLabel(people)}${urgent ? ` · ${urgent} urgent` : ''}` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading help requests…">
        {requests.length === 0 ? (
          <EmptyState icon={<CircleCheck size={26} />} title="Every request has a team" description="No open help request is waiting for a team. New requests appear here as residents send them." />
        ) : (
          <ul className="req-list">
            {shown.map((r) => {
              const meta = helpTypeMeta(r.type);
              const Icon = meta.icon;
              const urgency = urgencyMeta(r.urgency);
              return (
                <li key={r.id} className={`req-item req-item--${urgency.tone} click-card`}>
                  <div className="req-item__top">
                    <StatusBadge status={urgency.tone} label={urgency.label} size="sm" />
                    <span className="incident-item__id">#{r.id}</span>
                    <Badge tone={r.stage === 'verified' ? 'safe' : 'neutral'} className="badge--sm">{HELP_STAGE_META[r.stage].label}</Badge>
                    <span className="req-item__wait"><Clock size={14} aria-hidden="true" /><span className="sr-only">Waiting </span>{durationSince(r.createdAt, now)}</span>
                  </div>
                  <h3 className="req-item__title">
                    <Icon size={16} aria-hidden="true" />
                    <button type="button" className="click-card__link click-card__btn" onClick={() => onOpen(r)} aria-label={`${requestLabel(r)}, ${meta.label}, ${r.location}. Open details`}>{meta.label}</button>
                  </h3>
                  <p className="meta-row">
                    <span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{r.location}</span>
                    <span><Users size={14} aria-hidden="true" />{peopleLabel(r.people)}</span>
                  </p>
                  <div className="row-actions">
                    {r.stage === 'received' && <Button size="sm" onClick={() => onVerify(r)} leadingIcon={<ShieldCheck size={16} aria-hidden="true" />} aria-label={`Verify ${requestLabel(r)}`}>Verify</Button>}
                    <Button size="sm" variant="primary" onClick={() => onOpen(r)} aria-label={`Assign a team to ${requestLabel(r)}`}>Assign team</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {(hidden > 0 || all) && requests.length > MAX && (
          <p className="more-note"><button type="button" className="linkish" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show ${hidden} more`}</button></p>
        )}
      </PanelBody>
    </Card>
  );
}
