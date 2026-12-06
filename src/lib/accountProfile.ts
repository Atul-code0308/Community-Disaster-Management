import { AuthError, supabaseConfig, type AuthSession, type BackendRole, type Membership } from './supabaseAuth';

export interface AccountProfile {
  user_id: string; display_name: string; contact_phone: string; emergency_contact_name: string; emergency_contact_phone: string;
  notification_preferences: Record<string, boolean>;
}
export interface AccountSnapshot {
  profile: AccountProfile; organization: string; community: string; team: string;
}
const defaults = (userId: string, email: string): AccountProfile => ({
  user_id: userId, display_name: email.split('@')[0]?.replace(/[._-]+/g, ' ') ?? '', contact_phone: '',
  emergency_contact_name: '', emergency_contact_phone: '',
  notification_preferences: { alerts: true, incidents: true, messages: true, resources: true, shelters: true },
});
async function api<T>(path: string, session: AuthSession, init?: RequestInit): Promise<T> {
  if (!supabaseConfig.configured) throw new AuthError('Supabase is not configured.', 'config_missing');
  const response = await fetch(`${supabaseConfig.url}${path}`, { ...init, headers: {
    apikey: supabaseConfig.anonKey!, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json',
    ...(init?.headers ?? {}),
  } });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new AuthError((body as { message?: string } | null)?.message ?? `Account request failed (${response.status}).`, `http_${response.status}`);
  return body as T;
}
export async function loadAccountSnapshot(session: AuthSession, membership: Membership): Promise<AccountSnapshot> {
  const uid = encodeURIComponent(session.user.id);
  const [profiles, organizations, communities, teams] = await Promise.all([
    api<AccountProfile[]>(`/rest/v1/profiles?select=user_id,display_name,contact_phone,emergency_contact_name,emergency_contact_phone,notification_preferences&user_id=eq.${uid}`, session),
    api<{name:string}[]>(`/rest/v1/organizations?select=name&id=eq.${encodeURIComponent(membership.organization_id)}`, session),
    membership.community_id
      ? api<{name:string}[]>(`/rest/v1/communities?select=name&id=eq.${encodeURIComponent(membership.community_id)}`, session)
      : Promise.resolve([]),
    membership.role === 'rescue_team' || membership.role === 'team_member'
      ? api<{name:string}[]>(`/rest/v1/teams?select=id,name,team_members!inner(user_id)&team_members.user_id=eq.${uid}&organization_id=eq.${encodeURIComponent(membership.organization_id)}${membership.community_id ? `&community_id=eq.${encodeURIComponent(membership.community_id)}` : ''}`, session)
      : Promise.resolve([]),
  ]);
  return { profile: profiles[0] ?? defaults(session.user.id, session.user.email), organization: organizations[0]?.name ?? 'Not available', community: communities[0]?.name ?? 'Organization-wide', team: teams.map((team) => team.name).join(', ') || 'Not assigned' };
}
export async function saveAccountProfile(session: AuthSession, profile: AccountProfile): Promise<void> {
  if (profile.user_id !== session.user.id) throw new AuthError('You can only edit your own profile.', 'profile_owner_mismatch');
  await api<AccountProfile[]>(`/rest/v1/profiles?on_conflict=user_id`, session, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(profile) });
}
export const accountRoleLabel = (role: BackendRole) => role.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
