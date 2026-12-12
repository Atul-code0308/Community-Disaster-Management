import { AuthError, supabaseConfig, type AuthSession, type BackendRole } from './supabaseAuth';

export type RegistrationRole = Exclude<BackendRole, 'requester'> | 'coordinator';
export interface RegistrationScope { organization_id: string; organization_name: string; community_id: string; community_name: string }
export interface RegistrationTeam { id: string; name: string; organization_id: string; community_id: string }
export interface RegistrationShelter { id: string; name: string; organization_id: string; community_id: string }
export interface RegistrationOptions { scopes: RegistrationScope[]; teams: RegistrationTeam[]; shelters: RegistrationShelter[] }
export type ApplicationStatus = 'submitted' | 'under_review' | 'approved' | 'more_information_required' | 'rejected';
export interface ApplicationHistory { id: string; status: ApplicationStatus; note: string | null; assigned_responsibilities: string[]; created_at: string }
export interface AccountApplication {
  id: string; requested_role: RegistrationRole; status: ApplicationStatus; decision_note: string | null; created_at: string;
  organization_name: string | null; contact_name: string; phone: string; application_details: Record<string, unknown>;
}

async function getJson<T>(path: string, token?: string): Promise<T> {
  if (!supabaseConfig.configured) throw new AuthError('Supabase configuration is missing.', 'config_missing');
  const response = await fetch(`${supabaseConfig.url}${path}`, { headers: {
    apikey: supabaseConfig.anonKey!, ...(token ? { Authorization: `Bearer ${token}` } : {}),
  } });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new AuthError((body as { message?: string; msg?: string } | null)?.message ?? (body as { msg?: string } | null)?.msg ?? `Request failed (${response.status}).`, `http_${response.status}`, response.status);
  return body as T;
}

export async function getRegistrationOptions(): Promise<RegistrationOptions> {
  return getJson('/rest/v1/rpc/list_registration_options', undefined);
}
export async function submitRegistration(form: FormData): Promise<{ application_id: string; status: 'submitted'; message: string }> {
  if (!supabaseConfig.configured) throw new AuthError('Set the Supabase URL and publishable key before registering.', 'config_missing');
  const response = await fetch(`${supabaseConfig.url}/functions/v1/register-application`, { method: 'POST', body: form, headers: { apikey: supabaseConfig.anonKey! } });
  const body = await response.json().catch(() => null) as { application_id?: string; status?: 'submitted'; message?: string; error?: string; code?: string } | null;
  if (!response.ok) throw new AuthError(body?.error ?? `Registration failed (${response.status}).`, body?.code ?? `http_${response.status}`);
  if (!body?.application_id) throw new AuthError('The registration service returned an incomplete response. Contact support before retrying.', 'invalid_response');
  return { application_id: body.application_id, status: 'submitted', message: body.message ?? 'Application submitted.' };
}
export async function getMyApplications(session: AuthSession): Promise<AccountApplication[]> {
  return getJson(`/rest/v1/verification_applications?select=id,requested_role,status,decision_note,created_at,organization_name,contact_name,phone,application_details&applicant_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc`, session.access_token);
}
export async function getApplicationHistory(session: AuthSession, applicationId: string): Promise<ApplicationHistory[]> {
  return getJson(`/rest/v1/application_history?select=id,status,note,assigned_responsibilities,created_at&application_id=eq.${encodeURIComponent(applicationId)}&order=created_at.asc`, session.access_token);
}

export const APPLICATION_STEPS: { status: ApplicationStatus; label: string; next: string }[] = [
  { status: 'submitted', label: 'Submitted', next: 'We received your application. Sign in to follow its progress while a coordinator reviews it.' },
  { status: 'under_review', label: 'Under review', next: 'An authorized coordinator is reviewing the information and documents.' },
  { status: 'approved', label: 'Approved', next: 'Your membership is active. Sign out and back in to refresh access.' },
  { status: 'more_information_required', label: 'More information required', next: 'Read the coordinator note and contact your organization to provide the requested details.' },
  { status: 'rejected', label: 'Rejected', next: 'Read the coordinator note. Contact the organization if you believe this decision needs review.' },
];
export const statusLabel = (status: ApplicationStatus) => APPLICATION_STEPS.find((step) => step.status === status)?.label ?? status;
