import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  corsJson,
  DEFAULT_KARNATAKA_FEED,
  handleSachetSyncRequest,
  type SyncDbAdapter,
} from './syncCore.ts';

Deno.serve(async (request) => {
  const allowedOrigins = (Deno.env.get('APP_SITE_URL') ?? '')
    .split(',')
    .map((entry) => {
      try {
        return new URL(entry.trim()).origin;
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  const origin = request.headers.get('origin') ?? '';

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const adminKey = Deno.env.get('APP_SUPABASE_ADMIN_KEY');
  if (!supabaseUrl || !anonKey || !adminKey) {
    return corsJson({ error: 'External alert synchronization requires administrator configuration.' }, 503, origin);
  }

  const admin = createClient(supabaseUrl, adminKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  const db: SyncDbAdapter = {
    async getUserByJwt(token) {
      const { data, error } = await admin.auth.getUser(token);
      return { userId: error || !data?.user?.id ? null : data.user.id };
    },
    async getActiveCoordinatorScope(userId) {
      const { data, error } = await admin
        .from('memberships')
        .select('organization_id, community_id')
        .eq('user_id', userId)
        .eq('role', 'coordinator')
        .eq('account_status', 'active')
        .not('verified_at', 'is', null)
        .not('community_id', 'is', null)
        .limit(1)
        .maybeSingle();
      if (error || !data?.organization_id || !data?.community_id) return null;
      return { organization_id: data.organization_id as string, community_id: data.community_id as string };
    },
    async getFeedState(orgId, communityId, feedKey) {
      const { data } = await admin
        .from('external_feed_state')
        .select('id, etag, last_cached_body')
        .eq('organization_id', orgId)
        .eq('community_id', communityId)
        .eq('feed_key', feedKey)
        .maybeSingle();
      return data ?? null;
    },
    async upsertFeedState(payload) {
      await admin
        .from('external_feed_state')
        .upsert(payload, { onConflict: 'organization_id,community_id,feed_key' });
    },
    async expirePendingAlerts(orgId, communityId, nowIso) {
      await admin
        .from('external_alerts')
        .update({ verification_status: 'expired', updated_at: nowIso })
        .eq('organization_id', orgId)
        .eq('community_id', communityId)
        .eq('verification_status', 'pending')
        .lte('expires_at', nowIso);
    },
    async findAlertByUrl(orgId, communityId, sourceName, url) {
      const { data } = await admin
        .from('external_alerts')
        .select('id, etag, raw_xml, verification_status, linked_incident_id')
        .eq('organization_id', orgId)
        .eq('community_id', communityId)
        .eq('source_name', sourceName)
        .eq('source_url', url)
        .maybeSingle();
      return data ?? null;
    },
    async findAlertByIdentifier(orgId, communityId, sourceName, identifier) {
      const { data } = await admin
        .from('external_alerts')
        .select('id, verification_status, linked_incident_id')
        .eq('organization_id', orgId)
        .eq('community_id', communityId)
        .eq('source_name', sourceName)
        .eq('source_identifier', identifier)
        .maybeSingle();
      return data ?? null;
    },
    async markReferencedAlerts(orgId, communityId, sourceName, refIdentifiers, excludeIdentifier, status, reason, nowIso) {
      let q = admin
        .from('external_alerts')
        .update({
          verification_status: status,
          rejection_reason: reason,
          updated_at: nowIso,
        })
        .eq('organization_id', orgId)
        .eq('community_id', communityId)
        .eq('source_name', sourceName)
        .in('source_identifier', refIdentifiers)
        .in('verification_status', ['pending', 'expired']);
      if (excludeIdentifier) {
        q = q.neq('source_identifier', excludeIdentifier);
      }
      await q;
    },
    async insertAlert(payload) {
      const { error } = await admin.from('external_alerts').insert(payload);
      if (!error) return {};
      if (error.code === '23505') return { duplicate: true };
      return { error: error.message };
    },
    async updateAlert(id, payload) {
      await admin.from('external_alerts').update(payload).eq('id', id);
    },
  };

  const allowedHosts = (Deno.env.get('SACHET_ALLOWED_HOSTS') ?? 'sachet.ndma.gov.in')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const feedUrl = (Deno.env.get('SACHET_FEED_URL') ?? DEFAULT_KARNATAKA_FEED).trim();

  return handleSachetSyncRequest(request, { allowedOrigins, feedUrl, allowedHosts }, db, fetch);
});
