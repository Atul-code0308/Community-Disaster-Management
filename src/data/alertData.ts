/** DEMO DATA — fictional. Official alerts mirror the dashboard's alerts so both screens always agree. */
import { getDashboardData } from './dashboardData';
import type { AlertLifecycle, AlertSeverity, CommunityAlert } from './alertTypes';
import type { DashboardAlert, HazardCategory } from './dashboardTypes';

const BASE = Date.now();
const ago = (m: number) => new Date(BASE - m * 60_000);
const fromNow = (m: number) => new Date(BASE + m * 60_000);

const sev = (s: DashboardAlert['severity']): AlertSeverity => (s === 'warning' ? 'medium' : s);

const INSTRUCTIONS: Record<string, { resident?: string; evac?: string }> = {
  'ALR-118': { resident: 'Move valuables upstairs. Keep a go-bag by the door. Never walk or drive through floodwater.', evac: 'Leave Eastbank toward Northgate High School Gym via Hill Road. Use Riverside Community Center only if full.' },
  'ALR-121': { resident: 'Stay indoors, close windows and doors, turn off fans and air conditioning. Cover your nose and mouth with a damp cloth if you smell chlorine.' },
  'ALR-116': { resident: 'Stay inside, away from windows. Secure loose outdoor objects. Avoid riverbanks and large trees.' },
  'ALR-204': { resident: 'Pack essentials and medication. Watch for new cracks, tilting trees or muddy water in streams.', evac: 'If told to leave, go to Valley Middle School via School Lane. Avoid Ridge Road.' },
};

const official = (communityId: string, a: DashboardAlert): CommunityAlert => ({
  id: a.id, communityId, title: a.title, category: a.category, severity: sev(a.severity), location: a.location, issuedAt: a.issuedAt,
  description: a.description, residentInstructions: INSTRUCTIONS[a.id]?.resident, evacuationInstructions: INSTRUCTIONS[a.id]?.evac,
  source: 'official', status: a.status, attachments: [],
  expiresAt: a.status === 'expiring' ? fromNow(40) : a.severity === 'info' ? fromNow(60 * 18) : undefined,
});

const extra = (communityId: string, id: string, title: string, category: HazardCategory, severity: AlertSeverity, location: string, minutes: number,
  description: string, source: CommunityAlert['source'], status: AlertLifecycle = 'active', expiresInMin?: number): CommunityAlert => ({
  id, communityId, title, category, severity, location, issuedAt: ago(minutes), description, source, status, attachments: [],
  expiresAt: expiresInMin === undefined ? undefined : fromNow(expiresInMin),
});

const EXTRAS: Record<string, CommunityAlert[]> = {
  riverside: [
    extra('riverside', 'CR-044', 'Water rising near Linden Park footbridge', 'flood', 'high', 'Linden Park Road', 14, 'Volunteer on patrol reports water reaching the bottom of the footbridge steps. Photos shared in the neighborhood group.', 'community'),
    extra('riverside', 'UR-017', 'Possible gas smell on Hawthorn Street', 'hazmat', 'medium', 'Hawthorn Street', 9, 'A passer-by mentioned a gas smell near the corner store. No second report yet and no source confirmed.', 'unverified'),
    extra('riverside', 'ALR-102', 'Road Closure – Mill Street Bridge', 'roads', 'medium', 'Mill Street Bridge approach', 26 * 60, 'Bridge approach closed because of debris. Detour via North Gate Road.', 'official', 'active', -30),
    extra('riverside', 'ALR-097', 'Heat Advisory', 'heat', 'low', 'Riverside District, all zones', 3 * 24 * 60, 'High temperatures earlier this week. Advisory has ended; check on elderly neighbors during warm spells.', 'official', 'monitoring'),
  ],
  hillcrest: [
    extra('hillcrest', 'CR-212', 'Mud on Terrace Court', 'landslide', 'medium', 'Terrace Court', 55, 'Residents report a thin layer of mud washing onto the road after rain.', 'community'),
  ],
  harbor: [
    extra('harbor', 'UR-305', 'Unconfirmed boat in distress off Pier Road', 'rescue', 'high', 'Harbor Front and Pier Road', 22, 'Social media post claims a small boat is drifting. Harbor patrol has not confirmed.', 'unverified'),
  ],
};

export function getSeedAlerts(communityId: string): CommunityAlert[] {
  const base = getDashboardData(communityId).alerts.map((a) => official(communityId, a));
  return [...base, ...(EXTRAS[communityId] ?? [])];
}
