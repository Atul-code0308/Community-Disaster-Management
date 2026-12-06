import { ChevronDown, Clock, MapPin, MessageSquare, UserCheck, Users } from 'lucide-react';
import { Button, Dropdown, DropdownItem, DropdownLabel } from '@/components/ui';
import type { Availability, Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { cn } from '@/lib/cn';
import { AVAILABILITIES, AVAILABILITY_HINT, AVAILABILITY_LABEL, initials } from '@/lib/volunteerCore';
import { SkillTag, VolunteerStatusBadge } from './badges';

interface Props {
  v: Volunteer;
  team?: VolunteerTeam;
  onAssign: (v: Volunteer) => void;
  onContact: (v: Volunteer) => void;
  onDetails: (v: Volunteer) => void;
  onAvailability: (v: Volunteer, a: Availability) => void;
}

/** One volunteer: who, skills, where, availability, current assignment, and the four coordinator actions. */
export function VolunteerCard({ v, team, onAssign, onContact, onDetails, onAvailability }: Props) {
  return (
    <li className={cn('vcard', `vcard--${v.status}`)} data-testid={`volunteer-${v.id}`}>
      <div className="vcard__head">
        <span className="vavatar" aria-hidden="true">{initials(v.name)}</span>
        <div className="vcard__title">
          <h3 className="vcard__name">{v.name}</h3>
          <p className="vcard__loc"><MapPin size={14} aria-hidden="true" />{v.location}</p>
        </div>
        <VolunteerStatusBadge status={v.status} />
      </div>

      <ul className="vtags" aria-label={`Skills of ${v.name}`}>
        {v.skills.map((s, i) => <li key={s}><SkillTag skill={s} primary={i === 0} /></li>)}
      </ul>

      <dl className="vcard__facts">
        <div><dt>Availability</dt><dd><Clock size={14} aria-hidden="true" />{AVAILABILITY_LABEL[v.availability]}</dd></div>
        <div>
          <dt>Current assignment</dt>
          <dd>{v.assignment ? <span className="vcard__assign"><strong>{v.assignment.label}</strong><small>{v.assignment.location}</small></span> : <span className="vcard__none">None</span>}</dd>
        </div>
        {team && <div><dt>Team</dt><dd><Users size={14} aria-hidden="true" />{team.name}</dd></div>}
      </dl>

      <div className="vcard__actions">
        <Button size="sm" variant={v.status === 'available' ? 'primary' : 'secondary'} leadingIcon={<UserCheck size={16} aria-hidden="true" />} onClick={() => onAssign(v)} aria-label={`Assign ${v.name}`}>Assign</Button>
        <Button size="sm" leadingIcon={<MessageSquare size={16} aria-hidden="true" />} onClick={() => onContact(v)} aria-label={`Contact ${v.name}`}>Contact</Button>
        <Dropdown
          label={`Change availability for ${v.name}`} triggerClassName="btn btn--secondary btn--sm" align="start"
          trigger={<>Availability<ChevronDown size={16} aria-hidden="true" /></>}
        >
          <DropdownLabel>Availability</DropdownLabel>
          {AVAILABILITIES.map((a) => (
            <DropdownItem key={a} selected={v.availability === a} onClick={() => onAvailability(v, a)}>
              {AVAILABILITY_LABEL[a]}<span className="dropdown__meta">{AVAILABILITY_HINT[a]}</span>
            </DropdownItem>
          ))}
        </Dropdown>
        <Button size="sm" variant="ghost" onClick={() => onDetails(v)} aria-label={`View details for ${v.name}`}>View details</Button>
      </div>
    </li>
  );
}
