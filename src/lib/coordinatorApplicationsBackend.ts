import { AuthError, supabaseConfig, type AuthSession, type Membership } from './supabaseAuth';
import type { ApplicationHistory, ApplicationStatus, RegistrationRole } from './registration';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'submitted',
  'under_review',
  'more_information_required',
  'approved',
  'rejected',
];

export const REVIEW_DECISIONS = [
  'under_review',
  'more_information_required',
  'approved',
  'rejected',
] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const COORDINATOR_TEAM_RESPONSIBILITIES = [
  'review_applications',
  'manage_alerts',
  'assign_teams',
  'coordinate_resources',
  'manage_shelters',
] as const;
export type CoordinatorResponsibility = (typeof COORDINATOR_TEAM_RESPONSIBILITIES)[number];

export interface CoordinatorApplication {
  id: string;
  organization_id: string;
  community_id: string;
  applicant_id: string;
  requested_role: RegistrationRole;
  organization_name: string | null;
  contact_name: string;
  phone: string;
  status: ApplicationStatus;
  application_details: Record<string, unknown>;
  shelter_id: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}

export interface VerificationDocument {
  id: string;
  application_id: string;
  applicant_id: string;
  storage_path: string;
  document_type: string;
  created_at: string;
}

export interface CoordinatorApplicationDetail {
  application: CoordinatorApplication;
  communityName: string | null;
  shelterName: string | null;
  teamName: string | null;
  history: ApplicationHistory[];
  documents: VerificationDocument[];
}

export interface ReviewApplicationInput {
  application: CoordinatorApplication;
  decision: ReviewDecision;
  note?: string;
  assignedResponsibilities?: string[];
}

const VALID_RESPONSIBILITIES = new Set<string>(COORDINATOR_TEAM_RESPONSIBILITIES);
const VALID_DECISIONS = new Set<string>(REVIEW_DECISIONS);

export function assertCoordinatorScope(session: AuthSession | null, membership: Membership | null): {
  session: AuthSession;
  membership: Membership & { community_id: string };
} {
  if (!session) throw new AuthError('Sign in with an approved coordinator account.', 'session_missing');
  if (session.expires_at * 1000 <= Date.now()) {
    throw new AuthError('Your session expired. Sign in again.', 'session_expired');
  }
  if (
    !membership ||
    membership.role !== 'coordinator' ||
    !membership.verified_at ||
    membership.account_status !== 'active' ||
    !membership.organization_id ||
    !membership.community_id
  ) {
    throw new AuthError('An active, verified coordinator membership is required.', 'not_authorized');
  }
  return { session, membership: { ...membership, community_id: membership.community_id } };
}

export function extractRequestedResponsibilities(application: CoordinatorApplication): CoordinatorResponsibility[] {
  const raw = application.application_details?.responsibilities;
  if (!Array.isArray(raw)) return [];
  const unique = new Set<CoordinatorResponsibility>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_RESPONSIBILITIES.has(item)) {
      unique.add(item as CoordinatorResponsibility);
    }
  }
  return [...unique];
}

export function applicationBelongsToScope(
  application: Pick<CoordinatorApplication, 'organization_id' | 'community_id'>,
  membership: Pick<Membership, 'organization_id' | 'community_id'>,
): boolean {
  return (
    !!membership.community_id &&
    application.organization_id === membership.organization_id &&
    application.community_id === membership.community_id
  );
}

async function coordinatorRequest<T>(
  session: AuthSession,
  membership: Membership | null,
  path: string,
  init: RequestInit = {},
  signal?: AbortSignal,
): Promise<T> {
  assertCoordinatorScope(session, membership);
  if (!supabaseConfig.configured) {
    throw new AuthError('Backend unavailable: Supabase is not configured.', 'config_missing');
  }
  const timeout = AbortSignal.timeout(20000);
  try {
    const response = await fetch(`${supabaseConfig.url}${path}`, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: {
        apikey: supabaseConfig.anonKey!,
        Authorization: `Bearer ${session.access_token}`,
        ...init.headers,
      },
    });
    const payload = (await response.json().catch(() => null)) as
      | { code?: string; message?: string; msg?: string; error?: string; hint?: string }
      | null;
    if (!response.ok) {
      if (response.status === 401 || response.status === 403 || payload?.code === '42501') {
        throw new Error(payload?.message || 'You are not authorized to review applications in this community.');
      }
      throw new Error(payload?.message || payload?.error || `Request failed (${response.status}).`);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) {
      throw new Error('Backend unavailable. Check your connection and retry.');
    }
    throw error;
  }
}

