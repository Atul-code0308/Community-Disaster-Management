import { describe, expect, it, vi } from 'vitest';
import {
  isAllowedSachetUrl,
  parseCapXml,
  parseSachetFeed,
  parseSachetPolygonXml,
  validateTimestamp,
} from '../../supabase/functions/sync-sachet-alerts/parser.ts';
import {
  handleSachetSyncRequest,
  type SyncDbAdapter,
  type SyncEnvConfig,
} from '../../supabase/functions/sync-sachet-alerts/syncCore.ts';
import {
  isSafeExternalUrl,
  reviewExternalAlert,
  triggerSachetSync,
} from './externalAlertsBackend';
import type { AuthSession, Membership } from './supabaseAuth';

const SAMPLE_CAP_MULTILINGUAL = `
<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
  <cap:identifier>IN-1795689047844019_19</cap:identifier>
  <cap:sender>Karnataka-SNDMC</cap:sender>
  <cap:sent>2026-11-26T16:03:57+05:30</cap:sent>
  <cap:status>Actual</cap:status>
  <cap:msgType>Update</cap:msgType>
  <cap:scope>Public</cap:scope>
  <cap:references>IMD-Bengaluru,IN-1795689047844019_51,2026-11-26T15:59:35+05:30</cap:references>
  <cap:info>
    <cap:language>KN</cap:language>
    <cap:category>Met</cap:category>
    <cap:event>Moderate Thunderstorms</cap:event>
    <cap:urgency>Expected</cap:urgency>
    <cap:severity>Moderate</cap:severity>
    <cap:certainty>Possible</cap:certainty>
    <cap:effective>2026-11-26T15:58:00+05:30</cap:effective>
    <cap:onset>2026-11-26T16:03:57+05:30</cap:onset>
    <cap:expires>2026-11-26T18:58:00+05:30</cap:expires>
    <cap:headline>ಗುಡುಗು ಸಹಿತ ಸಾಧಾರಣ ಮಳೆ</cap:headline>
    <cap:description/>
    <cap:instruction>Please follow SDMA guidelines.</cap:instruction>
    <cap:parameter>
      <cap:valueName>Polygon URL</cap:valueName>
      <cap:value>https://sachet.ndma.gov.in/cap_public_website/FetchPolygonXMLFile?identifier=1795689047844019</cap:value>
    </cap:parameter>
    <cap:area>
      <cap:areaDesc>10 districts of Karnataka</cap:areaDesc>
      <cap:geocode>
        <cap:valueName>LGD District Code</cap:valueName>
        <cap:value>532</cap:value>
      </cap:geocode>
    </cap:area>
  </cap:info>
  <cap:info>
    <cap:language>en-IN</cap:language>
    <cap:category>Met</cap:category>
    <cap:event>Moderate Thunderstorms</cap:event>
    <cap:urgency>Expected</cap:urgency>
    <cap:severity>Moderate</cap:severity>
    <cap:certainty>Possible</cap:certainty>
    <cap:effective>2026-11-26T15:58:00+05:30</cap:effective>
    <cap:onset>2026-11-26T16:03:57+05:30</cap:onset>
    <cap:expires>2026-11-26T18:58:00+05:30</cap:expires>
    <cap:headline>Moderate Thunderstorm with rain over 10 districts</cap:headline>
    <cap:description/>
    <cap:instruction/>
    <cap:area>
      <cap:areaDesc>Chamarajanagara, Kodagu, Mysuru</cap:areaDesc>
    </cap:area>
  </cap:info>
</cap:alert>`;

const SAMPLE_RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Karnataka SACHET</title>
    <item>
      <title>Very High Forest Fire Risk</title>
      <link>https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=1796890884286019</link>
      <pubDate>Thu, 10 Dec 2026 08:46:14 GMT</pubDate>
    </item>
    <item>
      <title>Untrusted SSRF link should be skipped</title>
      <link>https://evil.example.test/cap.xml</link>
      <pubDate>Thu, 10 Dec 2026 08:46:14 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const SAMPLE_SACHET_HTML_FEED = `<html><body>
<dl>
  <dd><a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=1796890884286019">Very High Forest Fire Risk</a></dd>
  <dt><span class="comments">Thu, 10 Dec 2026 08:46:14 GMT</span></dt>
</dl></body></html>`;

