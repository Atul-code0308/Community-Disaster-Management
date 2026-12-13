export interface AuthUser { id: string; email: string; email_confirmed_at?: string | null }
export interface AuthSession { access_token: string; refresh_token: string; expires_at: number; user: AuthUser }
export type BackendRole = 'coordinator' | 'coordinator_team' | 'rescue_team' | 'team_member' | 'volunteer' | 'shelter_manager' | 'resource_provider' | 'requester';
export interface Membership { role: BackendRole; verified_at: string | null; account_status: 'active' | 'suspended'; community_id: string | null; organization_id: string }
export interface WorkspaceMeta { organizations: Record<string, string>; communities: Record<string, { name: string; organization_id: string }> }

const STORAGE_KEY = 'cdarm.auth.session';
const WORKSPACE_KEY = 'cdarm.auth.workspace';
const env = import.meta.env as ImportMetaEnv & { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string };
export const supabaseConfig = {
  get url() { return env.VITE_SUPABASE_URL?.replace(/\/$/, ''); },
  get anonKey() { return env.VITE_SUPABASE_ANON_KEY; },
  get configured() { return !!this.url && !!this.anonKey; },
};

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
function apiError(payload: unknown, fallback: string, status: number): AuthError {
  const data = payload as { msg?: string; message?: string; error_description?: string; error?: string; code?: string } | null;
  const code = data?.code ?? data?.error ?? `http_${status}`;
  return new AuthError(data?.msg ?? data?.message ?? data?.error_description ?? fallback, code, status);
}
async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  if (!supabaseConfig.configured) throw new AuthError('Authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart the app.', 'config_missing');
  const response = await fetch(`${supabaseConfig.url}${path}`, {
    ...init,
    headers: { apikey: supabaseConfig.anonKey!, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw apiError(payload, `Supabase request failed (${response.status}).`, response.status);
  return payload as T;
}

export function saveSession(session: AuthSession | null) {
  try { if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); else localStorage.removeItem(STORAGE_KEY); } catch { /* browser storage may be disabled */ }
}
export function loadSession(): AuthSession | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as AuthSession;
    return parsed?.access_token && parsed?.refresh_token && parsed?.user?.id ? parsed : null;
  } catch { return null; }
}
function normalizeSession(value: { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user: AuthUser }): AuthSession {
  return { access_token: value.access_token, refresh_token: value.refresh_token, expires_at: value.expires_at ?? Math.floor(Date.now() / 1000) + (value.expires_in ?? 3600), user: value.user };
}

export async function signIn(email: string, password: string): Promise<AuthSession> {
  const value = await request<{ access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user: AuthUser }>(
    '/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email.trim(), password }) },
  );
  const session = normalizeSession(value); saveSession(session); return session;
}
export async function refreshSession(session: AuthSession): Promise<AuthSession> {
  try {
    const value = await request<{ access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user: AuthUser }>(
      '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) },
    );
    const next = normalizeSession(value); saveSession(next); return next;
  } catch (error) { saveSession(null); throw error; }
}
export async function signOut(session: AuthSession): Promise<void> {
  try { await request('/auth/v1/logout', { method: 'POST' }, session.access_token); } finally { saveSession(null); }
}
export async function sendPasswordReset(email: string, redirectTo?: string): Promise<void> {
  await request('/auth/v1/recover', { method: 'POST', body: JSON.stringify({ email: email.trim(), ...(redirectTo ? { redirect_to: redirectTo } : {}) }) });
}
export async function passwordFromRecovery(accessToken: string, password: string): Promise<void> {
  await request('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, accessToken);
}
export async function sessionFromCallback(accessToken: string, refreshToken: string, expiresIn: number, persist = true): Promise<AuthSession> {
  const user = await request<AuthUser>('/auth/v1/user', { method: 'GET' }, accessToken);
  const session: AuthSession = { access_token: accessToken, refresh_token: refreshToken, expires_at: Math.floor(Date.now() / 1000) + expiresIn, user };
  if (persist) saveSession(session); else saveSession(null);
  return session;
}
export function membershipKey(m: Pick<Membership, 'organization_id' | 'community_id' | 'role'>): string {
  return `${m.organization_id}:${m.community_id ?? ''}:${m.role}`;
}
export function saveWorkspaceSelection(userId: string | null, key: string | null) {
  try {
    if (userId && key) localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ userId, key }));
    else localStorage.removeItem(WORKSPACE_KEY);
  } catch { /* browser storage may be disabled */ }
}
export function loadWorkspaceSelection(userId: string): string | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string; key?: string } | null;
    return parsed?.userId === userId && typeof parsed.key === 'string' ? parsed.key : null;
  } catch { return null; }
}
export async function getMemberships(session: AuthSession): Promise<Membership[]> {
  return request<Membership[]>(`/rest/v1/memberships?select=role,verified_at,account_status,community_id,organization_id&user_id=eq.${encodeURIComponent(session.user.id)}`,
    { method: 'GET' }, session.access_token);
}
export async function getAuthorizedWorkspacesMeta(session: AuthSession): Promise<WorkspaceMeta> {
  const [orgs, comms] = await Promise.all([
    request<{ id: string; name: string }[]>('/rest/v1/organizations?select=id,name', { method: 'GET' }, session.access_token),
    request<{ id: string; organization_id: string; name: string }[]>('/rest/v1/communities?select=id,organization_id,name', { method: 'GET' }, session.access_token),
  ]);
  const organizations: Record<string, string> = {};
  for (const o of orgs) organizations[o.id] = o.name;
  const communities: Record<string, { name: string; organization_id: string }> = {};
  for (const c of comms) communities[c.id] = { name: c.name, organization_id: c.organization_id };
  return { organizations, communities };
}
