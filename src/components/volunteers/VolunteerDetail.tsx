import { Mail, MessageSquare, Phone, UserCheck } from 'lucide-react';
import { Button, Modal, Select } from '@/components/ui';
import type { Availability, Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { useNow } from '@/hooks/useNow';
import { relativeTime } from '@/lib/time';
import {
  AVAILABILITIES, AVAILABILITY_HINT, AVAILABILITY_LABEL, STATUS_ACTION_LABEL, statusActions, type StatusAction,
} from '@/lib/volunteerCore';
import { SkillTag, VolunteerStatusBadge } from './badges';

interface Props {
  volunteer: Volunteer | null;
  team?: VolunteerTeam;
  /** Message from the last action on this volunteer, shown inside the panel. */
  feedback?: { ok: boolean; text: string } | null;
  onClose: () => void;
  onAssign: (v: Volunteer) => void;
  onContact: (v: Volunteer) => void;
  onAvailability: (v: Volunteer, a: Availability) => void;
  onStatusAction: (v: Volunteer, a: StatusAction) => void;
}

/** Full profile in a side panel, with the status and availability controls. Always shows the live roster entry. */
export function VolunteerDetail({ volunteer: v, team, feedback, onClose, onAssign, onContact, onAvailability, onStatusAction }: Props) {
  const now = useNow();
  return (
    <Modal open={v !== null} onClose={onClose} size="drawer" title={v?.name ?? 'Volunteer'} description={v ? `${v.location} · last active ${relativeTime(v.lastActive, now)}` : undefined}
      footer={v && (
        <>
          <Button leadingIcon={<MessageSquare size={16} aria-hidden="true" />} onClick={() => onContact(v)}>Contact</Button>
          <Button variant="primary" leadingIcon={<UserCheck size={16} aria-hidden="true" />} onClick={() => onAssign(v)}>{v.status === 'assigned' ? 'Reassign' : 'Assign'}</Button>
        </>
      )}>
      {v && (
        <div className="vdetail">
          <div className="vdetail__top"><VolunteerStatusBadge status={v.status} /><span className="vdetail__id">ID {v.id}</span></div>
          {feedback && <p className={feedback.ok ? 'vdetail__ok' : 'field__error'} role={feedback.ok ? 'status' : 'alert'}>{feedback.text}</p>}

          <section aria-labelledby="vd-skills"><h3 id="vd-skills">Skills & certifications</h3>
            <ul className="vtags">{v.skills.map((s, i) => <li key={s}><SkillTag skill={s} primary={i === 0} /></li>)}</ul>
            <ul className="vdetail__list">{v.certifications.map((c) => <li key={c}>{c}</li>)}</ul>
            <p className="vdetail__muted">Languages: {v.languages.join(', ')}</p>
          </section>

          <section aria-labelledby="vd-assign"><h3 id="vd-assign">Current assignment</h3>
            {v.assignment ? (
              <div className="vdetail__box">
                <p><strong>{v.assignment.label}</strong></p>
                <p>{v.assignment.location}</p>
                <p className="vdetail__muted">Since {relativeTime(v.assignment.at, now)}{v.assignment.note ? ` · “${v.assignment.note}”` : ''}</p>
              </div>
            ) : <p className="vdetail__muted">Not assigned to anything.</p>}
            <p className="vdetail__muted">Team: {team ? team.name : 'not in a team'}</p>
            {v.note && !v.assignment && <p className="vdetail__muted">Note: {v.note}</p>}
          </section>

          <section aria-labelledby="vd-status"><h3 id="vd-status">Status</h3>
            <div className="vdetail__row">
              {statusActions(v).map((a) => <Button key={a} size="sm" onClick={() => onStatusAction(v, a)}>{STATUS_ACTION_LABEL[a]}</Button>)}
            </div>
            <Select label="Availability" value={v.availability} onChange={(e) => onAvailability(v, e.target.value as Availability)}
              hint={AVAILABILITY_HINT[v.availability]} options={AVAILABILITIES.map((a) => ({ value: a, label: AVAILABILITY_LABEL[a] }))} />
          </section>

          <section aria-labelledby="vd-contact"><h3 id="vd-contact">Contact</h3>
            <p className="vdetail__line"><Phone size={16} aria-hidden="true" />{v.phone}</p>
            <p className="vdetail__line"><Mail size={16} aria-hidden="true" />{v.email}</p>
            <p className="vdetail__muted">Demo contact details. Nothing is dialled or sent from here.</p>
          </section>
        </div>
      )}
    </Modal>
  );
}
