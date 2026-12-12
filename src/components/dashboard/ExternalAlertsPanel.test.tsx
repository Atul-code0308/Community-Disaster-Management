import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/layout/AuthContext';
import type { BackendRole } from '@/lib/supabaseAuth';
import type { ExternalAlertRecord } from '@/lib/externalAlertsBackend';
import { ExternalAlertsPanel } from './ExternalAlertsPanel';

const baseSession = {
  access_token: 'coord-jwt',
  refresh_token: 'refresh',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'coord-1', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
};

function renderPanel(role: BackendRole = 'coordinator') {
  const value: AuthContextValue = {
    status: 'authenticated',
    session: baseSession,
    role,
    membership: {
      role,
      verified_at: '2026-12-01T00:00:00Z',
      account_status: 'active',
      organization_id: 'org-1',
      community_id: 'comm-1',
    },
    message: null,
    signIn: async () => {},
    signOut: async () => {},
    reloadAccount: async () => {},
    acceptCallback: async () => {},
    setNewPassword: async () => {},
  };
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter>
        <ExternalAlertsPanel />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const SAMPLE_ALERT: ExternalAlertRecord = {
  id: 'ext-1',
  organization_id: 'org-1',
  community_id: 'comm-1',
  source_name: 'NDMA SACHET',
  source_identifier: 'IN-1796890884286019_19',
  sender: 'Karnataka-SNDMC',
  event_type: 'Pre Fire Alert',
  category: 'Met',
  headline: 'Very High Forest Fire Risk over Karnataka',
  description: 'Forest Survey of India fire risk advisory.',
  severity: 'Severe',
  urgency: 'Expected',
  certainty: 'Possible',
  affected_area: 'Karnataka',
  geocodes: [],
  latitude: null,
  longitude: null,
  polygon_coordinates: null,
  instructions: 'Keep fire lines clear.',
  language: 'en-IN',
  localized_info: [],
  source_published_at: '2026-12-10T08:46:14Z',
  effective_at: '2026-12-10T08:46:14Z',
  onset_at: null,
  expires_at: '2099-12-17T08:46:14Z',
  source_url: 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=1796890884286019',
  cap_status: 'Actual',
  cap_msg_type: 'Alert',
  cap_references: [],
  verification_status: 'pending',
  reviewed_by: null,
  reviewed_at: null,
  rejection_reason: '',
  linked_incident_id: null,
  created_at: '2026-12-10T09:00:00Z',
  updated_at: '2026-12-10T09:00:00Z',
};

describe('ExternalAlertsPanel', () => {
  it('does not render for non-Coordinator roles', () => {
    renderPanel('volunteer');
    expect(screen.queryByRole('heading', { name: /External Alerts/i })).toBeNull();
  });

  it('loads pending alerts, requires confirmation before Approve & Reject, and triggers Sync Now', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');

    let currentAlerts: ExternalAlertRecord[] = [SAMPLE_ALERT];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/rest/v1/external_alerts')) {
        return new Response(JSON.stringify(currentAlerts), { status: 200 });
      }
      if (url.includes('/rest/v1/external_feed_state')) {
        return new Response(
          JSON.stringify([
            {
              id: 'feed-1',
              feed_key: 'ndma_sachet_karnataka',
              source_name: 'NDMA SACHET',
              feed_url: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_karnataka.xml',
              etag: '"etag-1"',
              last_successful_fetch_at: '2026-12-10T09:00:00Z',
              last_attempted_fetch_at: '2026-12-10T09:00:00Z',
              last_status: 'ok',
              last_error: '',
              last_imported_count: 1,
              last_updated_count: 0,
              updated_at: '2026-12-10T09:00:00Z',
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/functions/v1/sync-sachet-alerts')) {
        return new Response(
          JSON.stringify({ status: 'not_modified', source_name: 'NDMA SACHET', feed_url: '', imported: 0, updated: 0, unchanged: 1, malformed: 0 }),
          { status: 200 },
        );
      }
      if (url.includes('/rest/v1/rpc/review_external_alert')) {
        const body = JSON.parse(String(init?.body || '{}')) as { p_decision: string };
        if (body.p_decision === 'approved') {
          currentAlerts = [{ ...SAMPLE_ALERT, verification_status: 'approved', linked_incident_id: 'inc-100' }];
          return new Response(JSON.stringify(currentAlerts[0]), { status: 200 });
        }
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderPanel('coordinator');

    expect(await screen.findByText('Very High Forest Fire Risk over Karnataka')).toBeInTheDocument();
    expect(screen.getByText('Karnataka-SNDMC')).toBeInTheDocument();

    // Sync Now triggers Edge Function
    await user.click(screen.getByRole('button', { name: 'Sync Now' }));
    expect(await screen.findByText(/SACHET sync finished/i)).toBeInTheDocument();

    // Clicking Approve opens confirmation modal rather than approving immediately
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(/Confirm external alert approval/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirm Approve & Create Incident/i }));

    await waitFor(() => {
      expect(screen.getByText(/Approved external alert IN-1796890884286019_19/i)).toBeInTheDocument();
    });
  });
});
