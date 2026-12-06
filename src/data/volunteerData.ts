/**
 * DEMO / SIMULATED DATA — every volunteer, phone number and e-mail below is fictional (555 numbers, example.org).
 * Assignments point at real incidents / shelters of the same community (looked up from the Dashboard data), and the two
 * Riverside "Volunteer Team" names match the teams shown on the Live Map and in the Dashboard's incident notes.
 * Timestamps are "minutes before module load", like the other demo data.
 */
import { getDashboardData } from './dashboardData';
import type { Assignment, Availability, Volunteer, VolunteerSkill, VolunteerStatus, VolunteerTeam } from './volunteerTypes';

const BASE = Date.now();
const ago = (minutes: number) => new Date(BASE - minutes * 60_000);

export const CERTIFICATIONS: Record<VolunteerSkill, string> = {
  medical: 'Registered nurse / EMT-B', search_rescue: 'Swiftwater rescue awareness', first_aid: 'First aid & CPR (current)',
  logistics: 'Warehouse & inventory induction', transportation: 'Class C licence, clean record', communications: 'Amateur radio operator',
  food_distribution: 'Food-handler certificate', technical_support: 'Generator & power-systems basics',
};
const LANGUAGES = [['English'], ['English', 'Spanish'], ['English'], ['English', 'Tagalog'], ['English', 'Arabic'], ['English'], ['English', 'French'], ['English', 'Vietnamese']];

type Opts = { team?: string; at?: string; mins?: number; active?: number; note?: string };
type Row = [name: string, skills: VolunteerSkill[], location: string, availability: Availability, status: VolunteerStatus, opts?: Opts];

const M: VolunteerSkill = 'medical'; const SR: VolunteerSkill = 'search_rescue'; const FA: VolunteerSkill = 'first_aid'; const LG: VolunteerSkill = 'logistics';
const TR: VolunteerSkill = 'transportation'; const CM: VolunteerSkill = 'communications'; const FD: VolunteerSkill = 'food_distribution'; const TS: VolunteerSkill = 'technical_support';

function assignmentFor(communityId: string, key: string, minutes: number, note?: string): Assignment {
  const d = getDashboardData(communityId);
  if (key.startsWith('INC-')) {
    const i = d.incidents.find((x) => x.id === key);
    if (!i) throw new Error(`volunteerData: unknown incident ${key}`);
    return { kind: 'incident', refId: i.id, label: `${i.id} · ${i.type}`, location: i.location, at: ago(minutes), note };
  }
  const s = d.shelters.find((x) => x.id === key);
  if (!s) throw new Error(`volunteerData: unknown shelter ${key}`);
  return { kind: 'shelter', refId: s.id, label: s.name, location: s.address, at: ago(minutes), note };
}

const slug = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');

function build(communityId: string, prefix: string, rows: Row[], teamOf: Record<string, string>): { volunteers: Volunteer[]; teamMembers: Record<string, string[]> } {
  const teamMembers: Record<string, string[]> = {};
  const volunteers = rows.map(([name, skills, location, availability, status, opts = {}], n): Volunteer => {
    const id = `${prefix}-${String(n + 1).padStart(2, '0')}`;
    if (opts.team) (teamMembers[teamOf[opts.team]] ??= []).push(id);
    return {
      id, communityId, name, skills, location, availability, status,
      assignment: opts.at ? assignmentFor(communityId, opts.at, opts.mins ?? 30, opts.note) : undefined,
      phone: `(555) 010-${String(100 + n * 7 + prefix.charCodeAt(0) % 9).padStart(4, '0')}`,
      email: `${slug(name)}@volunteers.example.org`,
      languages: LANGUAGES[(n + prefix.length) % LANGUAGES.length],
      certifications: skills.slice(0, 2).map((s) => CERTIFICATIONS[s]),
      lastActive: ago(opts.active ?? (status === 'offline' ? 240 + n * 9 : 2 + (n % 7) * 3)),
      note: opts.note && !opts.at ? opts.note : undefined,
    };
  });
  return { volunteers, teamMembers };
}

