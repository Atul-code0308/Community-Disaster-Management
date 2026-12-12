import { assertCoordinatorScope } from './coordinatorApplicationsBackend';
import { invalidateOperationalQueries } from './operationalUpdates';
import { AuthError, supabaseConfig, type AuthSession, type Membership } from './supabaseAuth';

export type ExternalAlertStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'duplicate'
  | 'cancelled'
  | 'expired';

export type ExternalAlertDecision = 'approved' | 'rejected' | 'duplicate';

export interface ExternalAlertRecord {
  id: string;
  organization_id: string;
  community_id: string;
  source_name: string;
  source_identifier: string;
  sender: string;
  event_type: string;
  category: string;
  headline: string;
  description: string;
  severity: string;
  urgency: string;
  certainty: string;
  affected_area: string;
  geocodes: { valueName?: string; value?: string }[];
  latitude: number | null;
  longitude: number | null;
  polygon_coordinates: [number, number][] | null;
  instructions: string;
  language: string;
  localized_info: {
    language: string;
    event: string;
    headline: string;
    description: string;
    instruction: string;
    areaDesc: string;
  }[];
  source_published_at: string | null;
  effective_at: string | null;
  onset_at: string | null;
  expires_at: string | null;
  source_url: string;
  cap_status: string;
  cap_msg_type: 'Alert' | 'Update' | 'Cancel' | 'Ack' | 'Error';
  cap_references: { sender: string; identifier: string; sent: string }[];
  verification_status: ExternalAlertStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string;
  linked_incident_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExternalFeedState {
  id: string;
  feed_key: string;
  source_name: string;
  feed_url: string;
  etag: string | null;
  last_successful_fetch_at: string | null;
  last_attempted_fetch_at: string | null;
  last_status: 'never_synced' | 'ok' | 'not_modified' | 'error';
  last_error: string;
  last_imported_count: number;
  last_updated_count: number;
  updated_at: string;
}

export interface SyncSachetResult {
  status: string;
  source_name: string;
  feed_url: string;
  imported: number;
  updated: number;
  unchanged: number;
  malformed: number;
}

const ALERT_COLUMNS = [
  'id',
  'organization_id',
  'community_id',
  'source_name',
  'source_identifier',
  'sender',
  'event_type',
  'category',
  'headline',
  'description',
  'severity',
  'urgency',
  'certainty',
  'affected_area',
  'geocodes',
  'latitude',
  'longitude',
  'polygon_coordinates',
  'instructions',
  'language',
  'localized_info',
  'source_published_at',
  'effective_at',
  'onset_at',
  'expires_at',
  'source_url',
  'cap_status',
  'cap_msg_type',
  'cap_references',
  'verification_status',
  'reviewed_by',
  'reviewed_at',
  'rejection_reason',
  'linked_incident_id',
  'created_at',
  'updated_at',
].join(',');

const FEED_COLUMNS = [
  'id',
  'feed_key',
  'source_name',
  'feed_url',
  'etag',
  'last_successful_fetch_at',
  'last_attempted_fetch_at',
  'last_status',
  'last_error',
  'last_imported_count',
  'last_updated_count',
  'updated_at',
].join(',');

async function backendRequest<T>(
  session: AuthSession,
  path: string,
  init: RequestInit = {},
  signal?: AbortSignal,
): Promise<T> {
  if (!supabaseConfig.configured || !supabaseConfig.url || !supabaseConfig.anonKey) {
    throw new AuthError('Backend unavailable: Supabase is not configured.', 'config_missing');
  }
  if (session.expires_at * 1000 <= Date.now()) {
    throw new AuthError('Your session expired. Sign in again.', 'session_expired');
  }
  const timeout = AbortSignal.timeout(25000);
  const res = await fetch(`${supabaseConfig.url}${path}`, {
    ...init,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${session.access_token}`,
      ...init.headers,
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const payload = data as { message?: string; error?: string; code?: string } | null;
    if (res.status === 401 || res.status === 403 || payload?.code === '42501') {
      throw new AuthError(payload?.error || 'Coordinator authorization is required for external alerts.', 'not_authorized', res.status);
    }
    throw new AuthError(
      payload?.message || payload?.error || `External alerts request failed (${res.status}).`,
      payload?.code,
      res.status,
    );
  }
  return data as T;
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function loadExternalAlertsState(
  session: AuthSession | null,
  membership: Membership | null,
  signal?: AbortSignal,
): Promise<{ alerts: ExternalAlertRecord[]; feedState: ExternalFeedState | null }> {
  const { session: active, membership: scope } = assertCoordinatorScope(session, membership);
  const orgEq = encodeURIComponent(scope.organization_id);
  const commEq = encodeURIComponent(scope.community_id);

  const [alerts, feedRows] = await Promise.all([
    backendRequest<ExternalAlertRecord[]>(
      active,
      `/rest/v1/external_alerts?select=${ALERT_COLUMNS}&organization_id=eq.${orgEq}&community_id=eq.${commEq}&order=source_published_at.desc.nullslast,created_at.desc&limit=100`,
      { method: 'GET' },
      signal,
    ),
    backendRequest<ExternalFeedState[]>(
      active,
      `/rest/v1/external_feed_state?select=${FEED_COLUMNS}&organization_id=eq.${orgEq}&community_id=eq.${commEq}&limit=1`,
      { method: 'GET' },
      signal,
    ),
  ]);

  return {
    alerts: Array.isArray(alerts) ? alerts : [],
    feedState: Array.isArray(feedRows) && feedRows[0] ? feedRows[0] : null,
  };
}

export async function triggerSachetSync(
  session: AuthSession | null,
  membership: Membership | null,
): Promise<SyncSachetResult> {
  const { session: active } = assertCoordinatorScope(session, membership);
  const result = await backendRequest<SyncSachetResult>(active, '/functions/v1/sync-sachet-alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  invalidateOperationalQueries();
  return result;
}

export async function reviewExternalAlert(
  session: AuthSession | null,
  membership: Membership | null,
  alertId: string,
  decision: ExternalAlertDecision,
  reason = '',
): Promise<ExternalAlertRecord> {
  const { session: active } = assertCoordinatorScope(session, membership);
  const trimmedReason = reason.trim();
  if (decision === 'rejected' && trimmedReason.length < 3) {
    throw new AuthError('Provide a reason (at least 3 characters) when rejecting an external alert.', 'validation_error');
  }

  const updated = await backendRequest<ExternalAlertRecord>(active, '/rest/v1/rpc/review_external_alert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_alert: alertId,
      p_decision: decision,
      p_reason: trimmedReason,
    }),
  });
  invalidateOperationalQueries();
  return updated;
}