export async function listCoordinatorApplications(
  session: AuthSession,
  membership: Membership | null,
  statusFilter: ApplicationStatus | '' = '',
  signal?: AbortSignal,
): Promise<{ applications: CoordinatorApplication[]; communityName: string | null }> {
  const { membership: scope } = assertCoordinatorScope(session, membership);
  const org = encodeURIComponent(scope.organization_id);
  const comm = encodeURIComponent(scope.community_id);
  const statusQuery = statusFilter ? `&status=eq.${encodeURIComponent(statusFilter)}` : '';
  const columns =
    'id,organization_id,community_id,applicant_id,requested_role,organization_name,contact_name,phone,status,application_details,shelter_id,decided_by,decided_at,decision_note,created_at';

  const [rows, communities] = await Promise.all([
    coordinatorRequest<CoordinatorApplication[]>(
      session,
      scope,
      `/rest/v1/verification_applications?select=${columns}&organization_id=eq.${org}&community_id=eq.${comm}${statusQuery}&order=created_at.desc`,
      { method: 'GET' },
      signal,
    ),
    coordinatorRequest<{ id: string; name: string }[]>(
      session,
      scope,
      `/rest/v1/communities?select=id,name&id=eq.${comm}&organization_id=eq.${org}`,
      { method: 'GET' },
      signal,
    ).catch(() => [] as { id: string; name: string }[]),
  ]);

  const scoped = (Array.isArray(rows) ? rows : []).filter((row) => applicationBelongsToScope(row, scope));
  return {
    applications: scoped,
    communityName: communities[0]?.name ?? null,
  };
}

export async function loadCoordinatorApplicationDetail(
  session: AuthSession,
  membership: Membership | null,
  application: CoordinatorApplication,
  communityName: string | null = null,
  signal?: AbortSignal,
): Promise<CoordinatorApplicationDetail> {
  const { membership: scope } = assertCoordinatorScope(session, membership);
  if (!applicationBelongsToScope(application, scope)) {
    throw new Error('Application is outside your authorized organization and community.');
  }
  const appId = encodeURIComponent(application.id);
  const org = encodeURIComponent(scope.organization_id);
  const comm = encodeURIComponent(scope.community_id);
  const isSelfApplication = application.applicant_id === session.user.id;
  const teamId = typeof application.application_details?.team_id === 'string' ? application.application_details.team_id : '';

  const [history, documents, communities, shelters, teams] = await Promise.all([
    coordinatorRequest<ApplicationHistory[]>(
      session,
      scope,
      `/rest/v1/application_history?select=id,status,note,assigned_responsibilities,created_at&application_id=eq.${appId}&order=created_at.asc`,
      { method: 'GET' },
      signal,
    ),
    isSelfApplication
      ? Promise.resolve([] as VerificationDocument[])
      : coordinatorRequest<VerificationDocument[]>(
          session,
          scope,
          `/rest/v1/verification_documents?select=id,application_id,applicant_id,storage_path,document_type,created_at&application_id=eq.${appId}&order=created_at.asc`,
          { method: 'GET' },
          signal,
        ),
    communityName
      ? Promise.resolve([{ id: scope.community_id, name: communityName }])
      : coordinatorRequest<{ id: string; name: string }[]>(
          session,
          scope,
          `/rest/v1/communities?select=id,name&id=eq.${comm}&organization_id=eq.${org}`,
          { method: 'GET' },
          signal,
        ).catch(() => [] as { id: string; name: string }[]),
    application.shelter_id
      ? coordinatorRequest<{ id: string; name: string }[]>(
          session,
          scope,
          `/rest/v1/shelters?select=id,name&id=eq.${encodeURIComponent(application.shelter_id)}&community_id=eq.${comm}`,
          { method: 'GET' },
          signal,
        ).catch(() => [] as { id: string; name: string }[])
      : Promise.resolve([] as { id: string; name: string }[]),
    teamId
      ? coordinatorRequest<{ id: string; name: string }[]>(
          session,
          scope,
          `/rest/v1/teams?select=id,name&id=eq.${encodeURIComponent(teamId)}&community_id=eq.${comm}`,
          { method: 'GET' },
          signal,
        ).catch(() => [] as { id: string; name: string }[])
      : Promise.resolve([] as { id: string; name: string }[]),
  ]);

  return {
    application,
    communityName: communityName ?? communities[0]?.name ?? null,
    shelterName: shelters[0]?.name ?? null,
    teamName: teams[0]?.name ?? null,
    history: Array.isArray(history) ? history : [],
    documents: Array.isArray(documents) ? documents : [],
  };
}

