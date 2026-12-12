import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAccountSnapshot, saveAccountProfile } from './accountProfile';
import type { AuthSession, Membership } from './supabaseAuth';

const sessionA: AuthSession = {
  access_token: 'jwt-user-a',
  refresh_token: 'refresh-a',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'user-a', email: 'usera@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
};

const membershipA: Membership = {
  role: 'volunteer',
  verified_at: '2026-12-01T00:00:00Z',
  account_status: 'active',
  organization_id: 'org-1',
  community_id: 'comm-1',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('accountProfile emergency contact privacy', () => {
  it('loads only the authenticated user profile and rejects cross-user profile writes', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/rest/v1/profiles')) {
        return json([
          {
            user_id: 'user-a',
            display_name: 'QA User A',
            contact_phone: '5550101',
            emergency_contact_name: 'ICE Contact',
            emergency_contact_phone: '5550199',
            notification_preferences: { alerts: true, incidents: true, messages: true, resources: true, shelters: true },
          },
        ]);
      }
      if (url.includes('/rest/v1/organizations')) return json([{ name: 'Relief Org' }]);
      if (url.includes('/rest/v1/communities')) return json([{ name: 'District A' }]);
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const snapshot = await loadAccountSnapshot(sessionA, membershipA);
    expect(snapshot.profile.user_id).toBe('user-a');
    expect(snapshot.profile.emergency_contact_phone).toBe('5550199');
    expect(String(fetchMock.mock.calls[0][0])).toContain('user_id=eq.user-a');

    await expect(
      saveAccountProfile(sessionA, {
        ...snapshot.profile,
        user_id: 'user-b',
        emergency_contact_phone: '9990001111',
      }),
    ).rejects.toMatchObject({ code: 'profile_owner_mismatch' });
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('on_conflict=user_id'))).toBe(false);
  });
});
