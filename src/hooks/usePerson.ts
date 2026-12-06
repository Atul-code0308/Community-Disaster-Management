import { useCommunity } from '@/layout/CommunityContext';
import { useRole } from '@/layout/RoleContext';
import { useAuth } from '@/layout/AuthContext';
import { ROLE_META } from '@/lib/roles';
import { resolveMember } from '@/lib/teamMember';
import { useVolunteers } from '@/store/VolunteerStore';

const initialsOf = (name: string) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

/** Who the account menu and sidebar show: the coordinator placeholder, or the team member the dashboard is acting as. PLACEHOLDER until sign-in exists. */
export function usePerson() {
  const { role, memberId } = useRole();
  const { session } = useAuth();
  const { community } = useCommunity();
  const { volunteers, teams } = useVolunteers();
  const email = session?.user.email ?? 'Account';
  const accountName = email.split('@')[0]?.replace(/[._-]+/g, ' ') || 'Account';
  if (role === 'team_member') {
    const ctx = resolveMember(volunteers, teams, community.id, memberId(community.id));
    if (ctx) return { name: ctx.volunteer.name, initials: initialsOf(ctx.volunteer.name), roleLabel: `${ROLE_META[role].label}${ctx.team ? ` · ${ctx.team.name}` : ''}` };
  }
  return { name: accountName, initials: initialsOf(email), roleLabel: ROLE_META[role].label };
}
