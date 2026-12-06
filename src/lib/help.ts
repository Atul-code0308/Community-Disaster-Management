import {
  Accessibility, Baby, Bus, CircleAlert, CircleCheck, CircleHelp, ClipboardCheck, Droplets, Ear, Footprints, House, Info, Languages, LifeBuoy,
  OctagonAlert, PawPrint, Pill, Radio, ShieldCheck, Stethoscope, Truck, TriangleAlert, UserRound, UserSearch, Utensils, Wind,
  type LucideIcon,
} from 'lucide-react';
import type { HelpNeed } from '@/data/dashboardTypes';
import { HELP_STAGES, type HelpRequest, type HelpStage, type HelpType, type HelpUrgency, type SpecialNeed } from '@/data/helpTypes';
import type { Status } from '@/lib/status';

/** Order = order of the big buttons on step 1. */
export const HELP_TYPES: { value: HelpType; label: string; icon: LucideIcon; hint: string; team: string; need: HelpNeed; placeholder: string }[] = [
  { value: 'medical', label: 'Medical Assistance', icon: Stethoscope, hint: 'Injury, illness, medicine', team: 'Ambulance 2', need: 'medical', placeholder: 'What happened? Who needs care, and what are the symptoms?' },
  { value: 'rescue', label: 'Rescue', icon: LifeBuoy, hint: 'Trapped or in danger', team: 'Rescue Team 3', need: 'rescue', placeholder: 'Where exactly are you trapped? What is the danger (water, fire, collapse)?' },
  { value: 'evacuation', label: 'Evacuation', icon: Footprints, hint: 'Need to get out safely', team: 'Evacuation Unit 1', need: 'evacuation', placeholder: 'Why can you not leave on your own? Is the route blocked?' },
  { value: 'food', label: 'Food', icon: Utensils, hint: 'Meals, baby food', team: 'Relief Kitchen Volunteers', need: 'water_food', placeholder: 'How many meals do you need? Any allergies or baby food?' },
  { value: 'water', label: 'Water', icon: Droplets, hint: 'Safe drinking water', team: 'Water Distribution Team', need: 'water_food', placeholder: 'How much water do you need? Is your tap water unsafe?' },
  { value: 'shelter', label: 'Shelter', icon: House, hint: 'A safe place to stay', team: 'Shelter Coordination Desk', need: 'shelter', placeholder: 'Why do you need shelter? How long might you need it?' },
  { value: 'transportation', label: 'Transportation', icon: Bus, hint: 'A ride to safety or care', team: 'Transport Volunteers', need: 'mobility', placeholder: 'Where do you need to go? Do you need a wheelchair-accessible vehicle?' },
  { value: 'missing_person', label: 'Missing Person', icon: UserSearch, hint: 'Cannot find someone', team: 'Search & Welfare Team', need: 'missing_person', placeholder: 'Name, age, what they look like and wear, and where they were last seen.' },
  { value: 'other', label: 'Other', icon: CircleHelp, hint: 'Something else', team: 'Response Coordination Desk', need: 'other', placeholder: 'Tell us what kind of help you need.' },
];
export const helpTypeMeta = (t: HelpType) => HELP_TYPES.find((x) => x.value === t) ?? HELP_TYPES[HELP_TYPES.length - 1];

/** Descriptions are mandatory for these, because the type alone does not say what is needed. */
export const DESCRIPTION_REQUIRED: HelpType[] = ['other', 'missing_person'];
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;
export const LOCATION_MIN = 3;
export const PEOPLE_MAX = 10_000;

export const HELP_URGENCIES: { value: HelpUrgency; label: string; hint: string; icon: LucideIcon; tone: Status; rank: number }[] = [
  { value: 'critical', label: 'CRITICAL', hint: 'Life is in immediate danger', icon: OctagonAlert, tone: 'critical', rank: 0 },
  { value: 'high', label: 'HIGH', hint: 'Serious. Help needed very soon', icon: TriangleAlert, tone: 'high', rank: 1 },
  { value: 'medium', label: 'MEDIUM', hint: 'Needs help today, not in danger now', icon: CircleAlert, tone: 'warning', rank: 2 },
  { value: 'low', label: 'LOW', hint: 'Can wait. Not urgent', icon: CircleCheck, tone: 'safe', rank: 3 },
];
export const urgencyMeta = (u: HelpUrgency) => HELP_URGENCIES.find((x) => x.value === u)!;

