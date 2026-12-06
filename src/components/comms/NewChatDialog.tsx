import { useState } from 'react';
import { Button, Modal, Select } from '@/components/ui';
import type { Volunteer } from '@/data/volunteerTypes';
import { convId, type IncidentRef } from '@/lib/commsCore';
import { SKILL_LABEL } from '@/lib/volunteerCore';

interface Props { open: boolean; incidents: IncidentRef[]; volunteers: Volunteer[]; onClose: () => void; onStart: (id: string) => void }

/** Start an incident chat or a direct chat with one volunteer. Team chats already exist for every team. */
export function NewChatDialog({ open, incidents, volunteers, onClose, onStart }: Props) {
  return (
    <Modal open={open} onClose={onClose} size="sm" title="New conversation" description="Team chats already exist for every team. Start an incident chat or message one volunteer.">
      {open && <Form incidents={incidents} volunteers={volunteers} onClose={onClose} onStart={onStart} />}
    </Modal>
  );
}

function Form({ incidents, volunteers, onClose, onStart }: Omit<Props, 'open'>) {
  const [kind, setKind] = useState<'incident' | 'volunteer'>('incident');
  const [target, setTarget] = useState('');
  const [error, setError] = useState<string>();
  const options = kind === 'incident'
    ? incidents.map((i) => ({ value: convId.incident(i.id), label: `${i.id} · ${i.type}, ${i.location}` }))
    : volunteers.map((v) => ({ value: convId.dm(v.id), label: `${v.name} · ${SKILL_LABEL[v.skills[0]]}` }));
  return (
    <form className="vdlg" onSubmit={(e) => { e.preventDefault(); if (!target) { setError('Choose who or what the conversation is about.'); return; } onStart(target); onClose(); }} noValidate>
      <Select label="Type" value={kind} onChange={(e) => { setKind(e.target.value as 'incident' | 'volunteer'); setTarget(''); setError(undefined); }}
        options={[{ value: 'incident', label: 'Incident chat' }, { value: 'volunteer', label: 'Volunteer (direct message)' }]} />
      <Select label={kind === 'incident' ? 'Incident' : 'Volunteer'} required value={target} onChange={(e) => { setTarget(e.target.value); setError(undefined); }} error={error}
        placeholder={kind === 'incident' ? 'Choose an incident' : 'Choose a volunteer'} options={options} />
      <div className="vdlg__foot"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Start conversation</Button></div>
    </form>
  );
}
