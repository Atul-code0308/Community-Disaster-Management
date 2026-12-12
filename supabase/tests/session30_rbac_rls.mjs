// Disposable PostgreSQL (PGlite) verification of Session 30 RBAC, approval, suspension, privacy, and eligibility SQL rules.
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

async function asService() {
  await db.exec(`reset role; select set_config('test.uid', '', false); set role service_role;`);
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

async function rpcVoid(name, args = {}) {
  const keys = Object.keys(args);
  const vals = Object.values(args);
  const paramSql = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  await db.query(`select public.${name}(${paramSql})`, vals);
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
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz
    );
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
  assert.ok(migrations.length >= 18);
  checks.push(`Applied all ${migrations.length} migrations`);

  // Seed Org A / Community A + an isolated Org B / Community B to prove SQL tenant isolation remains intact
  // Users:
  // 1: coordinator, 2: coordinator_team, 3: rescue_team, 4: volunteer,
  // 5: shelter_manager, 6: resource_provider, 7: team_member,
  // 8: rejected applicant, 9: unconfirmed Auth user, 10: unverified volunteer, 11: Org B coordinator
  await db.exec(`
    insert into auth.users (id, email, email_confirmed_at)
    select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
           'qa' || n || '@example.invalid',
           case when n = 9 then null else now() end
    from generate_series(1, 11) as n;

    insert into public.organizations (id, name, is_approved, application_open) values
      ('${uid(100)}', 'QA-SESSION30 Relief Org', true, true),
      ('${uid(200)}', 'QA Isolated Org B', true, true);

    insert into public.communities (id, organization_id, name, application_open) values
      ('${uid(101)}', '${uid(100)}', 'QA-SESSION30 District', true),
      ('${uid(201)}', '${uid(200)}', 'QA Isolated Community B', true);

    insert into public.shelters (id, organization_id, community_id, name, address, capacity, is_approved) values
      ('${uid(300)}', '${uid(100)}', '${uid(101)}', 'QA Shelter 1', '100 QA Way', 50, true);

    insert into public.teams (id, organization_id, community_id, name, accepting_members) values
      ('${uid(301)}', '${uid(100)}', '${uid(101)}', 'QA Field Squad', true);
  `);

  // 1. Bootstrap requires confirmed email & rejects replay
  await asService();
  await denied(() => rpc('bootstrap_initial_coordinator', { p_user: uid(9), p_organization: uid(100), p_community: uid(101) }));
  const bootId = await rpc('bootstrap_initial_coordinator', { p_user: uid(1), p_organization: uid(100), p_community: uid(101) });
  assert.ok(bootId);
  await denied(() => rpc('bootstrap_initial_coordinator', { p_user: uid(2), p_organization: uid(100), p_community: uid(101) }));
  await asRole(2);
  await denied(() => rpc('bootstrap_initial_coordinator', { p_user: uid(2), p_organization: uid(100), p_community: uid(101) }), '42501');
  checks.push('bootstrap_initial_coordinator confirmed check, single-bootstrap lock, and non-service_role denial verified');

  // 2. Seed verification applications for all 6 non-coordinator roles + rejected + rogue coordinator request
  await asSeed();
  await db.exec(`
    insert into public.verification_applications (id, organization_id, community_id, applicant_id, requested_role, organization_name, contact_name, phone, status, shelter_id, application_details) values
      ('${uid(402)}', '${uid(100)}', '${uid(101)}', '${uid(2)}', 'coordinator_team', 'QA-SESSION30 Relief Org', 'QA Coord Team', '5550102', 'submitted', null, '{"responsibilities":["manage_alerts"],"responsibilities_text":"Alert updates"}'),
      ('${uid(403)}', '${uid(100)}', '${uid(101)}', '${uid(3)}', 'rescue_team', 'QA-SESSION30 Relief Org', 'QA Rescue Lead', '5550103', 'submitted', null, '{"team_name":"QA Alpha Rescue","capabilities":["Swiftwater"],"operating_area":"Sector 1"}'),
      ('${uid(404)}', '${uid(100)}', '${uid(101)}', '${uid(4)}', 'volunteer', 'QA-SESSION30 Relief Org', 'QA Volunteer', '5550104', 'submitted', null, '{"skills":["First aid"],"availability":"Weekends","service_area":"District A"}'),
      ('${uid(405)}', '${uid(100)}', '${uid(101)}', '${uid(5)}', 'shelter_manager', 'QA-SESSION30 Relief Org', 'QA Shelter Mgr', '5550105', 'submitted', '${uid(300)}', '{}'),
      ('${uid(406)}', '${uid(100)}', '${uid(101)}', '${uid(6)}', 'resource_provider', 'QA-SESSION30 Relief Org', 'QA Provider', '5550106', 'submitted', null, '{"resource_types":["Water"]}'),
      ('${uid(407)}', '${uid(100)}', '${uid(101)}', '${uid(7)}', 'team_member', 'QA-SESSION30 Relief Org', 'QA Member', '5550107', 'submitted', null, '{"team_id":"${uid(301)}"}'),
      ('${uid(408)}', '${uid(100)}', '${uid(101)}', '${uid(8)}', 'volunteer', 'QA-SESSION30 Relief Org', 'QA Rejected', '5550108', 'submitted', null, '{"skills":["Support"]}'),
      ('${uid(409)}', '${uid(100)}', '${uid(101)}', '${uid(1)}', 'volunteer', 'QA-SESSION30 Relief Org', 'QA Self', '5550101', 'submitted', null, '{}');
  `);

  // Coordinator role cannot even be inserted into verification_applications (schema constraint)
  await denied(() => db.query(`insert into public.verification_applications (id, organization_id, community_id, applicant_id, requested_role, organization_name, contact_name, phone) values ($1, $2, $3, $4, 'coordinator', 'QA-SESSION30 Relief Org', 'QA Rogue Coord', '5550110')`, [uid(410), uid(100), uid(101), uid(10)]), '23514');

  // Coordinator cannot self-approve, cannot grant unrequested coordinator_team responsibility
  await asRole(1);
  await denied(() => rpcVoid('review_account_application', { p_application: uid(409), p_decision: 'approved', p_note: 'Self' }), '42501');
  await denied(() => rpcVoid('review_account_application', { p_application: uid(402), p_decision: 'approved', p_note: 'Overreach', p_assigned_responsibilities: ['review_applications'] }));

  // Non-coordinator cannot approve any application
  await asRole(4);
  await denied(() => rpcVoid('review_account_application', { p_application: uid(404), p_decision: 'approved', p_note: 'Bypass' }), '42501');

  // Coordinator reviews & approves all 6 valid roles and rejects #8
  await asRole(1);
  await rpcVoid('review_account_application', { p_application: uid(402), p_decision: 'under_review', p_note: 'Checking', p_assigned_responsibilities: [] });
  await rpcVoid('review_account_application', { p_application: uid(402), p_decision: 'more_information_required', p_note: 'Need shift note', p_assigned_responsibilities: [] });
  await rpcVoid('review_account_application', { p_application: uid(402), p_decision: 'approved', p_note: 'Approved', p_assigned_responsibilities: ['manage_alerts'] });
  await rpcVoid('review_account_application', { p_application: uid(403), p_decision: 'approved', p_note: 'Approved rescue' });
  await rpcVoid('review_account_application', { p_application: uid(404), p_decision: 'approved', p_note: 'Approved volunteer' });
  await rpcVoid('review_account_application', { p_application: uid(405), p_decision: 'approved', p_note: 'Approved shelter' });
  await rpcVoid('review_account_application', { p_application: uid(406), p_decision: 'approved', p_note: 'Approved provider' });
  await rpcVoid('review_account_application', { p_application: uid(407), p_decision: 'approved', p_note: 'Approved member' });
  await rpcVoid('review_account_application', { p_application: uid(408), p_decision: 'rejected', p_note: 'Rejected QA' });

  const histCount = await db.query(`select count(*)::int as c from public.application_history where application_id = $1`, [uid(402)]);
  assert.equal(histCount.rows[0].c, 3);
  const rejMem = await db.query(`select count(*)::int as c from public.memberships where user_id = $1`, [uid(8)]);
  assert.equal(rejMem.rows[0].c, 0);
  checks.push('Coordinator approval workflow for all 6 non-coordinator roles, history trail, rejection, and self/coord/unrequested guards verified');

  // 3. Role escalation prevention across all non-coordinator roles
  for (const n of [2, 3, 4, 5, 6, 7]) {
    await asRole(n);
    await denied(() => db.query(`update public.memberships set role = 'coordinator' where user_id = $1 returning id`, [uid(n)]), '42501');
    await denied(() => db.query(`insert into public.memberships (user_id, organization_id, community_id, role, verified_at) values ($1, $2, $3, 'coordinator', now())`, [uid(n), uid(100), uid(101)]), '42501');
    await denied(() => db.query(`insert into public.application_history (application_id, actor_id, status) values ($1, $2, 'approved')`, [uid(404), uid(n)]), '42501');
  }
  checks.push('Role escalation via memberships UPDATE/INSERT and application_history forgery denied across all 6 non-coordinator roles');

  // 4. Emergency contact privacy (profiles)
  await asSeed();
  await db.exec(`
    insert into public.profiles (user_id, display_name, contact_phone, emergency_contact_name, emergency_contact_phone) values
      ('${uid(4)}', 'QA Volunteer', '555-1111', 'Alice Contact', '555-9991'),
      ('${uid(6)}', 'QA Provider', '555-2222', 'Bob Contact', '555-9992');
  `);
  await asRole(null, 'anon');
  await denied(() => db.query(`select user_id, contact_phone, emergency_contact_phone from public.profiles`), '42501');
  await asRole(4);
  const own4 = await db.query(`select contact_phone, emergency_contact_phone from public.profiles where user_id = $1`, [uid(4)]);
  assert.equal(own4.rowCount, 1);
  assert.equal(own4.rows[0].emergency_contact_phone, '555-9991');
  const crossRead4 = await db.query(`select * from public.profiles where user_id = $1`, [uid(6)]);
  assert.equal(crossRead4.rowCount, 0);
  const crossUpd4 = await db.query(`update public.profiles set contact_phone = '000' where user_id = $1 returning user_id`, [uid(6)]);
  assert.equal(crossUpd4.rowCount, 0);
  await asRole(6);
  const crossRead6 = await db.query(`select * from public.profiles where user_id = $1`, [uid(4)]);
  assert.equal(crossRead6.rowCount, 0);
  checks.push('Bidirectional emergency contact privacy and anonymous profiles denial verified');

  // 5. Cross-role, community-scoped, and SQL tenant isolation
  await asRole(4);
  const incId = uid(500);
  await rpc('submit_incident', {
    p_id: incId,
    p_community: uid(101),
    p_report: {
      title: 'QA Drill Incident',
      category: 'other',
      severity: 'low',
      description: 'Synthetic QA drill incident created solely for authorization testing.',
      location: 'QA Sector 1',
      reported_at: new Date().toISOString(),
      people_affected: 0,
    },
  });
  for (const n of [2, 3, 4, 5, 6, 7]) {
    await asRole(n);
    await denied(() => rpc('operational_analytics', { p_community: uid(101) }), '42501');
    await denied(() => rpc('create_assignment', { p_id: uid(600), p_kind: 'incident', p_target: incId, p_team: null, p_volunteer: uid(4), p_priority: 'low', p_instructions: 'Unauthorized offer' }), '42501');
  }
  await asSeed();
  await db.exec(`insert into public.memberships (user_id, organization_id, community_id, role, verified_at) values ('${uid(11)}', '${uid(200)}', '${uid(201)}', 'coordinator', now());`);
  await asRole(11);
  assert.equal((await db.query(`select id from public.incidents where community_id = $1`, [uid(101)])).rowCount, 0);
  await denied(() => rpc('workspace_summary', { p_community: uid(101) }), '42501');
  await asRole(1);
  await denied(() => rpc('workspace_summary', { p_community: uid(201) }), '42501');
  // Valid-schema direct insert into help_requests for an out-of-scope community (even inside own org) must fail RLS 42501, not FK/schema error
  await denied(() => db.query(
    `insert into public.help_requests (organization_id, community_id, requester_id, request_type, urgency, public_summary, description) values ($1, $2, $3, 'water', 'low', 'QA out-of-scope write', 'Valid columns out-of-scope test')`,
    [uid(100), '00000000-0000-4000-8000-000000000999', uid(1)],
  ), '42501');
  await denied(() => db.query(
    `insert into public.help_requests (organization_id, community_id, requester_id, request_type, urgency, public_summary, description) values ($1, $2, $3, 'water', 'low', 'QA cross-community write', 'Valid columns cross-community test')`,
    [uid(100), uid(201), uid(1)],
  ), '42501');
  checks.push('Cross-role Coordinator RPC denial and SQL cross-tenant isolation intact');

  // 5b. Focused responder_roster scoping comparison across roles
  await asRole(1);
  const coordRoster = await rpc('responder_roster', { p_community: uid(101) });
  assert.ok(coordRoster.teams.length >= 2 && coordRoster.volunteers.length >= 1);
  await asRole(3);
  const rescueRoster = await rpc('responder_roster', { p_community: uid(101) });
  assert.equal(rescueRoster.teams.length, 1);
  assert.equal(rescueRoster.volunteers.length, 0);
  await asRole(6);
  const providerRoster = await rpc('responder_roster', { p_community: uid(101) });
  assert.deepEqual(providerRoster, { teams: [], volunteers: [] });
  await asRole(null, 'anon');
  await denied(() => rpc('responder_roster', { p_community: uid(101) }), '42501');
  checks.push('responder_roster scoping verified: Coordinator sees full community, rescue_team sees own team, resource_provider gets 0 teams/volunteers');

  // 6. Rescue assignment eligibility & suspended on_team lockout (migration 202612090001)
  await asSeed();
  await db.exec(`
    insert into public.memberships (user_id, organization_id, community_id, role, verified_at) values ('${uid(10)}', '${uid(100)}', '${uid(101)}', 'volunteer', null);
    update public.volunteer_profiles vp set availability = 'available'
    from public.memberships m where vp.membership_id = m.id and m.user_id = '${uid(4)}';
  `);
  await asRole(1);
  const rescueTeamId = (await db.query(`select id from public.teams where leader_id = $1`, [uid(3)])).rows[0].id;
  // Unapproved rescue team rejected (pending)
  await denied(() => rpc('create_assignment', { p_id: uid(601), p_kind: 'incident', p_target: incId, p_team: rescueTeamId, p_volunteer: null, p_priority: 'low', p_instructions: 'Assign pending rescue team check' }), '22023');
  // Unverified volunteer rejected
  await denied(() => rpc('create_assignment', { p_id: uid(602), p_kind: 'incident', p_target: incId, p_team: null, p_volunteer: uid(10), p_priority: 'low', p_instructions: 'Assign unverified volunteer check' }), '22023');
  // Cross-tenant user rejected
  await denied(() => rpc('create_assignment', { p_id: uid(603), p_kind: 'incident', p_target: incId, p_team: null, p_volunteer: uid(11), p_priority: 'low', p_instructions: 'Assign foreign user check' }), '22023');

  // Positive eligible volunteer offer & assignment_history
  const assigned = await rpc('create_assignment', { p_id: uid(604), p_kind: 'incident', p_target: incId, p_team: null, p_volunteer: uid(4), p_priority: 'low', p_instructions: 'Synthetic QA eligible volunteer offer check' });
  assert.equal(assigned.id, uid(604));
  assert.equal(assigned.status, 'offered');
  await denied(() => db.query(`select status from public.assignment_history where assignment_id = $1`, [uid(604)]), '42501');
  const listed = await rpc('list_assignments', { p_community: uid(101), p_filter: 'all' });
  assert.equal(listed.records[0].id, uid(604));
  await asSeed();
  const assignHist = await db.query(`select status from public.assignment_history where assignment_id = $1`, [uid(604)]);
  assert.equal(assignHist.rows[0].status, 'offered');
  await asRole(1);
  const cancelled = await rpc('update_assignment', { p_id: uid(604), p_version: 1, p_status: 'cancelled', p_note: 'QA drill cleanup' });
  assert.equal(cancelled.status, 'cancelled');

  // Team member active vs suspended (tests 202612090001_harden_on_team_active_membership.sql)
  await asRole(3);
  await denied(() => rpcVoid('review_rescue_team', { p_team: rescueTeamId, p_status: 'approved' }), '42501');
  await asRole(1);
  await rpcVoid('review_rescue_team', { p_team: rescueTeamId, p_status: 'approved' });
  // Approved rescue team still blocked while availability='off_duty'
  await denied(() => rpc('create_assignment', { p_id: uid(606), p_kind: 'incident', p_target: incId, p_team: rescueTeamId, p_volunteer: null, p_priority: 'low', p_instructions: 'Assign off-duty rescue team check' }), '22023');
  await asRole(3);
  await rpcVoid('save_responder_profile', { p_community: uid(101), p_team: rescueTeamId, p_skills: ['Swiftwater'], p_area: 'Sector 1', p_availability: 'available' });
  await asRole(1);
  const s1 = (await db.query(`select updated_at from public.incidents where id = $1`, [incId])).rows[0];
  await rpc('manage_response', { p_kind: 'incident', p_id: incId, p_expected: s1.updated_at, p_status: 'under_review', p_priority: 'low', p_team: null, p_volunteers: [], p_shelter: null, p_note: 'Reviewing' });
  const s2 = (await db.query(`select updated_at from public.incidents where id = $1`, [incId])).rows[0];
  await rpc('manage_response', { p_kind: 'incident', p_id: incId, p_expected: s2.updated_at, p_status: 'confirmed', p_priority: 'low', p_team: null, p_volunteers: [], p_shelter: null, p_note: 'Confirmed' });
  const s3 = (await db.query(`select updated_at from public.incidents where id = $1`, [incId])).rows[0];
  await rpc('manage_response', {
    p_kind: 'incident',
    p_id: incId,
    p_expected: s3.updated_at,
    p_status: 'assigned',
    p_priority: 'low',
    p_team: rescueTeamId,
    p_volunteers: [],
    p_shelter: null,
    p_note: 'Assign QA team for on_team check',
  });
  await asSeed();
  await db.exec(`
    insert into public.team_members (team_id, user_id, organization_id, community_id) values ('${rescueTeamId}', '${uid(7)}', '${uid(100)}', '${uid(101)}');
    insert into public.incident_notes (incident_id, author_id, body) values ('${incId}', '${uid(1)}', 'Assigned note');
    insert into public.help_requests (id, organization_id, community_id, request_type, urgency, assigned_team_id) values ('${uid(700)}', '${uid(100)}', '${uid(101)}', 'water', 'medium', '${rescueTeamId}');
  `);
  await asRole(7);
  assert.equal((await db.query(`select id from public.incidents where id = $1`, [incId])).rowCount, 1);
  assert.equal((await db.query(`select id from public.help_requests where id = $1`, [uid(700)])).rowCount, 1);
  assert.equal((await db.query(`select id from public.incident_notes where incident_id = $1`, [incId])).rowCount, 1);
  assert.equal((await db.query(`select id from public.incident_assignments where incident_id = $1`, [incId])).rowCount, 1);

  await asSeed();
  await db.exec(`update public.memberships set account_status = 'suspended' where user_id = '${uid(7)}' and organization_id = '${uid(100)}';`);
  await asRole(7);
  assert.equal((await db.query(`select id from public.incidents where id = $1`, [incId])).rowCount, 0);
  assert.equal((await db.query(`select id from public.help_requests where id = $1`, [uid(700)])).rowCount, 0);
  assert.equal((await db.query(`select id from public.incident_notes where incident_id = $1`, [incId])).rowCount, 0);
  assert.equal((await db.query(`select id from public.incident_assignments where incident_id = $1`, [incId])).rowCount, 0);
  await denied(() => rpc('workspace_summary', { p_community: uid(101) }), '42501');
  await denied(() => rpc('list_assignments', { p_community: uid(101) }), '42501');
  await asRole(1);
  await asSeed();
  await db.exec(`update public.memberships set account_status = 'suspended' where user_id = '${uid(4)}' and organization_id = '${uid(100)}';`);
  await asRole(1);
  await denied(() => rpc('create_assignment', { p_id: uid(605), p_kind: 'incident', p_target: incId, p_team: null, p_volunteer: uid(4), p_priority: 'low', p_instructions: 'Assign suspended volunteer check' }), '22023');
  checks.push('Rescue assignment eligibility, assignment_history trigger, and suspended app_private.on_team lockout verified');

  console.log(JSON.stringify({ passed: checks.length, checks }));
} finally {
  await db.close();
}
