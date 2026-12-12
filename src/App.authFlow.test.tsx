import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { useAuth, AuthProvider } from './layout/AuthContext';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

function open(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('Supabase auth flows and callbacks', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'publishable-test-key');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('blocks sign-in when email confirmation has not been completed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(json({ msg: 'Email not confirmed', code: 'email_not_confirmed' }, 400)),
    );
    open('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email address'), 'applicant@example.test');
    await user.type(screen.getByLabelText('Password'), 'a-long-test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/verify your email before signing in/i);
    expect(screen.queryByRole('heading', { name: /Dashboard/i })).toBeNull();
  });

  it('handles /auth/callback signup confirmation for a pending applicant without granting operational access', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ id: 'user-pending', email: 'applicant@example.test', email_confirmed_at: '2026-12-02T00:00:00Z' }))
      .mockResolvedValueOnce(json([]))
      .mockResolvedValueOnce(json([]));
    vi.stubGlobal('fetch', fetchMock);
    open('/auth/callback#access_token=access-1&refresh_token=refresh-1&expires_in=3600&type=signup');
    expect(await screen.findByText(/Your email link has been confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/pending coordinator approval/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View application status' })).toHaveAttribute('href', '/application-status');
  });

  it('keeps an approved user on /auth/callback during password recovery and updates password then signs out', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ id: 'user-coord', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' }))
      .mockResolvedValueOnce(json([{ role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'active', organization_id: 'org-1', community_id: 'comm-1' }]))
      .mockResolvedValueOnce(json({ id: 'user-coord' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    open('/auth/callback#access_token=recovery-access&refresh_token=recovery-refresh&expires_in=3600&type=recovery');
    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
    expect(localStorage.getItem('cdarm.auth.session')).toBeNull();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New password'), 'updated-secret-pw');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByText('Password updated. Sign in with your new password.')).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(fetchMock.mock.calls[2][0]).toBe('https://project.example.test/auth/v1/user');
    expect(fetchMock.mock.calls[3][0]).toBe('https://project.example.test/auth/v1/logout');
    expect(localStorage.getItem('cdarm.auth.session')).toBeNull();
  });

  it('displays callback error descriptions passed in the query string', async () => {
    open('/auth/callback?error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email link is invalid or has expired');
  });

  it('denies access when backend memberships report only a suspended account', async () => {
    localStorage.setItem(
      'cdarm.auth.session',
      JSON.stringify({
        access_token: 'access-suspended',
        refresh_token: 'refresh-suspended',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'user-susp', email: 'susp@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        json([{ role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'suspended', organization_id: 'org-1', community_id: 'comm-1' }]),
      ),
    );
    open('/dashboard/coordinator');
    expect(await screen.findByRole('heading', { name: 'Access unavailable' })).toBeInTheDocument();
    expect(screen.getByText(/This account is suspended/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
  });

  it('clears stored session and redirects to login when backend rejects an expired session with HTTP 401', async () => {
    localStorage.setItem(
      'cdarm.auth.session',
      JSON.stringify({
        access_token: 'expired-access-token',
        refresh_token: 'expired-refresh-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'user-coord', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(json({ code: 'PGRST301', message: 'Unauthorized session' }, 401)),
    );
    open('/dashboard/coordinator');
    expect(await screen.findByRole('heading', { name: /Sign in/i })).toBeInTheDocument();
    expect(localStorage.getItem('cdarm.auth.session')).toBeNull();
  });

  it('rejects invalid password credentials without creating a session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(json({ msg: 'Invalid login credentials', code: 'invalid_credentials' }, 400)),
    );
    open('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email address'), 'responder@example.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(localStorage.getItem('cdarm.auth.session')).toBeNull();
  });

  it('clears an expired session when startup refresh fails and blocks dashboard access', async () => {
    localStorage.setItem(
      'cdarm.auth.session',
      JSON.stringify({
        access_token: 'stale-access',
        refresh_token: 'expired-refresh',
        expires_at: 0,
        user: { id: 'user-coord', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(json({ error: 'invalid_grant', error_description: 'Invalid Refresh Token' }, 400)),
    );
    open('/dashboard/coordinator');
    expect(await screen.findByRole('heading', { name: /Sign in/i })).toBeInTheDocument();
    expect(screen.getByText(/Your session expired/i)).toBeInTheDocument();
    expect(localStorage.getItem('cdarm.auth.session')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
  });

  it('revokes an active dashboard session immediately when reloadAccount sees suspended backend membership', async () => {
    localStorage.setItem(
      'cdarm.auth.session',
      JSON.stringify({
        access_token: 'access-active-then-suspended',
        refresh_token: 'refresh-active-then-suspended',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'user-vol', email: 'vol@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
      }),
    );
    let membershipCall = 0;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes('/rest/v1/memberships')) {
        membershipCall += 1;
        return json([
          {
            role: 'volunteer',
            verified_at: '2026-12-01T00:00:00Z',
            account_status: membershipCall === 1 ? 'active' : 'suspended',
            organization_id: 'org-1',
            community_id: 'comm-1',
          },
        ]);
      }
      if (u.includes('responder_roster')) return json({ teams: [], volunteers: [] });
      if (u.includes('list_assignments')) return json({ records: [], total: 0, completed_count: 0 });
      if (u.includes('/rest/v1/rpc/')) return json({ records: [], total: 0, unread: 0 });
      return json([]);
    }));
    function ReloadButton() {
      const { reloadAccount } = useAuth();
      return <button type="button" onClick={() => void reloadAccount()}>Trigger suspension check</button>;
    }
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard/volunteer']}>
          <ReloadButton />
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Volunteer Dashboard' })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Trigger suspension check' }));
    expect(await screen.findByRole('heading', { name: 'Access unavailable' })).toBeInTheDocument();
    expect(screen.getByText(/This account is suspended/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Volunteer Dashboard' })).toBeNull();
  });

  it('redirects away from operational dashboards while password recovery is pending', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ id: 'user-coord', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' }))
      .mockResolvedValueOnce(json([{ role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'active', organization_id: 'org-1', community_id: 'comm-1' }]));
    vi.stubGlobal('fetch', fetchMock);
    function RecoveryNavProbe() {
      const { recoveryPending } = useAuth();
      return recoveryPending ? <span data-testid="recovery-guard">recovery-locked</span> : null;
    }
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/auth/callback#access_token=rec-1&refresh_token=rec-ref&expires_in=3600&type=recovery']}>
          <RecoveryNavProbe />
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(await screen.findByTestId('recovery-guard')).toHaveTextContent('recovery-locked');
    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
    expect(localStorage.getItem('cdarm.auth.session')).toBeNull();
  });
});
