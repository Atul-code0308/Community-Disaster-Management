import { CircleSlash, ClipboardCheck, HeartHandshake, Siren, UserCheck } from 'lucide-react';
import { StatCard } from '@/components/ui';
import type { VolunteerSkill } from '@/data/volunteerTypes';
import { VOLUNTEER_SKILLS } from '@/data/volunteerTypes';
import { cn } from '@/lib/cn';
import { SKILL_LABEL, type summarizeVolunteers } from '@/lib/volunteerCore';
import { SKILL_ICON } from './badges';

type Summary = ReturnType<typeof summarizeVolunteers>;

/** Status counts, plus skill tiles that double as skill filters (with how many of each skill are free right now). */
export function VolunteerSummary({ s, activeSkills, onToggleSkill }: { s: Summary; activeSkills: VolunteerSkill[]; onToggleSkill: (k: VolunteerSkill) => void }) {
  return (
    <>
      <section className="vm-summary" aria-label="Volunteer totals">
        <StatCard label="Registered" value={s.total} icon={<HeartHandshake size={18} />} />
        <StatCard label="Available" value={s.available} icon={<UserCheck size={18} />} status="safe" />
        <StatCard label="Assigned" value={s.assigned} icon={<ClipboardCheck size={18} />} status="warning" />
        <StatCard label="On duty" value={s.onDuty} icon={<Siren size={18} />} status="info" />
        <StatCard label="Offline" value={s.offline} icon={<CircleSlash size={18} />} status="inactive" />
      </section>

      <section aria-labelledby="vm-skills-title" className="vm-skills">
        <h2 id="vm-skills-title" className="vm-skills__title">Skills <span>filter by one or more</span></h2>
        <ul className="vm-skill-list">
          {VOLUNTEER_SKILLS.map((k) => {
            const Icon = SKILL_ICON[k]; const c = s.bySkill[k]; const on = activeSkills.includes(k);
            return (
              <li key={k}>
                <button type="button" className={cn('vm-skill', on && 'is-active')} aria-pressed={on} onClick={() => onToggleSkill(k)} aria-label={`${SKILL_LABEL[k]}: ${c.available} available of ${c.total}`}>
                  <span className="vm-skill__top"><Icon size={18} aria-hidden="true" />{SKILL_LABEL[k]}</span>
                  <span className="vm-skill__foot"><strong>{c.available}</strong> available <span aria-hidden="true">·</span> {c.total} total</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
