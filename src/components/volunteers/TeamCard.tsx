import { useState } from 'react';
import { Crown, MapPin, MessageSquare, Pencil, Send, Trash2, Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, StatusBadge } from '@/components/ui';
import type { Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { convId } from '@/lib/commsCore';
import { cn } from '@/lib/cn';
import { SKILL_LABEL, teamState, type TeamState } from '@/lib/volunteerCore';
import { VolunteerStatusBadge } from './badges';

const STATE: Record<TeamState, { tone: 'info' | 'warning' | 'inactive'; label: string }> = {
  on_duty: { tone: 'info', label: 'ON DUTY' }, assigned: { tone: 'warning', label: 'ASSIGNED' }, standby: { tone: 'inactive', label: 'STANDBY' },
};
const SHOWN = 5;

interface Props {
  team: VolunteerTeam;
  members: Volunteer[];
  onAssign: (t: VolunteerTeam) => void;
  onRelease: (t: VolunteerTeam) => void;
  onEdit: (t: VolunteerTeam) => void;
  onDisband: (t: VolunteerTeam) => void;
  onMember: (v: Volunteer) => void;
}

export function TeamCard({ team, members, onAssign, onRelease, onEdit, onDisband, onMember }: Props) {
  const [all, setAll] = useState(false);
  const st = STATE[teamState(team, members)];
  const ready = members.filter((m) => m.status === 'available' || m.status === 'assigned').length;
  const shown = all ? members : members.slice(0, SHOWN);
  const mix = new Map<string, number>();
  members.forEach((m) => mix.set(m.skills[0], (mix.get(m.skills[0]) ?? 0) + 1));

  return (
    <li className={cn('tcard', `tcard--${teamState(team, members)}`)} data-testid={`team-${team.id}`}>
      <div className="tcard__head">
        <div className="tcard__title"><h3 className="tcard__name">{team.name}</h3>{team.focus && <p className="tcard__focus">{team.focus}</p>}</div>
        <StatusBadge status={st.tone} label={st.label} />
      </div>

      <p className="tcard__assign">
        <MapPin size={14} aria-hidden="true" />
        {team.assignment ? <span>Assigned to <strong>{team.assignment.label}</strong> · {team.assignment.location}</span> : <span>No assignment. On standby.</span>}
      </p>

      <p className="tcard__mix">{members.length} volunteers · {ready} ready · {[...mix].map(([k, n]) => `${n} ${SKILL_LABEL[k as keyof typeof SKILL_LABEL]}`).join(', ')}</p>

      <ul className="tmembers" aria-label={`Members of ${team.name}`}>
        {shown.map((m) => (
          <li key={m.id}>
            <button type="button" className="tmember" onClick={() => onMember(m)} aria-label={`View details for ${m.name}`}>
              <span className="tmember__name">{m.name}{m.id === team.leaderId && <span className="tmember__lead"><Crown size={12} aria-hidden="true" />Leader</span>}</span>
              <VolunteerStatusBadge status={m.status} size="sm" />
            </button>
          </li>
        ))}
      </ul>
      {members.length > SHOWN && <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)} aria-expanded={all}>{all ? 'Show fewer members' : `Show all ${members.length} members`}</Button>}

      <div className="tcard__actions">
        <Button size="sm" variant="primary" leadingIcon={<Send size={16} aria-hidden="true" />} onClick={() => onAssign(team)}>{team.assignment ? 'Reassign team' : 'Assign team'}</Button>
        {team.assignment && <Button size="sm" leadingIcon={<Undo2 size={16} aria-hidden="true" />} onClick={() => onRelease(team)}>Release</Button>}
        <Link className="btn btn--secondary btn--sm" to={`/messages?c=${encodeURIComponent(convId.team(team.id))}`}><MessageSquare size={16} aria-hidden="true" />Team chat</Link>
        <Button size="sm" leadingIcon={<Pencil size={16} aria-hidden="true" />} onClick={() => onEdit(team)}>Edit</Button>
        <Button size="sm" variant="ghost" leadingIcon={<Trash2 size={16} aria-hidden="true" />} onClick={() => onDisband(team)}>Disband</Button>
      </div>
    </li>
  );
}