/* ───────────── Riverside District ───────────── */
const RV_ROWS: Row[] = [
  // Volunteer Team 6 — door-to-door welfare checks (INC-2418)
  ['Priya Raman', [FA, M], 'Riverside Senior Apartments', 'all_day', 'on_duty', { team: 'VT6', at: 'INC-2418', mins: 36 }],
  ['Tomás Herrera', [CM, LG], 'Riverside Senior Apartments', 'all_day', 'on_duty', { team: 'VT6', at: 'INC-2418', mins: 36 }],
  ['Grace Okonkwo', [FA], 'Oak Terrace', 'daytime', 'on_duty', { team: 'VT6', at: 'INC-2418', mins: 36 }],
  ['Liam Brennan', [SR, FA], 'Oak Terrace', 'all_day', 'on_duty', { team: 'VT6', at: 'INC-2418', mins: 36 }],
  ['Yuki Tanaka', [CM], 'Mill Street', 'daytime', 'on_duty', { team: 'VT6', at: 'INC-2418', mins: 36 }],
  ['Samira Haddad', [M, FA], 'Mill Street', 'all_day', 'on_duty', { team: 'VT6', at: 'INC-2418', mins: 36 }],
  ['Declan Walsh', [TR], 'Birch Lane', 'on_call', 'assigned', { team: 'VT6', at: 'INC-2418', mins: 8 }],
  ['Ines Duarte', [FA], 'Linden Park', 'daytime', 'assigned', { team: 'VT6', at: 'INC-2418', mins: 8 }],
  // Volunteer Team 3 — supporting Riverside Community Center (S-1)
  ['Marcus Bell', [LG, TS], 'Main Street', 'all_day', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Hannah Cole', [FD], 'Main Street', 'all_day', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Omar Farouk', [FD, LG], 'Northgate', 'daytime', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Chloe Martin', [FA], 'Main Street', 'evening', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Ravi Patel', [M], 'Hillside', 'all_day', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110, note: 'Staffing the shelter medical station' }],
  ['Elena Petrova', [FD], 'Eastbank', 'daytime', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Jamal Whitaker', [TS], 'Main Street', 'all_day', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Sofia Lindqvist', [CM], 'Main Street', 'evening', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Kwame Mensah', [LG], 'Northgate', 'on_call', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  ['Alina Costa', [FA, FD], 'Eastbank', 'daytime', 'on_duty', { team: 'VT3', at: 'S-1', mins: 110 }],
  // Not in a team
  ['Noah Fischer', [SR], 'Northgate', 'all_day', 'available'],
  ['Zara Ahmed', [SR, FA], 'Eastbank', 'all_day', 'available'],
  ['Diego Alvarez', [TR, LG], 'Mill Street', 'on_call', 'available'],
  ['Mei Lin Zhou', [M], 'Hillside', 'daytime', 'available'],
  ['Brooke Sanders', [CM, TS], 'Oak Terrace', 'evening', 'available'],
  ['Tariq Hussain', [TR], 'Birch Lane', 'all_day', 'available'],
  ['Nadia Volkov', [FD], 'Main Street', 'daytime', 'available'],
  ['Owen Gallagher', [TS], 'Linden Park', 'on_call', 'available'],
  ['Fatima Rahimi', [M, FA], 'Eastbank', 'all_day', 'assigned', { at: 'INC-2425', mins: 12, note: 'Meeting the ambulance at St. Mary’s' }],
  ['Callum Reid', [TR], 'Mill Street', 'all_day', 'assigned', { at: 'S-3', mins: 20 }],
  ['Isabel Moreno', [LG], 'Northgate', 'unavailable', 'offline', { active: 410 }],
  ['Peter Novak', [SR], 'Linden Park', 'unavailable', 'offline', { active: 620 }],
];

/* ───────────── Hillcrest Neighborhood ───────────── */
const HC_ROWS: Row[] = [
  ['Aisha Bello', [FA, CM], 'Terrace Court', 'all_day', 'on_duty', { team: 'VT2', at: 'INC-1186', mins: 22 }],
  ['Connor Doyle', [TR], 'Terrace Court', 'daytime', 'on_duty', { team: 'VT2', at: 'INC-1186', mins: 22 }],
  ['Leila Karimi', [M], 'Crest Drive', 'all_day', 'assigned', { team: 'VT2', at: 'INC-1186', mins: 10 }],
  ['Ben Nakamura', [SR], 'Pine Street', 'on_call', 'assigned', { team: 'VT2', at: 'INC-1186', mins: 10 }],
  ['Rosa Gutierrez', [FD, LG], 'Summit Road', 'daytime', 'assigned', { team: 'VT2', at: 'INC-1186', mins: 10 }],
  ['Theo Anders', [TS, SR], 'Ridge Road', 'all_day', 'on_duty', { team: 'VT1', at: 'INC-1187', mins: 90, note: 'Slope monitoring' }],
  ['Maya Singh', [CM], 'Ridge Road', 'evening', 'on_duty', { team: 'VT1', at: 'INC-1187', mins: 90 }],
  ['Jonah Pierce', [SR, FA], 'Orchard Lane', 'all_day', 'on_duty', { team: 'VT1', at: 'INC-1187', mins: 90 }],
  ['Amara Diallo', [M, FA], 'Crest Drive', 'all_day', 'available'],
  ['Felix Baumann', [LG], 'Valley', 'daytime', 'available'],
  ['Lucia Romano', [FD], 'Summit Road', 'on_call', 'available'],
  ['Hugo Lambert', [TR, TS], 'Orchard Lane', 'all_day', 'available'],
  ['Kiona Begay', [CM, FA], 'Pine Street', 'evening', 'available'],
  ['Daniel Osei', [SR], 'Valley', 'unavailable', 'offline', { active: 500 }],
];