describe('NDMA SACHET CAP/RSS parser', () => {
  it('parses both RSS XML and SACHET HTML feed formats while filtering untrusted hosts', () => {
    const rssEntries = parseSachetFeed(SAMPLE_RSS_XML);
    expect(rssEntries).toHaveLength(1);
    expect(rssEntries[0]).toMatchObject({
      identifier: '1796890884286019',
      link: 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=1796890884286019',
    });

    const htmlEntries = parseSachetFeed(SAMPLE_SACHET_HTML_FEED);
    expect(htmlEntries).toHaveLength(1);
    expect(htmlEntries[0].identifier).toBe('1796890884286019');
  });

  it('rejects empty or malformed XML and missing timezone offsets', () => {
    expect(() => parseSachetFeed('')).toThrow();
    expect(() => parseSachetFeed('<html><body>not a feed</body></html>')).toThrow();
    expect(() => parseCapXml('<not-alert/>')).toThrow();
    expect(() => parseCapXml('<alert><identifier>1</identifier></alert>')).toThrow();
    expect(() => validateTimestamp('2026-12-10T14:16:12', true)).toThrow();
    expect(validateTimestamp('2026-12-10T14:16:12+05:30', true)).toBe('2026-12-10T08:46:12.000Z');
  });

  it('supports multilingual CAP info blocks, optional missing fields, references, and polygon coordinates', () => {
    const parsed = parseCapXml(SAMPLE_CAP_MULTILINGUAL);
    expect(parsed.sourceIdentifier).toBe('IN-1795689047844019_19');
    expect(parsed.sender).toBe('Karnataka-SNDMC');
    expect(parsed.msgType).toBe('Update');
    expect(parsed.language).toBe('en-IN');
    expect(parsed.localizedInfo).toHaveLength(2);
    expect(parsed.headline).toBe('Moderate Thunderstorm with rain over 10 districts');
    expect(parsed.description).toBe('');
    expect(parsed.severity).toBe('Moderate');
    expect(parsed.urgency).toBe('Expected');
    expect(parsed.certainty).toBe('Possible');
    expect(parsed.geocodes).toEqual([{ valueName: 'LGD District Code', value: '532' }]);
    expect(parsed.references).toEqual([
      { sender: 'IMD-Bengaluru', identifier: 'IN-1795689047844019_51', sent: '2026-11-26T15:59:35+05:30' },
    ]);
    expect(parsed.polygonUrl).toBe(
      'https://sachet.ndma.gov.in/cap_public_website/FetchPolygonXMLFile?identifier=1795689047844019',
    );

    const poly = parseSachetPolygonXml('<alert><polygon>13.0,75.0 13.2,75.2 13.1,75.1</polygon></alert>');
    expect(poly?.coordinates).toHaveLength(3);
    expect(poly?.centroidLat).toBeCloseTo(13.1, 4);
    expect(poly?.centroidLon).toBeCloseTo(75.1, 4);
    expect(isAllowedSachetUrl('http://sachet.ndma.gov.in/foo')).toBe(false);
  });

  it('parses minimal Cancel messages even when no <info> block is present', () => {
    const cancelXml = `<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
      <cap:identifier>IN-CANCEL-99</cap:identifier>
      <cap:sender>Karnataka-SNDMC</cap:sender>
      <cap:sent>2026-12-10T10:00:00+05:30</cap:sent>
      <cap:status>Actual</cap:status>
      <cap:msgType>Cancel</cap:msgType>
      <cap:references>Karnataka-SNDMC,IN-ALERT-1,2026-12-10T08:00:00+05:30</cap:references>
    </cap:alert>`;
    const parsed = parseCapXml(cancelXml);
    expect(parsed.msgType).toBe('Cancel');
    expect(parsed.references[0]?.identifier).toBe('IN-ALERT-1');
  });
});

function makeSyncEnv(nowIso = '2026-12-10T10:00:00Z'): SyncEnvConfig {
  return {
    allowedOrigins: ['https://community-disaster-management.vercel.app'],
    feedUrl: 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_karnataka.xml',
    allowedHosts: ['sachet.ndma.gov.in'],
    now: () => Date.parse(nowIso),
  };
}

