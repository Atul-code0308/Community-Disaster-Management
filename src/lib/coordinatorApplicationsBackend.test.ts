import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createVerificationDocumentUrl,
  listCoordinatorApplications,
  loadCoordinatorApplicationDetail,
  reviewAccountApplication,
  type CoordinatorApplication,
} from './coordinatorApplicationsBackend';
import type { AuthSession, Membership } from './supabaseAuth';

const session: AuthSession = {
  access_token: 'coord-jwt',
  refresh_token: 'coord-refresh',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'coord-1', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
};

const coordinatorMembership: Membership = {
  role: 'coordinator',
  verified_at: '2026-12-01T00:00:00Z',
  account_status: 'active',
  organization_id: 'org-1',
  community_id: 'comm-1',
};

const makeApp = (overrides: Partial<CoordinatorApplication> = {}): CoordinatorApplication => ({
  id: 'app-1',
  organization_id: 'org-1',
  community_id: 'comm-1',
  applicant_id: 'user-2',
  requested_role: 'volunteer',
  organization_name: 'Relief Org',
  contact_name: 'Jordan Applicant',
  phone: '+1 555 010 1000',
  status: 'submitted',
  application_details: { skills: ['first_aid'], service_area: 'North District', availability: 'On call' },
  shelter_id: null,
  decided_by: null,
  decided_at: null,
  decision_note: null,
  created_at: '2026-12-05T10:00:00Z',
  ...overrides,
});

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('coordinatorApplicationsBackend', () => {
  it('requires an active, verified coordinator membership before sending requests', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      listCoordinatorApplications(session, { ...coordinatorMembership, role: 'volunteer' }),
    ).rejects.toThrow(/coordinator membership is required/i);
    await expect(
      listCoordinatorApplications(session, { ...coordinatorMembership, account_status: 'suspended' }),
    ).rejects.toThrow(/coordinator membership is required/i);
    await expect(
      listCoordinatorApplications(session, { ...coordinatorMembership, verified_at: null }),
    ).rejects.toThrow(/coordinator membership is required/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches scoped applications with JWT auth and optional status filter', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const inScope = makeApp();
    const crossCommunity = makeApp({ id: 'app-other', community_id: 'comm-other' });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/rest/v1/verification_applications')) return json([inScope, crossCommunity]);
      if (url.includes('/rest/v1/communities')) return json([{ id: 'comm-1', name: 'North District' }]);
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await listCoordinatorApplications(session, coordinatorMembership, 'under_review');
    expect(result.communityName).toBe('North District');
    expect(result.applications).toEqual([inScope]);

    const appCallUrl = String(fetchMock.mock.calls[0][0]);
    expect(appCallUrl).toContain('organization_id=eq.org-1');
    expect(appCallUrl).toContain('community_id=eq.comm-1');
    expect(appCallUrl).toContain('status=eq.under_review');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      apikey: 'anon-key',
      Authorization: 'Bearer coord-jwt',
    });
  });

  it('creates 60s signed URLs for verification documents and blocks self-review or scope mismatches', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi.fn().mockResolvedValueOnce(
      json({ signedURL: '/object/sign/verification-documents/app-1/doc.pdf?token=short-lived' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const app = makeApp({ requested_role: 'rescue_team' });
    const doc = {
      id: 'doc-1',
      application_id: 'app-1',
      applicant_id: 'user-2',
      storage_path: 'app-1/doc.pdf',
      document_type: 'application/pdf',
      created_at: '2026-12-05T10:00:00Z',
    };

    const url = await createVerificationDocumentUrl(session, coordinatorMembership, app, doc);
    expect(url).toBe('https://project.example.test/storage/v1/object/sign/verification-documents/app-1/doc.pdf?token=short-lived');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer coord-jwt' });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ expiresIn: 60 });

    await expect(
      createVerificationDocumentUrl(
        session,
        coordinatorMembership,
        makeApp({ applicant_id: 'coord-1' }),
        { ...doc, applicant_id: 'coord-1' },
      ),
    ).rejects.toThrow(/own application/i);
  });

  it('enforces self-approval, coordinator role block, note rules, and coordinator_team responsibility subset', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi.fn().mockResolvedValue(json(null));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      reviewAccountApplication(session, coordinatorMembership, {
        application: makeApp({ applicant_id: 'coord-1' }),
        decision: 'approved',
      }),
    ).rejects.toThrow(/own application/i);

    await expect(
      reviewAccountApplication(session, coordinatorMembership, {
        application: makeApp({ requested_role: 'coordinator' }),
        decision: 'approved',
      }),
    ).rejects.toThrow(/Coordinator accounts cannot be approved/i);

    await expect(
      reviewAccountApplication(session, coordinatorMembership, {
        application: makeApp(),
        decision: 'rejected',
        note: '   ',
      }),
    ).rejects.toThrow(/note explaining/i);

    await expect(
      reviewAccountApplication(session, coordinatorMembership, {
        application: makeApp({
          requested_role: 'coordinator_team',
          application_details: { responsibilities: ['manage_alerts'], responsibilities_text: 'Alert support' },
        }),
        decision: 'approved',
        assignedResponsibilities: ['manage_alerts', 'assign_teams'],
      }),
    ).rejects.toThrow(/subset/i);

    expect(fetchMock).not.toHaveBeenCalled();

    await reviewAccountApplication(session, coordinatorMembership, {
      application: makeApp({
        requested_role: 'coordinator_team',
        application_details: { responsibilities: ['manage_alerts', 'manage_shelters'] },
      }),
      decision: 'approved',
      note: 'Verified training.',
      assignedResponsibilities: ['manage_alerts'],
    });

    const rpcBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(rpcBody).toEqual({
      p_application: 'app-1',
      p_decision: 'approved',
      p_note: 'Verified training.',
      p_assigned_responsibilities: ['manage_alerts'],
    });
    expect(rpcBody.p_role).toBeUndefined();
  });

  it('loads application history, documents, and shelter/team context without self-document requests', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/rest/v1/application_history')) {
        return json([{ id: 'h-1', status: 'submitted', note: 'Received', assigned_responsibilities: [], created_at: '2026-12-05T10:00:00Z' }]);
      }
      if (url.includes('/rest/v1/verification_documents')) {
        return json([{ id: 'd-1', application_id: 'app-1', applicant_id: 'user-2', storage_path: 'app-1/id.png', document_type: 'image/png', created_at: '2026-12-05T10:00:00Z' }]);
      }
      if (url.includes('/rest/v1/shelters')) return json([{ id: 'sh-1', name: 'Central Shelter' }]);
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const detail = await loadCoordinatorApplicationDetail(
      session,
      coordinatorMembership,
      makeApp({ requested_role: 'shelter_manager', shelter_id: 'sh-1' }),
      'North District',
    );
    expect(detail.shelterName).toBe('Central Shelter');
    expect(detail.history).toHaveLength(1);
    expect(detail.documents).toHaveLength(1);
  });

  it('submits valid rejections with a note, blocks non-coordinator_team responsibility assignment, and surfaces 403/42501 rejections', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(null))
      .mockResolvedValueOnce(json({ code: '42501', message: 'not authorized to review this application' }, 403));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      reviewAccountApplication(session, coordinatorMembership, {
        application: makeApp({ requested_role: 'volunteer' }),
        decision: 'approved',
        assignedResponsibilities: ['manage_alerts'],
      }),
    ).rejects.toThrow(/coordinator team/i);
    expect(fetchMock).not.toHaveBeenCalled();

    await reviewAccountApplication(session, coordinatorMembership, {
      application: makeApp({ requested_role: 'volunteer' }),
      decision: 'rejected',
      note: 'Verification credentials incomplete.',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      p_application: 'app-1',
      p_decision: 'rejected',
      p_note: 'Verification credentials incomplete.',
      p_assigned_responsibilities: [],
    });

    await expect(
      reviewAccountApplication(session, coordinatorMembership, {
        application: makeApp({ requested_role: 'volunteer' }),
        decision: 'approved',
      }),
    ).rejects.toThrow(/not authorized to review this application/i);
  });
});
