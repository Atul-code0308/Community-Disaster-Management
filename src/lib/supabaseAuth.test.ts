import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const user = { id: 'user-1', email: 'responder@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' };
const sessionPayload = { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600, user };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

describe('Supabase authentication REST adapter', () => {
  beforeEach(() => {
    vi.resetModules(); localStorage.clear();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'publishable-test-key');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('signs in with valid credentials and persists the session', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(sessionPayload)); vi.stubGlobal('fetch', fetchMock);
    const auth = await import('./supabaseAuth');
    const session = await auth.signIn('responder@example.test', 'correct-password');
    expect(fetchMock.mock.calls[0][0]).toBe('https://project.example.test/auth/v1/token?grant_type=password');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ email: 'responder@example.test', password: 'correct-password' });
    expect(auth.loadSession()?.user.id).toBe('user-1'); expect(session.access_token).toBe('access-1');
  });

  it('returns invalid credential errors without storing a session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ msg: 'Invalid login credentials', code: 'invalid_credentials' }, 400)));
    const auth = await import('./supabaseAuth');
    await expect(auth.signIn('responder@example.test', 'wrong-password')).rejects.toMatchObject({ code: 'invalid_credentials' });
    expect(auth.loadSession()).toBeNull();
  });

  it('restores the persisted session on a later load', async () => {
    const auth = await import('./supabaseAuth');
    auth.saveSession({ ...sessionPayload, expires_at: Math.floor(Date.now() / 1000) + 3000 });
    expect(auth.loadSession()).toMatchObject({ user: { id: 'user-1' }, refresh_token: 'refresh-1' });
  });

  it('clears the local session on logout', async () => {
    const auth = await import('./supabaseAuth');
    const active = { ...sessionPayload, expires_at: Math.floor(Date.now() / 1000) + 3000 };
    auth.saveSession(active); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await auth.signOut(active);
    expect(auth.loadSession()).toBeNull();
  });

  it('sends a password reset to the configured callback', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({})); vi.stubGlobal('fetch', fetchMock);
    const auth = await import('./supabaseAuth');
    await auth.sendPasswordReset('responder@example.test', 'https://app.example.test/auth/callback');
    expect(fetchMock.mock.calls[0][0]).toBe('https://project.example.test/auth/v1/recover');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ email: 'responder@example.test', redirect_to: 'https://app.example.test/auth/callback' });
  });

  it('fails closed when Supabase configuration is missing', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', ''); vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    const auth = await import('./supabaseAuth');
    expect(auth.supabaseConfig.configured).toBe(false);
    await expect(auth.signIn('someone@example.test', 'anything')).rejects.toMatchObject({ code: 'config_missing' });
  });
});
