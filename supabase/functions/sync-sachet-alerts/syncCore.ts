import {
  isAllowedSachetUrl,
  parseCapXml,
  parseSachetFeed,
  parseSachetPolygonXml,
  type ParsedCapAlert,
} from './parser.ts';

export const DEFAULT_KARNATAKA_FEED = 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_karnataka.xml';
export const FEED_KEY = 'ndma_sachet_karnataka';
export const SOURCE_NAME = 'NDMA SACHET';
export const MAX_FEED_ITEMS = 25;
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
export const REQUEST_TIMEOUT_MS = 10_000;

export interface ExternalAlertRowMeta {
  id: string;
  etag?: string | null;
  raw_xml?: string | null;
  verification_status: string;
  linked_incident_id?: string | null;
}

export interface FeedStateRow {
  id?: string;
  etag?: string | null;
  last_cached_body?: string | null;
}

export interface CoordinatorScope {
  organization_id: string;
  community_id: string;
}

export interface SyncDbAdapter {
  getUserByJwt(token: string): Promise<{ userId: string | null; error?: string }>;
  getActiveCoordinatorScope(userId: string): Promise<CoordinatorScope | null>;
  getFeedState(orgId: string, communityId: string, feedKey: string): Promise<FeedStateRow | null>;
  upsertFeedState(payload: Record<string, unknown>): Promise<void>;
  expirePendingAlerts(orgId: string, communityId: string, nowIso: string): Promise<void>;
  findAlertByUrl(orgId: string, communityId: string, sourceName: string, url: string): Promise<ExternalAlertRowMeta | null>;
  findAlertByIdentifier(orgId: string, communityId: string, sourceName: string, identifier: string): Promise<ExternalAlertRowMeta | null>;
  markReferencedAlerts(
    orgId: string,
    communityId: string,
    sourceName: string,
    refIdentifiers: string[],
    excludeIdentifier: string | null,
    status: 'cancelled' | 'duplicate',
    reason: string,
    nowIso: string,
  ): Promise<void>;
  insertAlert(payload: Record<string, unknown>): Promise<{ duplicate?: boolean; error?: string }>;
  updateAlert(id: string, payload: Record<string, unknown>): Promise<void>;
}

export interface SyncEnvConfig {
  allowedOrigins: string[];
  feedUrl: string;
  allowedHosts: string[];
  now?: () => number;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function corsJson(data: unknown, status = 200, origin = ''): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
      'access-control-allow-methods': 'POST, OPTIONS',
      vary: 'Origin',
      'cache-control': 'no-store',
    },
  });
}

