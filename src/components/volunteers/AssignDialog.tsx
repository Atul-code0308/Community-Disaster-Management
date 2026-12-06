import { useState } from 'react';
import { Button, EmergencyBanner, Modal, Select, Textarea } from '@/components/ui';
import type { Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import type { AssignTarget } from '@/lib/assignTargets';
import { assignBlocker, STATUS_LABEL, type Result } from '@/lib/volunteerCore';

export type AssignSubject = { kind: 'volunteer'; volunteer: Volunteer } | { kind: 'team'; team: VolunteerTeam; members: Volunteer[] };

interface Props {
  subject: AssignSubject | null;
  targets: AssignTarget[];
  onClose: () => void;
  /** Returns the outcome so a refusal can be shown here without closing the dialog. */
  onConfirm: (target: AssignTarget, note: string) => Result;
}

/** Pick an open incident or shelter for one volunteer or a whole team. Rules (offline / on duty) are explained, not hidden. */
export function AssignDialog({ subject, targets, onClose, onConfirm }: Props) {
  return (
    <Modal open={subject !== null} onClose={onClose} size="md"
      title={subject?.kind === 'team' ? `Assign ${subject.team.name}` : subject ? `Assign ${subject.volunteer.name}` : 'Assign'}
      description="Choose an open incident or an open shelter. This is a simulated assignment; nobody is actually notified.">
      {subject && <AssignForm key={subject.kind === 'team' ? subject.team.id : subject.volunteer.id} subject={subject} targets={targets} onClose={onClose} onConfirm={onConfirm} />}
    </Modal>
  );
}

function AssignForm({ subject, targets, onClose, onConfirm }: Required<Pick<Props, 'targets' | 'onClose' | 'onConfirm'>> & { subject: AssignSubject }) {
  const [key, setKey] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  const blocker = subject.kind === 'volunteer' ? assignBlocker(subject.volunteer) : null;
  const ready = subject.kind === 'team' ? subject.members.filter((m) => m.status === 'available' || m.status === 'assigned') : [];
  const skipped = subject.kind === 'team' ? subject.members.filter((m) => m.status === 'offline' || m.status === 'on_duty') : [];
  const teamBlocked = subject.kind === 'team' && ready.length === 0;
  const current = subject.kind === 'volunteer' ? subject.volunteer.assignment : subject.team.assignment;

  const submit = () => {
    const target = targets.find((t) => t.key === key);
    if (!target) { setError('Choose where to send them.'); return; }
    const res = onConfirm(target, note);
    if (!res.ok) { setError(res.error); return; }
    onClose();
  };

  return (
    <form className="vdlg" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      {blocker && <EmergencyBanner status="warning" title="Cannot assign right now">{blocker}</EmergencyBanner>}
      {subject.kind === 'team' && (
        <div className="vdlg__sum" role="status">
          <p><strong>{ready.length}</strong> of {subject.members.length} members will be sent.</p>
          {skipped.length > 0 && <p className="vdlg__skip">Skipped: {skipped.map((m) => `${m.name} (${STATUS_LABEL[m.status].toLowerCase()})`).join(', ')}.</p>}
          {teamBlocked && <p className="vdlg__skip">Nobody in this team is ready. Release on-duty members or bring offline members online first.</p>}
        </div>
      )}
      {current && <p className="vdlg__current">Currently: <strong>{current.label}</strong> · {current.location}. Choosing a new target reassigns.</p>}

      <Select label="Send to" required value={key} onChange={(e) => { setKey(e.target.value); setError(undefined); }}
        placeholder={targets.length ? 'Choose an incident or shelter' : 'No open incidents or shelters'}
        options={targets.map((t) => ({ value: t.key, label: t.option }))} disabled={!!blocker || teamBlocked || targets.length === 0} />
      <Textarea label="Instructions (optional)" rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} hint="Up to 200 characters, e.g. “Bring first-aid kit”." disabled={!!blocker || teamBlocked} />
      {error && <p className="field__error" role="alert">{error}</p>}

      <div className="vdlg__foot">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!!blocker || teamBlocked}>{subject.kind === 'team' ? 'Assign team' : 'Assign volunteer'}</Button>
      </div>
    </form>
  );
}