function makeInMemorySyncDb(opts: { coordinator?: boolean; validJwt?: boolean } = {}) {
  const alerts: Record<string, unknown>[] = [];
  let feedState: { id: string; etag: string | null; last_cached_body: string | null } | null = null;
  let seq = 1;

  const adapter: SyncDbAdapter = {
    async getUserByJwt(token) {
      return { userId: opts.validJwt !== false && token === 'good-jwt' ? 'coord-1' : null };
    },
    async getActiveCoordinatorScope(userId) {
      if (opts.coordinator === false || userId !== 'coord-1') return null;
      return { organization_id: 'org-1', community_id: 'comm-1' };
    },
    async getFeedState() {
      return feedState;
    },
    async upsertFeedState(payload) {
      feedState = {
        id: 'feed-1',
        etag: (payload.etag as string) ?? null,
        last_cached_body: (payload.last_cached_body as string) ?? null,
      };
    },
    async expirePendingAlerts(_o, _c, nowIso) {
      for (const a of alerts) {
        if (a.verification_status === 'pending' && typeof a.expires_at === 'string' && Date.parse(a.expires_at) <= Date.parse(nowIso)) {
          a.verification_status = 'expired';
        }
      }
    },
    async findAlertByUrl(_o, _c, _s, url) {
      const found = alerts.find((a) => a.source_url === url);
      return found ? { id: String(found.id), etag: (found.etag as string) ?? null, raw_xml: (found.raw_xml as string) ?? null, verification_status: String(found.verification_status) } : null;
    },
    async findAlertByIdentifier(_o, _c, _s, id) {
      const found = alerts.find((a) => a.source_identifier === id);
      return found ? { id: String(found.id), verification_status: String(found.verification_status) } : null;
    },
    async markReferencedAlerts(_o, _c, _s, refIds, excludeId, status, reason) {
      for (const a of alerts) {
        if (
          refIds.includes(String(a.source_identifier)) &&
          a.source_identifier !== excludeId &&
          (a.verification_status === 'pending' || a.verification_status === 'expired')
        ) {
          a.verification_status = status;
          a.rejection_reason = reason;
        }
      }
    },
    async insertAlert(payload) {
      if (alerts.some((a) => a.source_identifier === payload.source_identifier)) {
        return { duplicate: true };
      }
      alerts.push({ id: `alert-${seq++}`, ...payload });
      return {};
    },
    async updateAlert(id, payload) {
      const idx = alerts.findIndex((a) => a.id === id);
      if (idx >= 0) alerts[idx] = { ...alerts[idx], ...payload };
    },
  };

  return { adapter, alerts };
}