async function fetchWithLimits(
  url: string,
  allowedHosts: string[],
  fetchFn: FetchLike,
  ifNoneMatch?: string | null,
): Promise<{ status: number; etag: string | null; body: string }> {
  if (!isAllowedSachetUrl(url, allowedHosts)) {
    throw new Error('Blocked disallowed external URL.');
  }
  const headers: Record<string, string> = {
    Accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.9',
    'User-Agent': 'CDARM-SACHET-Sync/1.0',
  };
  if (ifNoneMatch) {
    headers['If-None-Match'] = ifNoneMatch;
  }
  const res = await fetchFn(url, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const etag = res.headers.get('etag');
  if (res.status === 304) {
    return { status: 304, etag: etag ?? ifNoneMatch ?? null, body: '' };
  }
  if (!res.ok) {
    throw new Error(`Upstream SACHET feed responded with HTTP ${res.status}.`);
  }
  const contentLength = Number(res.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
    throw new Error('Upstream response exceeded size limit.');
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_RESPONSE_BYTES) {
    throw new Error('Upstream response body exceeded size limit.');
  }
  return { status: res.status, etag, body: new TextDecoder('utf-8').decode(buf) };
}

function isExpiredAlert(parsed: ParsedCapAlert, nowMs: number): boolean {
  if (!parsed.expiresAt) return false;
  const ms = Date.parse(parsed.expiresAt);
  return Number.isFinite(ms) && ms <= nowMs;
}

export async function handleSachetSyncRequest(
  request: Request,
  config: SyncEnvConfig,
  db: SyncDbAdapter,
  fetchFn: FetchLike = fetch,
): Promise<Response> {
  const origin = request.headers.get('origin') ?? '';
  if (!config.allowedOrigins.length || !config.allowedOrigins.includes(origin)) {
    return corsJson({ error: 'SACHET synchronization is not configured for this site.' }, 403, origin);
  }
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
        'access-control-allow-methods': 'POST, OPTIONS',
        vary: 'Origin',
      },
    });
  }
  if (request.method !== 'POST') {
    return corsJson({ error: 'Method not allowed.' }, 405, origin);
  }

  const authHeader = request.headers.get('authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return corsJson({ error: 'Coordinator authentication is required.' }, 401, origin);
  }

  const user = await db.getUserByJwt(token);
  if (!user.userId) {
    return corsJson({ error: 'Your session is invalid or expired. Sign in again.' }, 401, origin);
  }

  const scope = await db.getActiveCoordinatorScope(user.userId);
  if (!scope?.organization_id || !scope?.community_id) {
    return corsJson({ error: 'Only an active, verified Coordinator may synchronize external alerts.' }, 403, origin);
  }

  if (!isAllowedSachetUrl(config.feedUrl, config.allowedHosts)) {
    return corsJson({ error: 'Server SACHET feed URL is not configured securely.' }, 500, origin);
  }

  const orgId = scope.organization_id;
  const communityId = scope.community_id;
  const nowMs = (config.now ?? Date.now)();
  const nowIso = new Date(nowMs).toISOString();
  const feedState = await db.getFeedState(orgId, communityId, FEED_KEY);

  try {
    const feedResp = await fetchWithLimits(config.feedUrl, config.allowedHosts, fetchFn, feedState?.etag ?? null);
    const feedStatus = feedResp.status === 304 ? 'not_modified' : 'ok';
    const feedBody = feedResp.status === 304 ? (feedState?.last_cached_body ?? '') : feedResp.body;
    if (!feedBody) {
      throw new Error('Cached SACHET feed body is unavailable.');
    }

    const entries = parseSachetFeed(feedBody, config.allowedHosts).slice(0, MAX_FEED_ITEMS);
    let importedCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    let malformedCount = 0;

    await db.expirePendingAlerts(orgId, communityId, nowIso);

    for (const entry of entries) {
      try {
        const existingByUrl = await db.findAlertByUrl(orgId, communityId, SOURCE_NAME, entry.link);
        const capResp = await fetchWithLimits(entry.link, config.allowedHosts, fetchFn, existingByUrl?.etag ?? null);
        if (capResp.status === 304 && existingByUrl?.raw_xml) {
          unchangedCount++;
          continue;
        }
        const capXml = capResp.status === 304 ? existingByUrl?.raw_xml ?? '' : capResp.body;
        if (!capXml) {
          malformedCount++;
          continue;
        }

        const parsed = parseCapXml(capXml, config.allowedHosts);
        if (parsed.status !== 'Actual') {
          continue;
        }

        if (!parsed.polygonCoordinates && parsed.polygonUrl && isAllowedSachetUrl(parsed.polygonUrl, config.allowedHosts)) {
          try {
            const polyResp = await fetchWithLimits(parsed.polygonUrl, config.allowedHosts, fetchFn, null);
            if (polyResp.body) {
              const poly = parseSachetPolygonXml(polyResp.body);
              if (poly) {
                parsed.polygonCoordinates = poly.coordinates;
                parsed.latitude = poly.centroidLat;
                parsed.longitude = poly.centroidLon;
              }
            }
          } catch {
            // Optional polygon failure does not skip the CAP alert itself.
          }
        }

        const existingById = await db.findAlertByIdentifier(orgId, communityId, SOURCE_NAME, parsed.sourceIdentifier);
        const expired = isExpiredAlert(parsed, nowMs);
        let targetStatus: 'pending' | 'cancelled' | 'expired' = expired ? 'expired' : 'pending';
        if (parsed.msgType === 'Cancel') {
          targetStatus = 'cancelled';
        }

        if (parsed.references.length > 0 && (parsed.msgType === 'Cancel' || parsed.msgType === 'Update')) {
          const refIds = parsed.references.map((r) => r.identifier).filter(Boolean);
          if (refIds.length > 0) {
            if (parsed.msgType === 'Cancel') {
              await db.markReferencedAlerts(
                orgId,
                communityId,
                SOURCE_NAME,
                refIds,
                null,
                'cancelled',
                `Cancelled by CAP reference ${parsed.sourceIdentifier}.`,
                nowIso,
              );
            } else if (parsed.msgType === 'Update') {
              await db.markReferencedAlerts(
                orgId,
                communityId,
                SOURCE_NAME,
                refIds,
                parsed.sourceIdentifier,
                'duplicate',
                `Superseded by CAP Update ${parsed.sourceIdentifier}.`,
                nowIso,
              );
            }
          }
        }

        const rowPayload: Record<string, unknown> = {
          organization_id: orgId,
          community_id: communityId,
          source_name: SOURCE_NAME,
          source_identifier: parsed.sourceIdentifier,
          sender: parsed.sender,
          event_type: parsed.eventType,
          category: parsed.category,
          headline: parsed.headline,
          description: parsed.description,
          severity: parsed.severity,
          urgency: parsed.urgency,
          certainty: parsed.certainty,
          affected_area: parsed.affectedArea,
          geocodes: parsed.geocodes,
          latitude: parsed.latitude,
          longitude: parsed.longitude,
          polygon_coordinates: parsed.polygonCoordinates,
          instructions: parsed.instructions,
          language: parsed.language,
          localized_info: parsed.localizedInfo,
          source_published_at: parsed.sentAt ?? entry.publishedAt,
          effective_at: parsed.effectiveAt,
          onset_at: parsed.onsetAt,
          expires_at: parsed.expiresAt,
          source_url: entry.link,
          cap_status: parsed.status,
          cap_msg_type: parsed.msgType,
          cap_references: parsed.references,
          etag: capResp.etag,
          raw_xml: capXml,
        };

        if (existingById) {
          const keepStatus = ['approved', 'rejected', 'duplicate', 'cancelled'].includes(
            existingById.verification_status,
          );
          if (keepStatus) {
            // Preserve reviewed historical snapshot fields; only refresh ETag/raw cache.
            await db.updateAlert(existingById.id, {
              etag: capResp.etag,
              raw_xml: capXml,
            });
          } else {
            await db.updateAlert(existingById.id, {
              ...rowPayload,
              verification_status: targetStatus,
              updated_at: nowIso,
            });
          }
          updatedCount++;
        } else {
          const ins = await db.insertAlert({
            ...rowPayload,
            verification_status: targetStatus,
          });
          if (ins.duplicate) unchangedCount++;
          else if (ins.error) malformedCount++;
          else importedCount++;
        }
      } catch {
        malformedCount++;
      }
    }

    await db.upsertFeedState({
      organization_id: orgId,
      community_id: communityId,
      feed_key: FEED_KEY,
      source_name: SOURCE_NAME,
      feed_url: config.feedUrl,
      etag: feedResp.etag ?? feedState?.etag ?? null,
      last_cached_body: feedBody,
      last_successful_fetch_at: nowIso,
      last_attempted_fetch_at: nowIso,
      last_status: feedStatus,
      last_error: '',
      last_imported_count: importedCount,
      last_updated_count: updatedCount,
      updated_at: nowIso,
    });

    return corsJson(
      {
        status: feedStatus,
        source_name: SOURCE_NAME,
        feed_url: config.feedUrl,
        imported: importedCount,
        updated: updatedCount,
        unchanged: unchangedCount,
        malformed: malformedCount,
      },
      200,
      origin,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to synchronize SACHET alerts.';
    await db.upsertFeedState({
      organization_id: orgId,
      community_id: communityId,
      feed_key: FEED_KEY,
      source_name: SOURCE_NAME,
      feed_url: config.feedUrl,
      etag: feedState?.etag ?? null,
      last_cached_body: feedState?.last_cached_body ?? null,
      last_attempted_fetch_at: nowIso,
      last_status: 'error',
      last_error: message.slice(0, 500),
      updated_at: nowIso,
    });
    return corsJson({ error: message }, 502, origin);
  }
}
