import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import App from './App';
import { AuthProvider } from './layout/AuthContext';

function open(path: string) {
  return render(<AuthProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></AuthProvider>);
}

describe('login-first routes', () => {
  it('sends the website root to login before showing the operational dashboard', async () => {
    open('/');
    expect(await screen.findByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Request Emergency Help.*Continue without login/i })).toHaveAttribute('href', '/request-help');
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
  });

  it('keeps emergency help available without rendering a login or request-history view', async () => {
    open('/request-help');
    expect(await screen.findByText('Emergency help request')).toBeInTheDocument();
    expect(screen.getByText(/does not contact emergency services/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /My requests/i })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Sign in/i })).toBeNull();
  });

  it('does not grant dashboard access when Auth accepts credentials but no approved membership exists', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'publishable-test-key');
    const session = { access_token: 'valid-access', refresh_token: 'valid-refresh', expires_in: 3600,
      user: { id: 'user-without-role', email: 'new@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' } };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(session), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    open('/');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email address'), 'new@example.test');
    await user.type(screen.getByLabelText('Password'), 'test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/pending coordinator approval/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
  });
});
