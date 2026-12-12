// Live non-destructive Supabase integration tests against the configured hosted backend.
// Verifies unauthenticated/forged RLS, storage, Auth, Edge Function, and RPC boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readLocalEnv() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const env = {};
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return env;
}

const env = readLocalEnv();
const URL_BASE = (process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';
assert.ok(URL_BASE && ANON_KEY, 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set in .env.local');

const anonHeaders = { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' };
const ZERO = '00000000-0000-0000-0000-000000000000';
const QA_ORG = '0244d78f-15fd-4b7f-bc57-9abee08a95ad';
const QA_COMM = '3dd4ce80-019f-4103-9f63-b082481c3f6a';

test('live REST RLS denies anonymous reads and role escalation on protected tables', async () => {
  for (const table of [
    'organizations', 'communities', 'profiles', 'memberships', 'verification_applications',
    'verification_documents', 'incidents', 'help_requests', 'shelters', 'resource_inventory',
    'operational_assignments', 'emergency_alerts', 'user_notifications', 'operational_messages',
    'conversations', 'audit_log',
  ]) {
    const res = await fetch(`${URL_BASE}/rest/v1/${table}?select=*`, { headers: anonHeaders });
    assert.equal(res.status, 401, `${table} should return 401 to anon`);
  }
  const patchMem = await fetch(`${URL_BASE}/rest/v1/memberships?id=eq.${ZERO}`, {
    method: 'PATCH', headers: anonHeaders, body: JSON.stringify({ role: 'coordinator' }),
  });
  assert.equal(patchMem.status, 401);

  const forged = await fetch(`${URL_BASE}/rest/v1/memberships?select=role`, {
    headers: { apikey: ANON_KEY, Authorization: 'Bearer forged.jwt.token' },
  });
  assert.equal(forged.status, 401);
});

test('live RPC security denies anonymous calls to privileged coordinator and assignment RPCs', async () => {
  const rpcChecks = [
    ['review_account_application', { p_application: ZERO, p_decision: 'approved', p_note: 'qa', p_assigned_responsibilities: [] }],
    ['bootstrap_initial_coordinator', { p_user: ZERO, p_organization: QA_ORG, p_community: QA_COMM }],
    ['create_assignment', { p_id: ZERO, p_kind: 'incident', p_target: ZERO, p_team: ZERO, p_volunteer: null, p_priority: 'high', p_instructions: 'Integration probe' }],
    ['update_assignment', { p_id: ZERO, p_version: 1, p_status: 'accepted', p_note: 'ok', p_priority: null, p_instructions: null }],
    ['list_response_matrix', { p_community: QA_COMM, p_page: 0, p_search: '', p_priority: '', p_status: '', p_kind: '' }],
    ['operational_analytics', { p_community: QA_COMM }],
    ['save_emergency_alert', { p_id: ZERO, p_community: QA_COMM, p_version: null, p_data: {} }],
  ];
  for (const [fn, payload] of rpcChecks) {
    const res = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: anonHeaders, body: JSON.stringify(payload),
    });
    assert.equal(res.status, 401, `${fn} should return 401 to anon`);
  }
});

test('live Auth and public registration options return expected hosted responses', async () => {
  const optsRes = await fetch(`${URL_BASE}/rest/v1/rpc/list_registration_options`, {
    method: 'POST', headers: anonHeaders, body: '{}',
  });
  assert.equal(optsRes.status, 200);
  const opts = await optsRes.json();
  assert.ok(Array.isArray(opts.scopes) && opts.scopes.length >= 1);
  assert.ok(Array.isArray(opts.teams) && Array.isArray(opts.shelters));

  const badLogin = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'qa-nonexistent@example.invalid', password: 'wrong-password-123' }),
  });
  assert.equal(badLogin.status, 400);
});

test('live Storage buckets remain private to anonymous callers', async () => {
  const bucketsRes = await fetch(`${URL_BASE}/storage/v1/bucket`, { headers: anonHeaders });
  assert.equal(bucketsRes.status, 200);
  assert.deepEqual(await bucketsRes.json(), []);

  for (const bucket of ['verification-documents', 'help-request-photos', 'incident-attachments']) {
    const pub = await fetch(`${URL_BASE}/storage/v1/object/public/${bucket}/probe.pdf`, { headers: anonHeaders });
    assert.equal(pub.status, 400, `${bucket} should not resolve on public object URL`);
  }
});

test('live public-help enforces phone validation and tracking privacy', async () => {
  const originHeaders = { apikey: ANON_KEY, Origin: 'http://localhost:5173' };
  const form = new FormData();
  form.set('idempotency_key', '33333333-3333-4333-8333-333333333333');
  form.set('tracking_secret', 'C'.repeat(43));
  form.set('organization_id', QA_ORG);
  form.set('community_id', QA_COMM);
  form.set('requester_name', 'QA Integration');
  form.set('phone', '');
  form.set('precise_location', '123 Integration Rd');
  form.set('request_type', 'medical');
  form.set('description', 'Integration test missing phone number.');
  form.set('urgency', 'high');
  form.set('people_affected', '1');

  const missingPhone = await fetch(`${URL_BASE}/functions/v1/public-help`, {
    method: 'POST', headers: originHeaders, body: form,
  });
  assert.equal(missingPhone.status, 400);

  const badTrack = await fetch(`${URL_BASE}/functions/v1/public-help`, {
    method: 'POST',
    headers: { ...originHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference: 'CAM-85MNLV3DUKPR', tracking_secret: 'Z'.repeat(43) }),
  });
  assert.equal(badTrack.status, 404);
});
