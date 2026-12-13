import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { AuthProvider, useAuth } from './AuthContext';

const QA_ORG = '0244d78f-15fd-4b7f-bc57-9abee08a95ad';
const QA_COMM = '3dd4ce80-019f-4103-9f63-b082481c3f6a';
const DEMO_ORG = 'd0000000-0000-4000-8000-000000000001';
const DEMO_COMM = 'd0000000-0000-4000-8000-000000000002';
const SUSP_ORG = '99999999-9999-4999-8999-999999999999';
const SUSP_COMM = '88888888-8888-4888-8888-888888888888';
const UNVER_ORG = '77777777-7777-4777-8777-777777777777';
const UNVER_COMM = '66666666-6666-4666-8666-666666666666';

const SESSION = {
  access_token: 'token-valid',
  refresh_token: 'refresh-valid',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'user-coord-1', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

function analyticsPayload(communityId: string) {
  const isDemo = communityId === DEMO_COMM;
  return {
    generated_at: '2026-12-13T12:00:00Z',
    community: isDemo ? '[DEMO] Dakshina Kannada District' : 'QA-SESSION30 District',
    from: null,
    to: null,
    bucket: 'month',
    metrics: {
      incidents: isDemo ? 9 : 0,
      active_incidents: isDemo ? 7 : 0,
      resolved_incidents: isDemo ? 1 : 0,
      closed_incidents: isDemo ? 1 : 0,
      help_requests: isDemo ? 5 : 1,
      response_minutes: isDemo ? 18 : null,
      response_sample: isDemo ? 2 : 0,
      response_excluded: 0,
      teams_approved: 1,
      teams_available: isDemo ? 1 : 0,
      volunteers_approved: isDemo ? 2 : 1,
      volunteers_available: isDemo ? 1 : 0,
      volunteer_participants: isDemo ? 1 : 0,
      active_assignments: isDemo ? 2 : 0,
      resource_items: isDemo ? 8 : 0,
      resource_available_items: isDemo ? 7 : 0,
      resource_allocations: isDemo ? 7 : 0,
      shelter_capacity: isDemo ? 550 : 50,
      shelter_occupied: isDemo ? 364 : 0,
    },
    charts: { categories: [], severities: [], trend: [], help: [], assignments: [], resources: [], shelters: [] },
    command: {
      critical_alerts: [],
      critical_alert_count: isDemo ? 1 : 0,
      active_incident_count: isDemo ? 7 : 0,
      pending_help: isDemo ? 3 : 1,
      unassigned_incidents: isDemo ? 5 : 0,
      incidents: isDemo
        ? [{ id: 'inc-demo-1', reference_number: 'INC-DEMO-1', title: '[DEMO] Netravati River Overflow', workflow_status: 'in_progress', priority: 'critical', updated_at: '2026-12-13T11:00:00Z' }]
        : [],
      stock_concerns: isDemo ? 2 : 0,
      shortages: [],
      activity: [],
    },
  };
}

function buildFetchMock(getMembershipsList: () => unknown[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (url.includes('/rest/v1/memberships')) {
      return json(getMembershipsList());
    }
    if (url.includes('/rest/v1/organizations')) {
      return json([
        { id: QA_ORG, name: 'QA-SESSION30 Relief Org' },
        { id: DEMO_ORG, name: '[DEMO] Karnataka Coastal Relief Network' },
      ]);
    }
    if (url.includes('/rest/v1/communities')) {
      return json([
        { id: QA_COMM, organization_id: QA_ORG, name: 'QA-SESSION30 District' },
        { id: DEMO_COMM, organization_id: DEMO_ORG, name: '[DEMO] Dakshina Kannada District' },
      ]);
    }
    if (url.includes('/rest/v1/rpc/workspace_summary')) {
      const isDemo = body.p_community === DEMO_COMM;
      return json({
        community: isDemo ? '[DEMO] Dakshina Kannada District' : 'QA-SESSION30 District',
        organization: isDemo ? '[DEMO] Karnataka Coastal Relief Network' : 'QA-SESSION30 Relief Org',
      });
    }
    if (url.includes('/rest/v1/rpc/operational_analytics')) {
      return json(analyticsPayload(body.p_community));
    }
    if (url.includes('/rest/v1/rpc/list_notifications')) {
      return json({ unread: 0, total: 0, records: [] });
    }
    if (url.includes('/rest/v1/rpc/list_conversations')) {
      return json({ unread: 0, total: 0, records: [] });
    }
    if (url.includes('/rest/v1/rpc/list_assignments')) {
      return json({ total: 0, completed_count: 0, records: [] });
    }
    if (url.includes('/rest/v1/rpc/responder_roster')) {
      return json({ teams: [], volunteers: [] });
    }
    if (url.includes('/rest/v1/external_alerts') || url.includes('/rest/v1/external_feed_state') || url.includes('/rest/v1/verification_applications')) {
      return json([]);
    }
    return json({});
  });
}

