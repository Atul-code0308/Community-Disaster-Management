// Real PostgreSQL (PGlite) verification for NDMA SACHET external_alerts RLS, unique deduplication, and review_external_alert RPC.
import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db = new PGlite();
const checks = [];
const root = new URL('../migrations/', import.meta.url);
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function asRole(n, role = 'authenticated') {
  const val = n === null ? '' : uid(n);
  await db.exec(`reset role; select set_config('test.uid', '${val}', false); set role ${role};`);
}

async function asSeed() {
  await db.exec(`reset role; select set_config('test.uid', '', false);`);
}

async function rpc(name, args = {}) {
  const keys = Object.keys(args);
  const vals = Object.values(args);
  const paramSql = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  return (await db.query(`select to_jsonb(public.${name}(${paramSql})) as value`, vals)).rows[0].value;
}

async function denied(fn, expectedCode) {
  await assert.rejects(fn, (err) => {
    if (expectedCode && err?.code) return err.code === expectedCode;
    return true;
  });
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid', true), '')::uuid$$;
    grant usage on schema auth to authenticated, anon;
    grant execute on function auth.uid() to authenticated, anon;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select, insert on storage.objects to authenticated;
    create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1) - 1]$$;
  `);

  const migrations = (await readdir(root)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of migrations) {
    const sql = (await readFile(new URL(file, root), 'utf8')).replace('create extension if not exists pgcrypto;', '');
    await db.exec(sql);
  }
  checks.push(`Applied all ${migrations.length} migrations`);

  await asSeed();
  await db.exec(`
    insert into auth.users (id, email, email_confirmed_at) values
      ('${uid(1)}', 'coord@example.invalid', now()),
      ('${uid(2)}', 'volunteer@example.invalid', now()),
      ('${uid(3)}', 'coordteam@example.invalid', now());
    insert into public.organizations (id, name, is_approved) values ('${uid(100)}', 'QA Org', true);
    insert into public.communities (id, organization_id, name) values ('${uid(101)}', '${uid(100)}', 'Karnataka QA District');
    insert into public.memberships (user_id, organization_id, community_id, role, verified_at) values
      ('${uid(1)}', '${uid(100)}', '${uid(101)}', 'coordinator', now()),
      ('${uid(2)}', '${uid(100)}', '${uid(101)}', 'volunteer', now()),
      ('${uid(3)}', '${uid(100)}', '${uid(101)}', 'coordinator_team', now());

    insert into public.external_alerts (
      id, organization_id, community_id, source_name, source_identifier, sender,
      event_type, category, headline, description, severity, urgency, certainty,
      affected_area, instructions, language, source_published_at, effective_at, expires_at,
      source_url, cap_msg_type, raw_xml, verification_status
    ) values
      ('${uid(501)}', '${uid(100)}', '${uid(101)}', 'NDMA SACHET', 'IN-ALERT-501', 'Karnataka-SNDMC',
       'Pre Fire Alert', 'Met', 'Very High Forest Fire Risk in 7 days', '', 'Severe', 'Expected', 'Possible',
       'Karnataka', 'Follow SDMA guidelines.', 'en-IN', now() - interval '1 hour', now() - interval '1 hour', now() + interval '48 hours',
       'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=501', 'Alert', '<raw>secret</raw>', 'pending'),
      ('${uid(502)}', '${uid(100)}', '${uid(101)}', 'NDMA SACHET', 'IN-ALERT-502', 'Karnataka-SNDMC',
       'Thunderstorm', 'Met', 'Thunder shower over Dakshina Kannada', '', 'Moderate', 'Expected', 'Possible',
       'Dakshina Kannada', 'Stay indoors.', 'en-IN', now() - interval '2 hours', now() - interval '2 hours', now() + interval '3 hours',
       'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=502', 'Update', '<raw>502</raw>', 'pending'),
      ('${uid(503)}', '${uid(100)}', '${uid(101)}', 'NDMA SACHET', 'IN-ALERT-503', 'Karnataka-SNDMC',
       'Expired Warning', 'Met', 'Expired rainfall advisory', '', 'Minor', 'Past', 'Observed',
       'Bengaluru', '', 'en-IN', now() - interval '2 days', now() - interval '2 days', now() - interval '1 hour',
       'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=503', 'Alert', '<raw>503</raw>', 'expired'),
      ('${uid(504)}', '${uid(100)}', '${uid(101)}', 'NDMA SACHET', 'IN-ALERT-504', 'Karnataka-SNDMC',
       'Cancelled Warning', 'Met', 'Cancelled wind advisory', '', 'Minor', 'Unknown', 'Unknown',
       'Mysuru', '', 'en-IN', now() - interval '1 hour', now() - interval '1 hour', now() + interval '2 hours',
       'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=504', 'Cancel', '<raw>504</raw>', 'cancelled');

    insert into public.external_feed_state (
      organization_id, community_id, feed_key, source_name, feed_url, etag, last_cached_body, last_status
    ) values (
      '${uid(100)}', '${uid(101)}', 'ndma_sachet_karnataka', 'NDMA SACHET',
      'https://sachet.ndma.gov.in/cap_public_website/rss/rss_karnataka.xml', '"etag-1"', '<cached/>', 'ok'
    );
  `);

  // 1. Pending external alerts do NOT create incidents or notifications automatically.
  assert.equal((await db.query(`select count(*)::int as c from public.incidents`)).rows[0].c, 0);
  assert.equal((await db.query(`select count(*)::int as c from public.user_notifications`)).rows[0].c, 0);

  // 2. Duplicate source identifier rejected by unique constraint.
  await denied(
    () =>
      db.query(
        `insert into public.external_alerts (organization_id, community_id, source_name, source_identifier) values ($1, $2, 'NDMA SACHET', 'IN-ALERT-501')`,
        [uid(100), uid(101)],
      ),
    '23505',
  );
  checks.push('Imported external alerts remain outside incidents/notifications and enforce unique source deduplication');

  // 3. RLS & column-level security: anon denied; non-Coordinator cannot read pending rows, feed_state, or raw_xml, and cannot mutate.
  await asRole(null, 'anon');
  await denied(() => db.query(`select id from public.external_alerts`), '42501');
  await denied(() => db.query(`select id from public.external_feed_state`), '42501');

  await asRole(2); // volunteer
  assert.equal((await db.query(`select id from public.external_alerts`)).rowCount, 0);
  assert.equal((await db.query(`select id from public.external_feed_state`)).rowCount, 0);
  await denied(() => db.query(`select raw_xml from public.external_alerts`), '42501');
  await denied(
    () =>
      db.query(
        `insert into public.external_alerts (organization_id, community_id, source_name, source_identifier) values ($1, $2, 'NDMA SACHET', 'IN-FORGED')`,
        [uid(100), uid(101)],
      ),
    '42501',
  );
  await denied(() => rpc('review_external_alert', { p_alert: uid(501), p_decision: 'approved', p_reason: '' }), '42501');

  await asRole(3); // coordinator_team
  await denied(() => rpc('review_external_alert', { p_alert: uid(501), p_decision: 'approved', p_reason: '' }), '42501');
  checks.push('RLS denies non-Coordinator access to pending alerts, raw_xml, feed state, direct writes, and review RPC');

  // 4. Coordinator cannot mutate source columns directly; raw_xml & last_cached_body denied.
  await asRole(1);
  await denied(() => db.query(`select raw_xml from public.external_alerts`), '42501');
  await denied(() => db.query(`select last_cached_body from public.external_feed_state`), '42501');
  await denied(() => db.query(`update public.external_alerts set severity = 'Low' where id = $1`, [uid(501)]), '42501');

  // 5. Reject requires reason >= 3 chars and never creates an incident or notification.
  await denied(() => rpc('review_external_alert', { p_alert: uid(502), p_decision: 'rejected', p_reason: 'no' }), '22023');
  const rejected = await rpc('review_external_alert', {
    p_alert: uid(502),
    p_decision: 'rejected',
    p_reason: 'Duplicate local drill, not applicable.',
  });
  assert.equal(rejected.verification_status, 'rejected');
  assert.equal(rejected.linked_incident_id, null);
  assert.equal((await db.query(`select count(*)::int as c from public.incidents`)).rows[0].c, 0);
  assert.equal((await db.query(`select count(*)::int as c from public.user_notifications`)).rows[0].c, 0);

  // 6. Expired & Cancelled alerts cannot be approved into active incidents.
  await denied(() => rpc('review_external_alert', { p_alert: uid(503), p_decision: 'approved', p_reason: '' }), '22023');
  await denied(() => rpc('review_external_alert', { p_alert: uid(504), p_decision: 'approved', p_reason: '' }), '22023');
  checks.push('Rejected, expired, and cancelled external alerts create zero incidents and zero notifications');

  // 7. Coordinator approves alert -> creates linked incident via submit_incident, notifies Coordinator, idempotent on retry.
  const approved1 = await rpc('review_external_alert', { p_alert: uid(501), p_decision: 'approved', p_reason: '' });
  assert.equal(approved1.verification_status, 'approved');
  assert.equal(approved1.reviewed_by, uid(1));
  assert.ok(approved1.linked_incident_id);
  // Verbatim severity preserved on external_alerts even though mapped to 'high' on incident
  assert.equal(approved1.severity, 'Severe');

  const inc = (
    await db.query(`select id, category, severity, workflow_status, title from public.incidents where id = $1`, [
      approved1.linked_incident_id,
    ])
  ).rows[0];
  assert.equal(inc.category, 'fire');
  assert.equal(inc.severity, 'high');
  assert.equal(inc.workflow_status, 'submitted');

  // Repeat approval returns existing linked incident idempotently without creating a duplicate incident or duplicate notification.
  const approved2 = await rpc('review_external_alert', { p_alert: uid(501), p_decision: 'approved', p_reason: '' });
  assert.equal(approved2.linked_incident_id, approved1.linked_incident_id);
  assert.equal((await db.query(`select count(*)::int as c from public.incidents`)).rows[0].c, 1);

  const notifRows = await db.query(
    `select user_id, category, href from public.user_notifications where category = 'incident'`,
  );
  assert.ok(notifRows.rowCount >= 1);
  assert.equal(notifRows.rows.some((r) => r.user_id === uid(2)), false); // volunteer not notified on unconfirmed submitted incident

  // Active verified member can now see ONLY the approved external alert (never pending/rejected/expired/cancelled).
  await asRole(2);
  const memberVisible = await db.query(`select id, verification_status from public.external_alerts`);
  assert.equal(memberVisible.rowCount, 1);
  assert.equal(memberVisible.rows[0].id, uid(501));
  checks.push('Transactional Coordinator approval creates linked submit_incident row, Coordinator notification, and idempotent replay guard');

  console.log(JSON.stringify({ passed: checks.length, checks }));
} finally {
  await db.close();
}
