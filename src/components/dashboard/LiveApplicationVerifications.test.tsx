import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/layout/AuthContext';
import type { BackendRole, Membership } from '@/lib/supabaseAuth';
import LiveCommandCenter from './LiveCommandCenter';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const coordinatorSession = {
  access_token: 'coord-jwt',
  refresh_token: 'coord-refresh',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'coord-1', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
};

function renderCommandCenter(role: BackendRole = 'coordinator', membershipOverrides: Partial<Membership> = {}) {
  const membership: Membership = {
    role,
    verified_at: '2026-12-01T00:00:00Z',
    account_status: 'active',
    organization_id: 'org-1',
    community_id: 'comm-1',
    ...membershipOverrides,
  };
  const auth: AuthContextValue = {
    status: 'authenticated',
    session: coordinatorSession,
    role,
    membership,
    message: null,
    signIn: async () => {},
    signOut: async () => {},
    reloadAccount: async () => {},
    acceptCallback: async () => {},
    setNewPassword: async () => {},
  };
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <LiveCommandCenter />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LiveCommandCenter verification workflow', () => {
  it('hides the verification section for non-coordinator or unverified memberships', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      void input;
      return json({});
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCommandCenter('volunteer');
    expect(screen.queryByLabelText('Account verification applications')).toBeNull();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('verification_applications'))).toBe(false);
  });

  it('loads real scoped applications, opens signed document links, enforces coordinator_team responsibilities, and refreshes after review decisions', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');

    let currentApp: {
      id: string;
      organization_id: string;
      community_id: string;
      applicant_id: string;
      requested_role: 'coordinator_team';
      organization_name: string;
      contact_name: string;
      phone: string;
      status: string;
      application_details: { responsibilities: string[]; responsibilities_text: string };
      shelter_id: string | null;
      decided_by: string | null;
      decided_at: string | null;
      decision_note: string | null;
      created_at: string;
    } = {
      id: 'app-ct-1',
      organization_id: 'org-1',
      community_id: 'comm-1',
      applicant_id: 'user-2',
      requested_role: 'coordinator_team',
      organization_name: 'North Relief Org',
      contact_name: 'Sam Support',
      phone: '+1 555 010 2222',
      status: 'submitted',
      application_details: {
        responsibilities: ['review_applications', 'manage_alerts'],
        responsibilities_text: 'Evening alert coverage and intake review.',
      },
      shelter_id: null,
      decided_by: null,
      decided_at: null,
      decision_note: null,
      created_at: '2026-12-06T08:00:00Z',
    };

    const reviewCalls: Record<string, unknown>[] = [];
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/rest/v1/rpc/operational_analytics')) {
        return json({
          community: 'North District',
          generated_at: '2026-12-06T09:00:00Z',
          metrics: { teams_available: 1, teams_approved: 1, shelter_capacity: 50, shelter_occupied: 10 },
          command: {
            critical_alert_count: 0,
            critical_alerts: [],
            active_incident_count: 0,
            incidents: [],
            pending_help: 0,
            unassigned_incidents: 0,
            stock_concerns: 0,
            shortages: [],
            activity: [],
          },
        });
      }
      if (url.includes('/rest/v1/verification_applications')) {
        if (url.includes('status=eq.rejected')) return json([]);
        return json([currentApp]);
      }
      if (url.includes('/rest/v1/communities')) {
        return json([{ id: 'comm-1', name: 'North District' }]);
      }
      if (url.includes('/rest/v1/application_history')) {
        return json([
          {
            id: 'hist-1',
            status: 'submitted',
            note: 'Application received.',
            assigned_responsibilities: [],
            created_at: '2026-12-06T08:00:00Z',
          },
        ]);
      }
      if (url.includes('/rest/v1/verification_documents')) {
        return json([
          {
            id: 'doc-1',
            application_id: 'app-ct-1',
            applicant_id: 'user-2',
            storage_path: 'app-ct-1/11111111-1111-4111-8111-111111111111-credentials.pdf',
            document_type: 'application/pdf',
            created_at: '2026-12-06T08:00:00Z',
          },
        ]);
      }
      if (url.includes('/storage/v1/object/sign/verification-documents/')) {
        return json({ signedURL: '/object/sign/verification-documents/app-ct-1/credentials.pdf?token=abc' });
      }
      if (url.includes('/rest/v1/rpc/review_account_application')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        reviewCalls.push(body);
        currentApp = {
          ...currentApp,
          status: String(body.p_decision),
          decision_note: (body.p_note as string | null) ?? null,
          decided_by: 'coord-1',
          decided_at: '2026-12-06T09:10:00Z',
        };
        return json(null);
      }
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCommandCenter('coordinator');
    const user = userEvent.setup();

    expect(await screen.findByText('Sam Support')).toBeInTheDocument();
    expect(screen.getByText('Account verification applications · 1 open')).toBeInTheDocument();

    // Open review modal and inspect details, history, documents, and requested responsibilities.
    await user.click(screen.getByRole('button', { name: /review application/i }));
    expect(await screen.findByText('Evening alert coverage and intake review.')).toBeInTheDocument();
    expect(await screen.findByText('Application received.')).toBeInTheDocument();
    expect(await screen.findByText(/credentials\.pdf \(application\/pdf\)/i)).toBeInTheDocument();

    // Unrequested responsibilities must not be selectable/granted.
    expect(screen.queryByLabelText('Assign teams')).toBeNull();
    expect(screen.getByLabelText('Review applications')).toBeChecked();
    expect(screen.getByLabelText('Manage alerts')).toBeChecked();

    // Signed URL download uses authenticated JWT and opens 60s link.
    await user.click(screen.getByRole('button', { name: /open document/i }));
    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith(
        'https://project.example.test/storage/v1/object/sign/verification-documents/app-ct-1/credentials.pdf?token=abc',
        '_blank',
        'noopener,noreferrer',
      ),
    );

    // Reject without note shows validation error and does not call RPC.
    await user.click(screen.getByRole('button', { name: 'Reject application' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/explaining why/i);
    expect(reviewCalls).toHaveLength(0);

    // Uncheck one responsibility and approve with a note.
    await user.click(screen.getByLabelText('Review applications'));
    await user.type(screen.getByLabelText('Decision note'), 'Approved for alert duty.');
    await user.click(screen.getByRole('button', { name: 'Approve application' }));

    await waitFor(() => expect(reviewCalls).toHaveLength(1));
    expect(reviewCalls[0]).toEqual({
      p_application: 'app-ct-1',
      p_decision: 'approved',
      p_note: 'Approved for alert duty.',
      p_assigned_responsibilities: ['manage_alerts'],
    });
    expect(await screen.findByText('Application for Sam Support approved and membership activated.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Account verification applications · 0 open')).toBeInTheDocument());

    // Filtering by a status with no matches shows the live empty state (never demo mock records).
    await user.selectOptions(screen.getByLabelText('Application status'), 'rejected');
    expect(await screen.findByText('No matching applications')).toBeInTheDocument();
  });

  it('prevents approving own application or coordinator-role application in the UI', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const selfApp = {
      id: 'app-self',
      organization_id: 'org-1',
      community_id: 'comm-1',
      applicant_id: 'coord-1',
      requested_role: 'volunteer',
      organization_name: 'North Relief Org',
      contact_name: 'Self User',
      phone: '+1 555 010 3333',
      status: 'submitted',
      application_details: { skills: ['medical'] },
      shelter_id: null,
      decided_by: null,
      decided_at: null,
      decision_note: null,
      created_at: '2026-12-06T08:00:00Z',
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/rest/v1/verification_applications')) return json([selfApp]);
      if (url.includes('/rest/v1/communities')) return json([{ id: 'comm-1', name: 'North District' }]);
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCommandCenter('coordinator');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /review application/i }));
    expect(await screen.findByText(/Self-review prohibited/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve application' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject application' })).toBeDisabled();
  });
});
