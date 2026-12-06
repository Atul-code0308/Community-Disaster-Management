/**
 * Frontend capability hints. Role is hydrated from a verified Supabase membership; it is never user-selected.
 */
export type Role = 'coordinator' | 'coordinator_team' | 'rescue_team' | 'volunteer' | 'shelter_manager' | 'resource_provider' | 'team_member';
export const ROLES: Role[] = ['coordinator', 'coordinator_team', 'rescue_team', 'volunteer', 'shelter_manager', 'resource_provider', 'team_member'];

export type Permission =
  // Coordinator controls
  | 'incident.assign' | 'incident.priority' | 'incident.resolve' | 'alert.create' | 'request.assign' | 'request.verify'
  | 'account.verify' | 'broadcast.send' | 'resources.allocate' | 'roster.manage'
  // What a team member may do, and only for what is assigned to their team
  | 'incident.progress' | 'incident.note' | 'request.progress' | 'escalate' | 'team.chat' | 'self.status';

const COORDINATOR: Permission[] = [
  'incident.assign', 'incident.priority', 'incident.resolve', 'alert.create', 'request.assign', 'request.verify',
  'account.verify', 'broadcast.send', 'resources.allocate', 'roster.manage',
  'incident.progress', 'incident.note', 'request.progress', 'escalate', 'team.chat', 'self.status',
];
const TEAM_MEMBER: Permission[] = ['incident.progress', 'incident.note', 'request.progress', 'escalate', 'team.chat', 'self.status'];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  coordinator: COORDINATOR, team_member: TEAM_MEMBER,
  coordinator_team: [], rescue_team: [], volunteer: [], shelter_manager: [], resource_provider: [],
};
export const can = (role: Role, permission: Permission) => ROLE_PERMISSIONS[role].includes(permission);

export const ROLE_META: Record<Role, { label: string; description: string }> = {
  coordinator: { label: 'Emergency Coordinator', description: 'Sees the whole community and makes the assignment decisions.' },
  coordinator_team: { label: 'Coordinator team', description: 'Supports only the coordination responsibilities granted to this account.' },
  rescue_team: { label: 'Rescue team', description: 'Works within the approved rescue team and assigned operations.' },
  volunteer: { label: 'Volunteer', description: 'Sees approved volunteer opportunities and assignments.' },
  shelter_manager: { label: 'Shelter manager', description: 'Manages the shelter approved for this account.' },
  resource_provider: { label: 'Resource provider', description: 'Manages inventory for the approved provider organization.' },
  team_member: { label: 'Team member', description: 'Sees only what is assigned to their team and reports progress back.' },
};
export const isRole = (v: unknown): v is Role => typeof v === 'string' && ROLES.includes(v as Role);
export const DASHBOARD_PATH: Record<Role, string> = {
  coordinator: '/dashboard/coordinator', coordinator_team: '/dashboard/coordinator_team', rescue_team: '/dashboard/rescue_team',
  volunteer: '/dashboard/volunteer', shelter_manager: '/dashboard/shelter_manager', resource_provider: '/dashboard/resource_provider',
  team_member: '/dashboard/team_member',
};

/** A team member can move an incident forward through the field stages only: never back, never to resolved (that stays with the coordinator). */
export const FIELD_STAGES = ['team_assigned', 'responding', 'on_site', 'assistance_provided'] as const;
export type FieldStage = (typeof FIELD_STAGES)[number];
