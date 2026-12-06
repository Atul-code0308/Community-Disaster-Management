import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Users } from 'lucide-react';
import { Button, Modal, Select, StatusBadge } from '@/components/ui';
import type { HelpRequest } from '@/data/helpTypes';
import { HELP_STAGE_META, helpTypeMeta, peopleLabel, requestLabel, specialNeedLabel, urgencyMeta } from '@/lib/help';
import { clockTime, durationSince } from '@/lib/time';

interface Props {
  request: HelpRequest | null;
  now: number;
  /** Every team name that can take a request, free teams first. */
  teamNames: string[];
  onClose: () => void;
  onVerify: (r: HelpRequest) => void;
  onAssign: (r: HelpRequest, team: string) => void;
}

/** One help request that has no team yet: what is needed, where, how long it has waited, and the two things a coordinator can do. */
export function RequestDialog({ request, now, teamNames, onClose, onVerify, onAssign }: Props) {
  return (
    <Modal open={request !== null} onClose={onClose} size="md" title={request ? requestLabel(request) : 'Help request'}
      description="Simulated: choosing a team does not contact anyone. The resident sees the same status on the Request Help page.">
      {request && <RequestBody key={request.id} request={request} now={now} teamNames={teamNames} onClose={onClose} onVerify={onVerify} onAssign={onAssign} />}
    </Modal>
  );
}

function RequestBody({ request: r, now, teamNames, onClose, onVerify, onAssign }: Omit<Props, 'request'> & { request: HelpRequest }) {
  const meta = helpTypeMeta(r.type);
  const urgency = urgencyMeta(r.urgency);
  const stage = HELP_STAGE_META[r.stage];
  const suggested = meta.team;
  const options = useMemo(() => {
    const names = [...new Set([suggested, ...teamNames])];
    return names.map((n) => ({ value: n, label: n === suggested ? `${n} (suggested for ${meta.label.toLowerCase()})` : n }));
  }, [suggested, teamNames, meta.label]);
  const [team, setTeam] = useState(suggested);
  const [error, setError] = useState<string>();
  const Icon = meta.icon;

  const assign = () => {
    if (!team) { setError('Choose a team.'); return; }
    onAssign(r, team);
    onClose();
  };

  return (
    <div className="cdlg">
      <div className="cdlg__who">
        <StatusBadge status={urgency.tone} label={`${urgency.label} urgency`} />
        <span className="chip"><Icon size={14} aria-hidden="true" />{meta.label}</span>
        <span className="chip">{stage.label}</span>
      </div>
      <dl className="cdlg__facts">
        <div><dt><MapPin size={14} aria-hidden="true" /> Location</dt><dd>{r.location}</dd></div>
        <div><dt><Users size={14} aria-hidden="true" /> People</dt><dd>{peopleLabel(r.people)}</dd></div>
        <div><dt>Waiting</dt><dd>{durationSince(r.createdAt, now)} <span className="cdlg__sub">(since {clockTime(r.createdAt)})</span></dd></div>
        {r.specialNeeds.length > 0 && <div><dt>Special needs</dt><dd>{r.specialNeeds.map(specialNeedLabel).join(', ')}</dd></div>}
      </dl>
      <p className="cdlg__text">{r.description || 'No description given.'}</p>

      <form className="cdlg" onSubmit={(e) => { e.preventDefault(); assign(); }} noValidate>
        <Select label="Assign a team" required value={team} onChange={(e) => { setTeam(e.target.value); setError(undefined); }} options={options} error={error}
          hint="The suggested team is the one this kind of request is normally sent to." />
        <div className="cdlg__foot">
          <Link className="btn btn--ghost btn--md" to="/request-help" onClick={onClose}>Open Request Help</Link>
          {r.stage === 'received' && <Button onClick={() => { onVerify(r); onClose(); }}>Mark verified</Button>}
          <Button type="submit" variant="primary">Assign team</Button>
        </div>
      </form>
    </div>
  );
}