describe('sync-sachet-alerts Edge Function core', () => {
  it('blocks unauthenticated and non-Coordinator sync requests', async () => {
    const dbNoUser = makeInMemorySyncDb({ validJwt: false });
    const req401 = new Request('https://fn.example/sync-sachet-alerts', {
      method: 'POST',
      headers: { Origin: 'https://community-disaster-management.vercel.app' },
    });
    expect((await handleSachetSyncRequest(req401, makeSyncEnv(), dbNoUser.adapter)).status).toBe(401);

    const dbVol = makeInMemorySyncDb({ coordinator: false });
    const req403 = new Request('https://fn.example/sync-sachet-alerts', {
      method: 'POST',
      headers: {
        Origin: 'https://community-disaster-management.vercel.app',
        Authorization: 'Bearer good-jwt',
      },
    });
    expect((await handleSachetSyncRequest(req403, makeSyncEnv(), dbVol.adapter)).status).toBe(403);
  });

  it('uses ETag / If-None-Match 304 caching, isolates malformed XML, handles Update/Cancel/Expired, and never duplicates', async () => {
    const { adapter, alerts } = makeInMemorySyncDb();
    let feedCalls = 0;
    const seenIfNoneMatch: (string | null)[] = [];

    const cap1 = `<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
      <cap:identifier>IN-1</cap:identifier><cap:sender>Karnataka-SNDMC</cap:sender>
      <cap:sent>2026-12-10T08:00:00+05:30</cap:sent><cap:status>Actual</cap:status><cap:msgType>Alert</cap:msgType>
      <cap:info><cap:language>en-IN</cap:language><cap:category>Met</cap:category><cap:event>Heavy Rain</cap:event>
      <cap:severity>Severe</cap:severity><cap:expires>2026-12-12T12:00:00+05:30</cap:expires>
      <cap:headline>Heavy rain alert</cap:headline><cap:area><cap:areaDesc>Kodagu</cap:areaDesc></cap:area></cap:info>
    </cap:alert>`;

    const capExpired = `<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
      <cap:identifier>IN-EXP</cap:identifier><cap:sender>Karnataka-SNDMC</cap:sender>
      <cap:sent>2026-12-08T08:00:00+05:30</cap:sent><cap:status>Actual</cap:status><cap:msgType>Alert</cap:msgType>
      <cap:info><cap:language>en-IN</cap:language><cap:category>Met</cap:category><cap:event>Fog</cap:event>
      <cap:severity>Minor</cap:severity><cap:expires>2026-12-09T08:00:00+05:30</cap:expires>
      <cap:headline>Expired fog alert</cap:headline><cap:area><cap:areaDesc>Bengaluru</cap:areaDesc></cap:area></cap:info>
    </cap:alert>`;

    const feedHtml = `<html><body><dl>
      <dd><a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=1">Rain</a></dd>
      <dd><a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=2">Expired</a></dd>
      <dd><a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=3">Malformed</a></dd>
    </dl></body></html>`;

    const fetchMock = async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (url.includes('rss_karnataka.xml')) {
        feedCalls++;
        seenIfNoneMatch.push(headers.get('If-None-Match'));
        if (feedCalls === 1) {
          return new Response(feedHtml, { status: 200, headers: { ETag: '"feed-etag-1"' } });
        }
        return new Response(null, { status: 304, headers: { ETag: '"feed-etag-1"' } });
      }
      if (url.endsWith('identifier=1')) {
        if (headers.get('If-None-Match') === '"cap-etag-1"') {
          return new Response(null, { status: 304, headers: { ETag: '"cap-etag-1"' } });
        }
        return new Response(cap1, { status: 200, headers: { ETag: '"cap-etag-1"' } });
      }
      if (url.endsWith('identifier=2')) {
        return new Response(capExpired, { status: 200, headers: { ETag: '"cap-etag-2"' } });
      }
      return new Response('<broken-xml', { status: 200 });
    };

    const req = () =>
      new Request('https://fn.example/sync-sachet-alerts', {
        method: 'POST',
        headers: {
          Origin: 'https://community-disaster-management.vercel.app',
          Authorization: 'Bearer good-jwt',
        },
      });

    const first = await (await handleSachetSyncRequest(req(), makeSyncEnv(), adapter, fetchMock)).json();
    expect(first).toMatchObject({ status: 'ok', imported: 2, malformed: 1 });
    expect(alerts.find((a) => a.source_identifier === 'IN-1')?.verification_status).toBe('pending');
    expect(alerts.find((a) => a.source_identifier === 'IN-EXP')?.verification_status).toBe('expired');

    // Second sync receives 304 on feed AND 304 on IN-1 -> zero duplicates created
    const second = await (await handleSachetSyncRequest(req(), makeSyncEnv(), adapter, fetchMock)).json();
    expect(seenIfNoneMatch[1]).toBe('"feed-etag-1"');
    expect(second).toMatchObject({ status: 'not_modified', imported: 0, unchanged: 1, malformed: 1 });
    expect(alerts).toHaveLength(2);

    // Cancel message marks IN-1 cancelled and creates zero pending/active alerts
    const cancelFeed = `<html><body><dl><dd><a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=4">Cancel</a></dd></dl></body></html>`;
    const cancelCap = `<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
      <cap:identifier>IN-CANCEL-1</cap:identifier><cap:sender>Karnataka-SNDMC</cap:sender>
      <cap:sent>2026-12-10T11:00:00+05:30</cap:sent><cap:status>Actual</cap:status><cap:msgType>Cancel</cap:msgType>
      <cap:references>Karnataka-SNDMC,IN-1,2026-12-10T08:00:00+05:30</cap:references>
    </cap:alert>`;
    const cancelFetch = async (url: string) =>
      url.includes('rss_karnataka.xml')
        ? new Response(cancelFeed, { status: 200, headers: { ETag: '"feed-etag-2"' } })
        : new Response(cancelCap, { status: 200, headers: { ETag: '"cap-etag-4"' } });

    await handleSachetSyncRequest(req(), makeSyncEnv(), adapter, cancelFetch);
    expect(alerts.find((a) => a.source_identifier === 'IN-1')?.verification_status).toBe('cancelled');
    expect(alerts.find((a) => a.source_identifier === 'IN-CANCEL-1')?.verification_status).toBe('cancelled');
  });
});

describe('externalAlertsBackend client validation', () => {
  const session: AuthSession = {
    access_token: 'jwt-1',
    refresh_token: 'ref-1',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'coord-1', email: 'coord@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' },
  };
  const coordMembership: Membership = {
    role: 'coordinator',
    verified_at: '2026-12-01T00:00:00Z',
    account_status: 'active',
    organization_id: 'org-1',
    community_id: 'comm-1',
  };

  it('rejects non-Coordinator review/sync calls on client before network and validates https URLs', async () => {
    expect(isSafeExternalUrl('https://sachet.ndma.gov.in/x')).toBe(true);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);

    const volMembership: Membership = { ...coordMembership, role: 'volunteer' };
    await expect(triggerSachetSync(session, volMembership)).rejects.toThrow(/coordinator/i);
    await expect(reviewExternalAlert(session, coordMembership, 'a1', 'rejected', 'x')).rejects.toThrow(/at least 3/i);

    vi.stubEnv('VITE_SUPABASE_URL', 'https://proj.example.test');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ id: 'a1', verification_status: 'approved', linked_incident_id: 'inc-1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const reviewed = await reviewExternalAlert(session, coordMembership, 'a1', 'approved');
    expect(reviewed.linked_incident_id).toBe('inc-1');
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