describe('Verified-membership workspace switcher', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('cdarm.auth.session', JSON.stringify(SESSION));
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'publishable-test-key');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('retains single-workspace static UI without a selector when user has only one valid membership', async () => {
    const fetchMock = buildFetchMock(() => [
      { role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'active', organization_id: QA_ORG, community_id: QA_COMM },
      // Suspended and unverified memberships must be excluded from switcher eligibility
      { role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'suspended', organization_id: SUSP_ORG, community_id: SUSP_COMM },
      { role: 'volunteer', verified_at: null, account_status: 'active', organization_id: UNVER_ORG, community_id: UNVER_COMM },
    ]);
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard/coordinator']}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('QA-SESSION30 District')).toBeInTheDocument();
    expect(screen.queryByLabelText('Active workspace')).toBeNull();
  });

  it('switches between QA and DEMO communities, isolates data without leaking, and persists across refresh', async () => {
    const fetchMock = buildFetchMock(() => [
      { role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'active', organization_id: QA_ORG, community_id: QA_COMM },
      { role: 'coordinator', verified_at: '2026-12-13T00:00:00Z', account_status: 'active', organization_id: DEMO_ORG, community_id: DEMO_COMM },
      { role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'suspended', organization_id: SUSP_ORG, community_id: SUSP_COMM },
      { role: 'volunteer', verified_at: null, account_status: 'active', organization_id: UNVER_ORG, community_id: UNVER_COMM },
    ]);
    vi.stubGlobal('fetch', fetchMock);

    const view = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard/coordinator']}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );

    const switcher = await screen.findByLabelText('Active workspace');
    await screen.findByRole('option', { name: /\[DEMO\] Dakshina Kannada District/i });
    const options = Array.from((switcher as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options).toEqual([
      'QA-SESSION30 District · QA-SESSION30 Relief Org',
      '[DEMO] Dakshina Kannada District · [DEMO] Karnataka Coastal Relief Network',
    ]);

    // Wait for initial community ([DEMO] or QA depending on sort order; DEMO_ORG > QA_ORG alphabetically, so QA_ORG sorts first)
    expect(await screen.findByText(/Live database · QA-SESSION30 District/i)).toBeInTheDocument();
    expect(screen.queryByText('[DEMO] Netravati River Overflow')).toBeNull();

    // Switch to [DEMO] Dakshina Kannada District
    const user = userEvent.setup();
    await user.selectOptions(switcher, `${DEMO_ORG}:${DEMO_COMM}:coordinator`);

    expect(await screen.findByText(/Live database · \[DEMO\] Dakshina Kannada District/i)).toBeInTheDocument();
    expect(await screen.findByText('[DEMO] Netravati River Overflow')).toBeInTheDocument();

    // Switch back to QA-SESSION30 District and verify DEMO incident no longer leaks
    await user.selectOptions(screen.getByLabelText('Active workspace'), `${QA_ORG}:${QA_COMM}:coordinator`);
    expect(await screen.findByText(/Live database · QA-SESSION30 District/i)).toBeInTheDocument();
    expect(screen.queryByText('[DEMO] Netravati River Overflow')).toBeNull();

    // Select [DEMO] again and simulate full page refresh
    await user.selectOptions(screen.getByLabelText('Active workspace'), `${DEMO_ORG}:${DEMO_COMM}:coordinator`);
    expect(await screen.findByText('[DEMO] Netravati River Overflow')).toBeInTheDocument();
    view.unmount();

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard/coordinator']}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(await screen.findByText(/Live database · \[DEMO\] Dakshina Kannada District/i)).toBeInTheDocument();
    expect(await screen.findByText('[DEMO] Netravati River Overflow')).toBeInTheDocument();
  });

  it('falls back safely when a previously persisted membership becomes suspended/revoked and ignores forged keys', async () => {
    let demoActive = true;
    const fetchMock = buildFetchMock(() => [
      { role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'active', organization_id: QA_ORG, community_id: QA_COMM },
      {
        role: 'coordinator',
        verified_at: '2026-12-13T00:00:00Z',
        account_status: demoActive ? 'active' : 'suspended',
        organization_id: DEMO_ORG,
        community_id: DEMO_COMM,
      },
    ]);
    vi.stubGlobal('fetch', fetchMock);

    // Pre-persist [DEMO] selection before simulating revocation
    localStorage.setItem(
      'cdarm.auth.workspace',
      JSON.stringify({ userId: SESSION.user.id, key: `${DEMO_ORG}:${DEMO_COMM}:coordinator` }),
    );
    demoActive = false;

    function Probe() {
      const auth = useAuth();
      return (
        <div>
          <span data-testid="active-comm">{auth.membership?.community_id ?? 'none'}</span>
          <button type="button" onClick={() => auth.selectMembership?.('forged-org:forged-comm:coordinator')}>
            Forge workspace
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('active-comm')).toHaveTextContent(QA_COMM));
    // Persisted storage should have fallen back to the valid membership
    expect(JSON.parse(localStorage.getItem('cdarm.auth.workspace') ?? '{}')).toEqual({
      userId: SESSION.user.id,
      key: `${QA_ORG}:${QA_COMM}:coordinator`,
    });

    // Forged selection must be ignored
    const user = userEvent.setup();
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Forge workspace' }));
    });
    expect(screen.getByTestId('active-comm')).toHaveTextContent(QA_COMM);
  });

  it('updates route and permissions cleanly when switching to a workspace with a different role', async () => {
    const fetchMock = buildFetchMock(() => [
      { role: 'coordinator', verified_at: '2026-12-01T00:00:00Z', account_status: 'active', organization_id: QA_ORG, community_id: QA_COMM },
      { role: 'volunteer', verified_at: '2026-12-13T00:00:00Z', account_status: 'active', organization_id: DEMO_ORG, community_id: DEMO_COMM },
    ]);
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard/coordinator']}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Coordinator Dashboard' })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Active workspace'), `${DEMO_ORG}:${DEMO_COMM}:volunteer`);

    expect(await screen.findByRole('heading', { name: 'Volunteer Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Coordinator Dashboard' })).toBeNull();
  });
});