export const SPECIAL_NEEDS: { value: SpecialNeed; label: string; icon: LucideIcon }[] = [
  { value: 'mobility', label: 'Wheelchair or mobility aid', icon: Accessibility },
  { value: 'elderly', label: 'Elderly person', icon: UserRound },
  { value: 'children', label: 'Baby or young children', icon: Baby },
  { value: 'pregnant', label: 'Pregnant', icon: Info },
  { value: 'medication', label: 'Needs regular medication', icon: Pill },
  { value: 'oxygen', label: 'Oxygen or medical equipment', icon: Wind },
  { value: 'sensory', label: 'Hearing or vision impairment', icon: Ear },
  { value: 'language', label: 'Needs an interpreter', icon: Languages },
  { value: 'pets', label: 'Pets or animals', icon: PawPrint },
];
export const specialNeedLabel = (n: SpecialNeed) => SPECIAL_NEEDS.find((x) => x.value === n)?.label ?? n;

/** Request Received ↓ Verified ↓ Team Assigned ↓ Help On The Way ↓ Assistance Provided */
export const HELP_STAGE_META: Record<HelpStage, { label: string; icon: LucideIcon; hint: string; tone: Status }> = {
  received: { label: 'REQUEST RECEIVED', icon: Radio, hint: 'We have your request and it is in the queue.', tone: 'info' },
  verified: { label: 'VERIFIED', icon: ShieldCheck, hint: 'The details are checked and your request is prioritised.', tone: 'info' },
  team_assigned: { label: 'TEAM ASSIGNED', icon: ClipboardCheck, hint: 'A team has been chosen for your request.', tone: 'warning' },
  on_the_way: { label: 'HELP ON THE WAY', icon: Truck, hint: 'The team is travelling to you. Stay where you are if it is safe.', tone: 'high' },
  provided: { label: 'ASSISTANCE PROVIDED', icon: CircleCheck, hint: 'Help has been given and the request is closed.', tone: 'safe' },
};

export const stageIndex = (s: HelpStage) => HELP_STAGES.indexOf(s);
export const isOpen = (r: HelpRequest) => r.stage !== 'provided';
export const requestLabel = (r: HelpRequest) => `HELP REQUEST #${r.id}`;
export const lastUpdate = (r: HelpRequest) => r.history[r.history.length - 1]?.at ?? r.createdAt;
/** The team is only named once a team is actually assigned. */
export const assignedTeamLabel = (r: HelpRequest) => (stageIndex(r.stage) >= stageIndex('team_assigned') ? (r.assignedTeam ?? helpTypeMeta(r.type).team) : 'Not assigned yet');
export const peopleLabel = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** Demo clock: a request filed in this session moves to its next stage this often, until "Help on the way". */
export const HELP_STEP_MS = 5000;

/** Moves a request one stage forward (pure). Names the team when it reaches "Team assigned". */
export function advanceHelp(r: HelpRequest, at: Date = new Date()): HelpRequest {
  const next = HELP_STAGES[stageIndex(r.stage) + 1];
  if (!next) return r;
  const assignedTeam = r.assignedTeam ?? (stageIndex(next) >= stageIndex('team_assigned') ? helpTypeMeta(r.type).team : undefined);
  return { ...r, stage: next, assignedTeam, history: [...r.history, { stage: next, at }] };
}

/** Coordinator action: mark a freshly received request as verified (pure). Anything further along is left alone. */
export function verifyHelp(r: HelpRequest, at: Date = new Date()): HelpRequest {
  if (r.stage !== 'received') return r;
  return { ...r, stage: 'verified', history: [...r.history, { stage: 'verified', at }] };
}

/** Coordinator action: put a named team on a request that has none yet (pure). Records "verified" first when it was skipped. */
export function assignHelp(r: HelpRequest, team: string, at: Date = new Date()): HelpRequest {
  if (stageIndex(r.stage) >= stageIndex('team_assigned')) return r;
  const history = r.stage === 'received' ? [...r.history, { stage: 'verified' as const, at }] : [...r.history];
  history.push({ stage: 'team_assigned', at });
  return { ...r, stage: 'team_assigned', assignedTeam: team, history };
}