/* ───────────── Harbor Town ───────────── */
const HB_ROWS: Row[] = [
  ['Anika Johansson', [FA, M], 'Harbor Front', 'all_day', 'available', { team: 'VT1' }],
  ['Rafael Ortiz', [LG, TR], 'Pier Road', 'daytime', 'available', { team: 'VT1' }],
  ['Wendy Cho', [CM], 'Beacon Street', 'all_day', 'available', { team: 'VT1' }],
  ['Sean Murphy', [SR], 'Dockside Avenue', 'on_call', 'available', { team: 'VT1' }],
  ['Imani Brooks', [FD], 'Harbor Square', 'daytime', 'available', { team: 'VT1' }],
  ['Viktor Horvat', [TS], 'Pier Road', 'evening', 'available', { team: 'VT1' }],
  ['Lena Fuchs', [M], 'Beacon Street', 'all_day', 'available'],
  ['Mateo Silva', [TR], 'Harbor Front', 'on_call', 'available'],
  ['Jun Park', [FA], 'Dockside Avenue', 'daytime', 'available'],
  ['Olivia Grant', [FD, LG], 'Harbor Square', 'unavailable', 'offline', { active: 300 }],
];

interface Seed { volunteers: Volunteer[]; teams: VolunteerTeam[] }
const seedCache = new Map<string, Seed>();

function team(communityId: string, id: string, name: string, focus: string, members: string[], assignmentKey: string | undefined, mins: number, createdMins: number): VolunteerTeam {
  return {
    id, communityId, name, focus, leaderId: members[0], memberIds: members,
    assignment: assignmentKey ? assignmentFor(communityId, assignmentKey, mins) : undefined, createdAt: ago(createdMins),
  };
}

/** Fresh copy of the demo roster and teams for a community (never mutated; the store clones state from here). */
export function getSeedRoster(communityId: string): Seed {
  const hit = seedCache.get(communityId);
  if (hit) return hit;
  let seed: Seed;
  if (communityId === 'riverside') {
    const ids = { VT6: 'rv-t6', VT3: 'rv-t3' };
    const { volunteers, teamMembers } = build('riverside', 'rv', RV_ROWS, ids);
    seed = { volunteers, teams: [
      team('riverside', 'rv-t6', 'Volunteer Team 6', 'Door-to-door welfare checks', teamMembers['rv-t6'], 'INC-2418', 36, 300),
      team('riverside', 'rv-t3', 'Volunteer Team 3', 'Shelter support', teamMembers['rv-t3'], 'S-1', 110, 420),
    ] };
  } else if (communityId === 'hillcrest') {
    const ids = { VT2: 'hc-t2', VT1: 'hc-t1' };
    const { volunteers, teamMembers } = build('hillcrest', 'hc', HC_ROWS, ids);
    seed = { volunteers, teams: [
      team('hillcrest', 'hc-t2', 'Volunteer Team 2', 'Welfare checks', teamMembers['hc-t2'], 'INC-1186', 22, 200),
      team('hillcrest', 'hc-t1', 'Volunteer Team 1', 'Slope monitoring', teamMembers['hc-t1'], 'INC-1187', 90, 260),
    ] };
  } else {
    const ids = { VT1: 'hb-t1' };
    const { volunteers, teamMembers } = build('harbor', 'hb', HB_ROWS, ids);
    seed = { volunteers, teams: [team('harbor', 'hb-t1', 'Volunteer Team 1', 'General response', teamMembers['hb-t1'], undefined, 0, 500)] };
  }
  seedCache.set(communityId, seed);
  return seed;
}

export const COMMUNITY_IDS = ['riverside', 'hillcrest', 'harbor'];