export async function createVerificationDocumentUrl(
  session: AuthSession,
  membership: Membership | null,
  application: CoordinatorApplication,
  document: VerificationDocument,
): Promise<string> {
  const { membership: scope } = assertCoordinatorScope(session, membership);
  if (!applicationBelongsToScope(application, scope)) {
    throw new Error('Document is outside your authorized organization and community.');
  }
  if (application.applicant_id === session.user.id || document.applicant_id === session.user.id) {
    throw new Error('Coordinators cannot access verification documents on their own application.');
  }
  if (document.application_id !== application.id || !document.storage_path.startsWith(`${application.id}/`)) {
    throw new Error('Document reference does not match the selected application.');
  }

  const encodedPath = document.storage_path.split('/').map(encodeURIComponent).join('/');
  const result = await coordinatorRequest<{ signedURL?: string; signedUrl?: string }>(
    session,
    scope,
    `/storage/v1/object/sign/verification-documents/${encodedPath}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: 60 }),
    },
  );

  const signedPath = result?.signedURL ?? result?.signedUrl;
  if (!signedPath) {
    throw new Error('Could not create a temporary download link for this document.');
  }
  if (signedPath.startsWith('http://') || signedPath.startsWith('https://')) {
    return signedPath;
  }
  const normalized = signedPath.startsWith('/storage/v1') ? signedPath : `/storage/v1${signedPath.startsWith('/') ? '' : '/'}${signedPath}`;
  return new URL(`${supabaseConfig.url}${normalized}`).href;
}

export async function reviewAccountApplication(
  session: AuthSession,
  membership: Membership | null,
  input: ReviewApplicationInput,
): Promise<void> {
  const { membership: scope } = assertCoordinatorScope(session, membership);
  const { application, decision, note = '', assignedResponsibilities = [] } = input;

  if (!applicationBelongsToScope(application, scope)) {
    throw new Error('You can only review applications for your authorized organization and community.');
  }
  if (application.applicant_id === session.user.id) {
    throw new Error('Coordinators cannot review or approve their own application.');
  }
  if (application.requested_role === 'coordinator') {
    throw new Error('Coordinator accounts cannot be approved through application review.');
  }
  if (!VALID_DECISIONS.has(decision)) {
    throw new Error('Choose a valid review decision.');
  }
  if (application.status === 'approved' || application.status === 'rejected') {
    throw new Error('This application is already closed.');
  }

  const trimmedNote = note.trim();
  if ((decision === 'rejected' || decision === 'more_information_required') && !trimmedNote) {
    throw new Error(
      decision === 'rejected'
        ? 'Provide a note explaining why the application was rejected.'
        : 'Provide a note describing the additional information required.',
    );
  }
  if (trimmedNote.length > 1000) {
    throw new Error('Decision note must be 1,000 characters or fewer.');
  }

  let responsibilities: string[] = [];
  if (application.requested_role !== 'coordinator_team') {
    if (assignedResponsibilities.length > 0) {
      throw new Error('Responsibilities can only be granted to coordinator team applications.');
    }
  } else if (decision === 'approved') {
    const requested = new Set(extractRequestedResponsibilities(application));
    const uniqueSelected = [...new Set(assignedResponsibilities)];
    if (uniqueSelected.some((r) => !VALID_RESPONSIBILITIES.has(r) || !requested.has(r as CoordinatorResponsibility))) {
      throw new Error('Assigned responsibilities must be a subset of the responsibilities requested by the applicant.');
    }
    responsibilities = uniqueSelected;
  }

  await coordinatorRequest<null>(
    session,
    scope,
    '/rest/v1/rpc/review_account_application',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_application: application.id,
        p_decision: decision,
        p_note: trimmedNote || null,
        p_assigned_responsibilities: responsibilities,
      }),
    },
  );
}
