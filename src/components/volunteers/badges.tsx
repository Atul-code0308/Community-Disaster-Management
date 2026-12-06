import { Cross, LifeBuoy, Package, Radio, Stethoscope, Truck, Utensils, Wrench, type LucideIcon } from 'lucide-react';
import { StatusBadge } from '@/components/ui';
import type { VolunteerSkill, VolunteerStatus } from '@/data/volunteerTypes';
import { cn } from '@/lib/cn';
import type { Status } from '@/lib/status';
import { STATUS_LABEL, SKILL_LABEL } from '@/lib/volunteerCore';

export const SKILL_ICON: Record<VolunteerSkill, LucideIcon> = {
  medical: Stethoscope, search_rescue: LifeBuoy, first_aid: Cross, logistics: Package,
  transportation: Truck, communications: Radio, food_distribution: Utensils, technical_support: Wrench,
};

/** Colour + icon + the status word, so status is never colour-only. */
export const STATUS_TONE: Record<VolunteerStatus, Status> = { available: 'safe', assigned: 'warning', on_duty: 'info', offline: 'inactive' };

export function VolunteerStatusBadge({ status, size = 'md' }: { status: VolunteerStatus; size?: 'sm' | 'md' }) {
  return <StatusBadge status={STATUS_TONE[status]} label={STATUS_LABEL[status]} size={size} />;
}

export function SkillTag({ skill, primary }: { skill: VolunteerSkill; primary?: boolean }) {
  const Icon = SKILL_ICON[skill];
  return <span className={cn('vtag', primary && 'vtag--primary')}><Icon size={14} aria-hidden="true" />{SKILL_LABEL[skill]}</span>;
}

