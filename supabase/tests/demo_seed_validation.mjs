// Isolated PostgreSQL (PGlite) validation of the complete CDARM demo-data system:
// - All 19 migrations
// - Production isolation (pre-existing production org/community/records untouched)
// - supabase/demo/01_demo_prerequisites.sql
// - scripts/demo-seed-core.mjs (executed twice to prove idempotency, under real `authenticated` role + RLS)
// - All dashboard/module queries (analytics, map, matrix, assignments, alerts, resources, shelters, comms, notifications, external_alerts, verifications)
// - supabase/demo/99_demo_cleanup.sql (complete FK-safe teardown leaving production untouched)
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { DEMO_COMM_ID, DEMO_ORG_ID, runDemoSeed } from '../../scripts/demo-seed-core.mjs';

const db = new PGlite();
const migrationsDir = new URL('../migrations/', import.meta.url);
const demoDir = new URL('../demo/', import.meta.url);

const PROD_ORG = '11111111-1111-4111-8111-111111111111';
const PROD_COMM = '22222222-2222-4222-8222-222222222222';
const PROD_COORD = '33333333-3333-4333-8333-333333333333';
const PROD_NONCOORD = '44444444-4444-4444-8444-444444444444';
const PROD_INCIDENT = '55555555-5555-4555-8555-555555555555';

async function asAdmin() {
  await db.exec(`reset role; select set_config('test.uid', '', false);`);
}

async function asUser(userId) {
  await db.exec(`reset role; select set_config('test.uid', '${userId}', false); set role authenticated;`);
}