/** Requests no team has been assigned to yet: still in the queue or just verified. */
export const isUnassigned = (r: HelpRequest) => stageIndex(r.stage) < stageIndex('team_assigned');

/** Sorting for "My requests": open ones first (most urgent, then newest), closed ones after (newest first). */
export function sortMyRequests(list: HelpRequest[]): HelpRequest[] {
  return [...list].sort((a, b) => {
    const open = Number(isOpen(b)) - Number(isOpen(a));
    if (open) return open;
    if (isOpen(a)) { const u = urgencyMeta(a.urgency).rank - urgencyMeta(b.urgency).rank; if (u) return u; }
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}

/* ---------- Validation (one function per wizard step, shared by the wizard and tests) ---------- */
export interface HelpDraft {
  type: HelpType | '';
  location: string;
  locationFromGps: boolean;
  /** Kept as text so the field can be empty while typing. */
  people: string;
  urgency: HelpUrgency | '';
  specialNeeds: SpecialNeed[];
  description: string;
  files: File[];
}

export const EMPTY_DRAFT: HelpDraft = { type: '', location: '', locationFromGps: false, people: '1', urgency: '', specialNeeds: [], description: '', files: [] };

export type HelpStep = 'type' | 'location' | 'people' | 'urgency' | 'special' | 'description' | 'media' | 'review';
export const HELP_STEPS: { id: HelpStep; title: string; question: string }[] = [
  { id: 'type', title: 'Help type', question: 'What help do you need?' },
  { id: 'location', title: 'Location', question: 'Where are you?' },
  { id: 'people', title: 'People', question: 'How many people need help?' },
  { id: 'urgency', title: 'Urgency', question: 'How urgent is it?' },
  { id: 'special', title: 'Special needs', question: 'Any special requirements?' },
  { id: 'description', title: 'Details', question: 'Tell us what is happening' },
  { id: 'media', title: 'Photo or video', question: 'Add a photo or video' },
  { id: 'review', title: 'Review', question: 'Check and send' },
];

export const parsePeople = (s: string): number | null => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);

/** Returns an error message for the step, or undefined when the step is fine. */
export function validateHelpStep(step: HelpStep, d: HelpDraft): string | undefined {
  switch (step) {
    case 'type': return d.type ? undefined : 'Choose the kind of help you need.';
    case 'location': return d.location.trim().length >= LOCATION_MIN ? undefined : 'Tell us where you are: an address, street or landmark.';
    case 'people': {
      const n = parsePeople(d.people);
      return n !== null && n >= 1 && n <= PEOPLE_MAX ? undefined : `Enter a whole number from 1 to ${PEOPLE_MAX.toLocaleString()}.`;
    }
    case 'urgency': return d.urgency ? undefined : 'Choose how urgent this is.';
    case 'description': {
      const len = d.description.trim().length;
      if (len > DESCRIPTION_MAX) return `Please keep this under ${DESCRIPTION_MAX.toLocaleString()} characters.`;
      if (d.type && DESCRIPTION_REQUIRED.includes(d.type) && len < DESCRIPTION_MIN) return `Please describe what you need (at least ${DESCRIPTION_MIN} characters).`;
      return undefined;
    }
    default: return undefined;
  }
}

/** First step with a problem, or null when the whole draft is valid. */
export function firstInvalidStep(d: HelpDraft): { step: HelpStep; error: string } | null {
  for (const s of HELP_STEPS) { const error = validateHelpStep(s.id, d); if (error) return { step: s.id, error }; }
  return null;
}

/** What the demo's "Use my current location" button fills in (no real GPS or geocoding is used). */
export const SIMULATED_GPS: Record<string, string> = {
  riverside: 'Willow Avenue & 4th Street, Riverside District',
  hillcrest: 'Cedar Rise & Hill Road, Hillcrest Neighborhood',
  harbor: 'Harbor Street near Pier 2, Harbor Town',
};
