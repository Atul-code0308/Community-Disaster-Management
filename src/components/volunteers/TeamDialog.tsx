import { useMemo, useState } from 'react';
import { Button, Input, Modal, Select } from '@/components/ui';
import type { TeamDraft, Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import {
  byReadiness, hasErrors, MAX_TEAM_SIZE, MIN_TEAM_SIZE, SKILL_LABEL, teamOf, validateTeamDraft, type Result,
} from '@/lib/volunteerCore';
import { VolunteerStatusBadge } from './badges';

interface Props {
  /** 'create' for a new team, a team to edit it, null = closed. */
  mode: 'create' | VolunteerTeam | null;
  communityId: string;
  volunteers: Volunteer[];
  teams: VolunteerTeam[];
  onClose: () => void;
  onSubmit: (draft: TeamDraft, editing?: VolunteerTeam) => Result;
}

export function TeamDialog({ mode, communityId, volunteers, teams, onClose, onSubmit }: Props) {
  const editing = mode && mode !== 'create' ? mode : undefined;
  return (
    <Modal open={mode !== null} onClose={onClose} size="lg" title={editing ? `Edit ${editing.name}` : 'New response team'}
      description={`Group ${MIN_TEAM_SIZE}–${MAX_TEAM_SIZE} volunteers into a team. A volunteer can belong to one team at a time.`}>
      {mode && <TeamForm key={editing?.id ?? 'new'} editing={editing} communityId={communityId} volunteers={volunteers} teams={teams} onClose={onClose} onSubmit={onSubmit} />}
    </Modal>
  );
}

function TeamForm({ editing, communityId, volunteers, teams, onClose, onSubmit }: Omit<Props, 'mode'> & { editing?: VolunteerTeam }) {
  const [draft, setDraft] = useState<TeamDraft>({ name: editing?.name ?? '', focus: editing?.focus ?? '', leaderId: editing?.leaderId ?? '', memberIds: editing?.memberIds ?? [] });
  const [query, setQuery] = useState('');
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<string>();

  const roster = useMemo(() => ({ volunteers, teams }), [volunteers, teams]);
  const errors = useMemo(() => (touched ? validateTeamDraft(roster, communityId, draft, editing?.id) : {}), [touched, roster, communityId, draft, editing?.id]);
  const sorted = useMemo(() => [...volunteers].sort(byReadiness), [volunteers]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? sorted.filter((v) => `${v.name} ${v.location} ${v.skills.map((s) => SKILL_LABEL[s]).join(' ')}`.toLowerCase().includes(q)) : sorted;
  }, [sorted, query]);
  const selected = draft.memberIds.map((id) => volunteers.find((v) => v.id === id)).filter((v): v is Volunteer => !!v);

  const toggle = (v: Volunteer) => setDraft((d) => {
    const memberIds = d.memberIds.includes(v.id) ? d.memberIds.filter((x) => x !== v.id) : [...d.memberIds, v.id];
    return { ...d, memberIds, leaderId: memberIds.includes(d.leaderId) ? d.leaderId : (memberIds[0] ?? '') };
  });

  const submit = () => {
    setTouched(true);
    if (hasErrors(validateTeamDraft(roster, communityId, draft, editing?.id))) return;
    const res = onSubmit(draft, editing);
    if (!res.ok) { setFailure(res.error); return; }
    onClose();
  };

  return (
    <form className="vdlg" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <div className="vdlg__two">
        <Input label="Team name" required maxLength={40} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} error={errors.name} placeholder="e.g. Eastbank Medical Crew" />
        <Input label="Focus (optional)" maxLength={60} value={draft.focus} onChange={(e) => setDraft((d) => ({ ...d, focus: e.target.value }))} placeholder="e.g. Evacuation support" />
      </div>

      <fieldset className="vpick" aria-describedby="vpick-count">
        <legend className="field__label">Members <span className="field__req" aria-hidden="true">*</span></legend>
        <Input label="Search volunteers" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, skill or location" />
        <p id="vpick-count" className="vpick__count" role="status" aria-live="polite">{draft.memberIds.length} selected (min {MIN_TEAM_SIZE}, max {MAX_TEAM_SIZE})</p>
        <ul className="vpick__list">
          {shown.map((v) => {
            const other = teamOf(teams, v.id);
            const taken = !!other && other.id !== editing?.id;
            const checked = draft.memberIds.includes(v.id);
            return (
              <li key={v.id} className={taken ? 'is-taken' : undefined}>
                <label className="vpick__row">
                  <input type="checkbox" checked={checked} disabled={taken || (!checked && draft.memberIds.length >= MAX_TEAM_SIZE)} onChange={() => toggle(v)} />
                  <span className="vpick__name">{v.name}<small>{SKILL_LABEL[v.skills[0]]} · {v.location}</small></span>
                  {taken ? <span className="vpick__taken">In {other!.name}</span> : <VolunteerStatusBadge status={v.status} size="sm" />}
                </label>
              </li>
            );
          })}
          {shown.length === 0 && <li className="vpick__empty">No volunteers match “{query}”.</li>}
        </ul>
        {errors.members && <p className="field__error" role="alert">{errors.members}</p>}
      </fieldset>

      <Select label="Team leader" required value={draft.leaderId} onChange={(e) => setDraft((d) => ({ ...d, leaderId: e.target.value }))} error={errors.leader}
        placeholder={selected.length ? 'Choose a leader' : 'Select members first'} options={selected.map((v) => ({ value: v.id, label: v.name }))} disabled={selected.length === 0} />
      {failure && <p className="field__error" role="alert">{failure}</p>}

      <div className="vdlg__foot">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary">{editing ? 'Save changes' : 'Create team'}</Button>
      </div>
    </form>
  );
}