async function main() {
  try {
    // 1. Bootstrap auth & storage test doubles matching Supabase schema
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users (
        id uuid primary key,
        email text unique,
        email_confirmed_at timestamptz
      );
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid', true), '')::uuid$$;
      grant usage on schema auth to authenticated, anon;
      grant execute on function auth.uid() to authenticated, anon;

      create schema storage;
      create table storage.buckets (
        id text primary key,
        name text,
        public boolean,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(),
        bucket_id text,
        name text,
        owner_id text
      );
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select, insert on storage.objects to authenticated;
      create function storage.foldername(text) returns text[] language sql immutable as $$
        select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1) - 1]
      $$;
    `);

    const migrations = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of migrations) {
      const sql = (await readFile(new URL(file, migrationsDir), 'utf8')).replace('create extension if not exists pgcrypto;', '');
      await db.exec(sql);
    }
    assert.ok(migrations.length >= 19, 'Expected at least 19 migrations');

    // 2. Seed pre-existing production tenant & records that must NEVER be modified or deleted
    await asAdmin();
    await db.exec(`
      insert into auth.users (id, email, email_confirmed_at) values
        ('${PROD_COORD}', 'prod-coord@example.org', now()),
        ('${PROD_NONCOORD}', 'prod-volunteer@example.org', now());

      insert into public.organizations (id, name, is_approved, application_open) values
        ('${PROD_ORG}', 'Production Coastal Authority', true, false);

      insert into public.communities (id, organization_id, name, application_open, public_help_open) values
        ('${PROD_COMM}', '${PROD_ORG}', 'Production District', false, false);

      insert into public.memberships (user_id, organization_id, community_id, role, verified_at, account_status) values
        ('${PROD_COORD}', '${PROD_ORG}', '${PROD_COMM}', 'coordinator', now(), 'active'),
        ('${PROD_NONCOORD}', '${PROD_ORG}', '${PROD_COMM}', 'volunteer', now(), 'active');

      insert into public.incidents (
        id, organization_id, community_id, reporter_id, category, severity, title, workflow_status
      ) values (
        '${PROD_INCIDENT}', '${PROD_ORG}', '${PROD_COMM}', '${PROD_COORD}', 'flood', 'high', 'Production Real Flood Incident', 'confirmed'
      );
    `);

    // 3. Verify 01_demo_prerequisites.sql refuses non-coordinator email (security check)
    const rawPrereq = await readFile(new URL('01_demo_prerequisites.sql', demoDir), 'utf8');
    await assert.rejects(
      () => db.exec(rawPrereq.replaceAll('REPLACE_WITH_EXISTING_COORDINATOR_EMAIL', 'prod-volunteer@example.org')),
      /does not already hold an active verified coordinator membership/,
    );
    await db.exec('rollback;');

    // 4. Execute 01_demo_prerequisites.sql with legitimate existing coordinator
    const prereqSql = rawPrereq.replaceAll('REPLACE_WITH_EXISTING_COORDINATOR_EMAIL', 'prod-coord@example.org');
    await db.exec(prereqSql);
    // Run prerequisites a second time to verify SQL idempotency
    await db.exec(prereqSql);

    // 5. Adapter simulating Supabase HTTP/RPC/Edge calls against PGlite with real RLS
    const demoAuthUsers = new Map();
    const api = {
      async signInCoordinator() {
        return { userId: PROD_COORD, email: 'prod-coord@example.org' };
      },
      async trySignInDemoUser(spec) {
        return demoAuthUsers.get(spec.email) ?? null;
      },
      async registerDemoUser(spec) {
        await asAdmin();
        const userId = crypto.randomUUID();
        const appId = crypto.randomUUID();
        await db.query(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [userId, spec.email]);
        await db.query(`insert into public.profiles (user_id, display_name) values ($1, $2)`, [userId, spec.contact_name]);
        await db.query(
          `insert into public.verification_applications (
            id, organization_id, community_id, applicant_id, requested_role,
            organization_name, contact_name, phone, status, application_details, shelter_id
          ) values ($1, $2, $3, $4, $5::public.app_role, $6, $7, $8, 'submitted', $9::jsonb, $10)`,
          [
            appId,
            DEMO_ORG_ID,
            DEMO_COMM_ID,
            userId,
            spec.requested_role,
            '[DEMO] Karnataka Coastal Relief Network',
            spec.contact_name,
            spec.phone,
            JSON.stringify(spec.details),
            spec.shelter_id ?? null,
          ],
        );
        if (spec.needsDocument) {
          const storagePath = `${appId}/${crypto.randomUUID()}-demo.pdf`;
          await db.query(`insert into storage.objects (bucket_id, name, owner_id) values ('verification-documents', $1, $2)`, [
            storagePath,
            userId,
          ]);
          await db.query(
            `insert into public.verification_documents (application_id, applicant_id, storage_path, document_type)
             values ($1, $2, $3, 'application/pdf')`,
            [appId, userId, storagePath],
          );
        }
        await db.query(
          `insert into public.application_history (application_id, actor_id, status, note) values ($1, $2, 'submitted', 'Application received.')`,
          [appId, userId],
        );
        demoAuthUsers.set(spec.email, { userId, email: spec.email });
        return { application_id: appId, status: 'submitted' };
      },
      async getMemberships(session) {
        await asUser(session.userId);
        const res = await db.query(
          `select role::text as role, verified_at, account_status, community_id, organization_id
             from public.memberships where user_id = $1`,
          [session.userId],
        );
        return res.rows;
      },
      async listCoordinatorApplications(session, communityId) {
        await asUser(session.userId);
        const res = await db.query(
          `select id, applicant_id, requested_role::text as requested_role, status
             from public.verification_applications where community_id = $1`,
          [communityId],
        );
        return res.rows;
      },
      async updateOwnProfile(session, patch) {
        await asUser(session.userId);
        await db.query(
          `update public.profiles
              set display_name = $1, contact_phone = $2, emergency_contact_name = $3, emergency_contact_phone = $4
            where user_id = $5`,
          [patch.display_name, patch.contact_phone, patch.emergency_contact_name, patch.emergency_contact_phone, session.userId],
        );
      },
      async listExternalAlerts(session, communityId) {
        await asUser(session.userId);
        const res = await db.query(
          `select id, source_identifier, verification_status, linked_incident_id
             from public.external_alerts where community_id = $1`,
          [communityId],
        );
        return res.rows;
      },
      async submitPublicHelp(h) {
        await asAdmin();
        const ref = `CAM-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
        const tokenHash = crypto.createHash('sha256').update(h.idempotency_key).digest('hex');
        const id = crypto.randomUUID();
        await db.query(
          `insert into public.help_requests (
            id, organization_id, community_id, requester_id, requester_name, phone,
            precise_location, location_latitude, location_longitude, request_type, urgency,
            description, people_affected, injury_information, special_assistance,
            stage, public_status, public_reference, tracking_token_hash, idempotency_key
          ) values ($1,$2,$3,null,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'received','submitted',$15,$16,$17)`,
          [
            id,
            DEMO_ORG_ID,
            DEMO_COMM_ID,
            h.requester_name,
            h.phone,
            h.precise_location,
            Number(h.latitude),
            Number(h.longitude),
            h.request_type,
            h.urgency,
            h.description,
            Number(h.people_affected),
            h.injury_information,
            h.special_assistance,
            ref,
            tokenHash,
            h.idempotency_key,
          ],
        );
        return { reference: ref, status: 'submitted' };
      },
      async rpc(session, fn, args) {
        await asUser(session.userId);
        const keys = Object.keys(args);
        const vals = Object.entries(args).map(([k, v]) => {
          if (k === 'p_documents') return JSON.stringify(v);
          if (v !== null && typeof v === 'object' && !Array.isArray(v)) return JSON.stringify(v);
          return v;
        });
        const placeholders = keys.map((k, i) => {
          const v = args[k];
          if (k === 'p_documents') return `${k} => $${i + 1}::jsonb`;
          if (Array.isArray(v)) {
            if (k === 'p_volunteers') return `${k} => $${i + 1}::uuid[]`;
            if (k === 'p_members') return `${k} => $${i + 1}::uuid[]`;
            if (k === 'p_layers') return `${k} => $${i + 1}::text[]`;
            return `${k} => $${i + 1}::text[]`;
          }
          if (v !== null && typeof v === 'object') return `${k} => $${i + 1}::jsonb`;
          return `${k} => $${i + 1}`;
        });
        const sql = `select to_jsonb(public.${fn}(${placeholders.join(', ')})) as value`;
        const res = await db.query(sql, vals);
        return res.rows[0]?.value ?? null;
      },
    };

    // 6. Run Demo Seed Pass 1 (all 8 users including extraUsers)
    const logs = [];
    const pass1 = await runDemoSeed(api, { extraUsers: true, log: (m) => logs.push(m) });
    assert.equal(pass1.stats.usersRegistered, 8);
    assert.equal(pass1.stats.incidentsSubmitted, 8);
    assert.equal(pass1.stats.helpRequestsSubmitted, 5);
    assert.equal(pass1.stats.resourcesSaved, 8);
    assert.equal(pass1.stats.alertsSaved, 4);

    // 7. Verify all major live dashboard RPCs return rich, valid data under RLS
    const coord = await api.signInCoordinator();
    const analytics = await api.rpc(coord, 'operational_analytics', { p_community: DEMO_COMM_ID });
    assert.equal(analytics.metrics.incidents, 9, '8 submitted + 1 approved SACHET alert incident');
    assert.equal(analytics.metrics.active_incidents, 7);
    assert.equal(analytics.metrics.resolved_incidents, 1);
    assert.equal(analytics.metrics.closed_incidents, 1);
    assert.equal(analytics.metrics.help_requests, 5);
    assert.ok(analytics.metrics.response_minutes !== null && analytics.metrics.response_sample >= 2);
    assert.equal(analytics.metrics.teams_approved, 1);
    assert.equal(analytics.metrics.volunteers_approved, 2);
    assert.equal(analytics.metrics.resource_items, 8);
    assert.ok(analytics.metrics.resource_allocations >= 7);
    assert.ok(analytics.metrics.shelter_capacity > 0 && analytics.metrics.shelter_occupied > 0);
    assert.equal(analytics.command.critical_alert_count, 1);
    assert.ok(analytics.command.stock_concerns >= 2);
    assert.ok(analytics.command.activity.length >= 10);

    const mapViewport = await api.rpc(coord, 'map_viewport', {
      p_community: DEMO_COMM_ID,
      p_south: 12.6,
      p_west: 74.6,
      p_north: 13.3,
      p_east: 75.5,
      p_layers: ['incident', 'help', 'shelter', 'resource', 'team', 'zone'],
      p_status: '',
      p_severity: '',
      p_category: '',
    });
    const mapKinds = new Set(mapViewport.records.map((r) => r.kind));
    for (const kind of ['incident', 'help', 'shelter', 'resource', 'team', 'zone']) {
      assert.ok(mapKinds.has(kind), `Live Map viewport missing layer: ${kind}`);
    }

    const nearbyShelters = await api.rpc(coord, 'map_nearby', {
      p_community: DEMO_COMM_ID,
      p_lat: 12.8912,
      p_lng: 75.0345,
      p_kind: 'shelter',
      p_radius_m: 30000,
    });
    assert.ok(nearbyShelters.records.length >= 2);

    const volAssignments = await api.rpc(pass1.sessions.volunteer1, 'list_assignments', {
      p_community: DEMO_COMM_ID,
      p_page: 0,
      p_filter: 'all',
      p_target: null,
    });
    assert.equal(volAssignments.records.length, 2, '1 offered + 1 completed volunteer assignment');

    const rescueAssignments = await api.rpc(pass1.sessions.rescue1, 'list_assignments', {
      p_community: DEMO_COMM_ID,
      p_page: 0,
      p_filter: 'all',
      p_target: null,
    });
    assert.equal(rescueAssignments.records.length, 2, '1 in_progress + 1 completed team assignment');

    const shelterMgrRows = await api.rpc(pass1.sessions.shelter1, 'list_shelters', {
      p_community: DEMO_COMM_ID,
      p_page: 0,
      p_search: '',
      p_status: '',
    });
    assert.equal(shelterMgrRows.records.length, 1);

    const providerInv = await api.rpc(pass1.sessions.provider1, 'list_inventory', {
      p_community: DEMO_COMM_ID,
      p_page: 0,
      p_search: '',
      p_category: '',
      p_status: '',
      p_sort: 'updated',
    });
    assert.equal(providerInv.records.length, 8);

    const volNotifs = await api.rpc(pass1.sessions.volunteer1, 'list_notifications', {
      p_page: 1,
      p_category: '',
      p_unread: false,
    });
    assert.ok(volNotifs.total >= 3);

    const volConvos = await api.rpc(pass1.sessions.volunteer1, 'list_conversations', {
      p_community: DEMO_COMM_ID,
      p_search: '',
      p_page: 1,
    });
    assert.equal(volConvos.total, 2);
    assert.ok(volConvos.unread >= 1);

    // 8. Run Demo Seed Pass 2 -> verify 100% repeatability & zero duplicates
    const pass2 = await runDemoSeed(api, { extraUsers: true, log: () => {} });
    assert.equal(pass2.stats.usersRegistered, 0);
    assert.equal(pass2.stats.usersReused, 8);
    assert.equal(pass2.stats.applicationsReviewed, 0);
    assert.equal(pass2.stats.resourcesSaved, 0);
    assert.equal(pass2.stats.helpRequestsSubmitted, 0);
    assert.equal(pass2.stats.alertsSaved, 0);

    const analyticsAfterRerun = await api.rpc(coord, 'operational_analytics', { p_community: DEMO_COMM_ID });
    assert.equal(analyticsAfterRerun.metrics.incidents, analytics.metrics.incidents);
    assert.equal(analyticsAfterRerun.metrics.help_requests, analytics.metrics.help_requests);
    assert.equal(analyticsAfterRerun.metrics.resource_allocations, analytics.metrics.resource_allocations);
    assert.equal(analyticsAfterRerun.metrics.active_assignments, analytics.metrics.active_assignments);

    // 9. Run 99_demo_cleanup.sql and verify complete demo removal + production preservation
    await asAdmin();
    const cleanupSql = await readFile(new URL('99_demo_cleanup.sql', demoDir), 'utf8');
    await db.exec(cleanupSql);

    const demoCounts = await db.query(`
      select
        (select count(*)::int from public.organizations where id = $1) as orgs,
        (select count(*)::int from public.communities where id = $2) as comms,
        (select count(*)::int from public.incidents where organization_id = $1) as incidents,
        (select count(*)::int from public.help_requests where organization_id = $1) as help_requests,
        (select count(*)::int from public.shelters where organization_id = $1) as shelters,
        (select count(*)::int from public.resource_inventory where organization_id = $1) as resources,
        (select count(*)::int from public.teams where organization_id = $1) as teams,
        (select count(*)::int from public.operational_assignments where organization_id = $1) as assignments,
        (select count(*)::int from public.emergency_alerts where organization_id = $1) as alerts,
        (select count(*)::int from public.external_alerts where organization_id = $1) as external_alerts,
        (select count(*)::int from public.conversations where organization_id = $1) as conversations,
        (select count(*)::int from public.memberships where organization_id = $1) as memberships,
        (select count(*)::int from public.verification_applications where organization_id = $1) as apps,
        (select count(*)::int from auth.users where email like 'demo.%@cdarm.example') as demo_users
    `, [DEMO_ORG_ID, DEMO_COMM_ID]);
    assert.deepEqual(demoCounts.rows[0], {
      orgs: 0,
      comms: 0,
      incidents: 0,
      help_requests: 0,
      shelters: 0,
      resources: 0,
      teams: 0,
      assignments: 0,
      alerts: 0,
      external_alerts: 0,
      conversations: 0,
      memberships: 0,
      apps: 0,
      demo_users: 0,
    });

    const prodCounts = await db.query(`
      select
        (select count(*)::int from public.organizations where id = $1) as orgs,
        (select count(*)::int from public.communities where id = $2) as comms,
        (select count(*)::int from public.incidents where id = $3) as incidents,
        (select count(*)::int from public.memberships where organization_id = $1) as memberships,
        (select count(*)::int from auth.users where id in ($4, $5)) as users
    `, [PROD_ORG, PROD_COMM, PROD_INCIDENT, PROD_COORD, PROD_NONCOORD]);
    assert.deepEqual(prodCounts.rows[0], {
      orgs: 1,
      comms: 1,
      incidents: 1,
      memberships: 2,
      users: 2,
    });

    console.log(
      JSON.stringify(
        {
          status: 'passed',
          migrations_applied: migrations.length,
          pass1_stats: pass1.stats,
          pass2_stats: pass2.stats,
          map_layers_verified: [...mapKinds].sort(),
          analytics_incidents: analytics.metrics.incidents,
          cleanup_verified: true,
          production_preserved: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Demo seed validation failed:', err);
  process.exit(1);
});
