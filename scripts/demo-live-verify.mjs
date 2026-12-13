#!/usr/bin/env node
/**
 * Read-only live verification of CDARM [DEMO] accounts, RLS boundaries, and seeded modules
 * against the configured Supabase backend.
 *
 * Performs NO database writes.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { DEMO_COMM_ID, DEMO_ORG_ID, DEMO_SHELTERS } from './demo-seed-core.mjs';

function loadEnvLocal() {
  const env = { ...process.env };
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return env;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in env)) env[key] = value;
  }
  return env;
}

function ask(question, hidden = false) {
  return new Promise((resolve) => {
    let muted = false;
    const stdout = new Writable({
      write(chunk, enc, cb) {
        if (!muted) process.stdout.write(chunk, enc);
        cb();
      },
    });
    const rl = readline.createInterface({ input: process.stdin, output: stdout, terminal: Boolean(process.stdin.isTTY) });
    process.stdout.write(question);
    muted = hidden;
    rl.question('', (ans) => {
      muted = false;
      if (hidden) process.stdout.write('\n');
      rl.close();
      resolve(ans.trim());
    });
  });
}

async function main() {
  const env = loadEnvLocal();
  const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const ANON_KEY = env.VITE_SUPABASE_ANON_KEY || '';
  const anonOnly = process.argv.includes('--anon-only');

  if (!SUPABASE_URL || !ANON_KEY) {
    console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment or .env.local.');
    process.exit(1);
  }

  const anonHeaders = { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' };

  async function rpc(token, fn, args = {}) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${token || ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, ok: res.ok, data };
  }

  async function rest(token, queryPath) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${queryPath}`, {
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${token || ANON_KEY}`,
      },
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, ok: res.ok, data };
  }

  async function signIn(email, password) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.access_token || !data?.user?.id) {
      return { ok: false, status: res.status, error: data?.error_description || data?.msg || data?.error || `HTTP ${res.status}` };
    }
    return { ok: true, token: data.access_token, userId: data.user.id, user: data.user, email };
  }

  const report = {
    supabase_url: SUPABASE_URL,
    demo_community_id: DEMO_COMM_ID,
    public_checks: {},
    accounts: {},
    modules: {},
    rls_checks: {},
  };

  // 1. Public / Anonymous boundary checks
  const regOpts = await rpc(null, 'list_registration_options');
  assert.equal(regOpts.status, 200, `list_registration_options failed: HTTP ${regOpts.status}`);
  const demoScopeOpen = (regOpts.data?.scopes || []).some(
    (s) => s.organization_id === DEMO_ORG_ID && s.community_id === DEMO_COMM_ID,
  );
  report.public_checks.registration_scope_open = demoScopeOpen;

  const helpScopes = await rpc(null, 'list_public_help_scopes');
  assert.equal(helpScopes.status, 200, `list_public_help_scopes failed: HTTP ${helpScopes.status}`);
  const demoHelpOpen = (helpScopes.data || []).some(
    (s) => s.organization_id === DEMO_ORG_ID && s.community_id === DEMO_COMM_ID,
  );
  report.public_checks.public_help_scope_open = demoHelpOpen;

  const anonDeniedTables = [];
  for (const table of ['incidents', 'help_requests', 'shelters', 'resource_inventory', 'emergency_alerts', 'memberships']) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=id&limit=1`, { headers: anonHeaders });
    assert.equal(res.status, 401, `Anonymous read on ${table} should return 401, got ${res.status}`);
    anonDeniedTables.push(table);
  }
  report.public_checks.anon_tables_denied_401 = anonDeniedTables;

  if (anonOnly) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const coordEmail =
    env.DEMO_COORDINATOR_EMAIL ||
    (process.stdin.isTTY ? await ask('Existing Coordinator email: ') : '');
  const coordPassword =
    env.DEMO_COORDINATOR_PASSWORD ||
    (process.stdin.isTTY ? await ask('Coordinator password: ', true) : '');
  const responderPassword =
    env.DEMO_RESPONDER_PASSWORD ||
    (process.stdin.isTTY ? await ask('Demo responder password: ', true) : '');

  if (!coordEmail || !coordPassword || !responderPassword) {
    console.log(JSON.stringify(report, null, 2));
    console.error('\nMissing DEMO_COORDINATOR_EMAIL, DEMO_COORDINATOR_PASSWORD, or DEMO_RESPONDER_PASSWORD for authenticated live tests.');
    process.exit(2);
  }

  // 2. Coordinator login & scope check
  const coord = await signIn(coordEmail, coordPassword);
  assert.equal(coord.ok, true, `Coordinator sign-in failed: ${coord.error}`);
  const coordMems = await rest(
    coord.token,
    `memberships?select=role,verified_at,account_status,community_id,organization_id&user_id=eq.${coord.userId}`,
  );
  assert.equal(coordMems.status, 200);
  const hasDemoCoord = coordMems.data.some(
    (m) =>
      m.organization_id === DEMO_ORG_ID &&
      m.community_id === DEMO_COMM_ID &&
      m.role === 'coordinator' &&
      m.verified_at &&
      m.account_status === 'active',
  );
  assert.equal(hasDemoCoord, true, 'Coordinator does not have an active verified membership in [DEMO] Dakshina Kannada District');
  report.accounts.coordinator = { email: coordEmail, verified_demo_scope: true, total_memberships: coordMems.data.length };

  // 3. Verify all Coordinator modules
  const analytics = await rpc(coord.token, 'operational_analytics', { p_community: DEMO_COMM_ID });
  assert.equal(analytics.status, 200, `operational_analytics failed: HTTP ${analytics.status}`);
  report.modules.command_center_and_analytics = {
    incidents: analytics.data.metrics.incidents,
    active_incidents: analytics.data.metrics.active_incidents,
    resolved_incidents: analytics.data.metrics.resolved_incidents,
    closed_incidents: analytics.data.metrics.closed_incidents,
    help_requests: analytics.data.metrics.help_requests,
    response_minutes: analytics.data.metrics.response_minutes,
    teams_approved: analytics.data.metrics.teams_approved,
    volunteers_approved: analytics.data.metrics.volunteers_approved,
    resource_items: analytics.data.metrics.resource_items,
    resource_allocations: analytics.data.metrics.resource_allocations,
    shelter_capacity: analytics.data.metrics.shelter_capacity,
    shelter_occupied: analytics.data.metrics.shelter_occupied,
    critical_alert_count: analytics.data.command.critical_alert_count,
    stock_concerns: analytics.data.command.stock_concerns,
    recent_activity_count: analytics.data.command.activity.length,
  };

  const matrix = await rpc(coord.token, 'list_response_matrix', {
    p_community: DEMO_COMM_ID,
    p_page: 0,
    p_search: '',
    p_priority: '',
    p_status: '',
    p_kind: '',
  });
  assert.equal(matrix.status, 200);
  report.modules.response_matrix = { total_records: matrix.data.total };

  const mapView = await rpc(coord.token, 'map_viewport', {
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
  assert.equal(mapView.status, 200);
  const mapLayerCounts = {};
  for (const r of mapView.data.records) {
    mapLayerCounts[r.kind] = (mapLayerCounts[r.kind] || 0) + 1;
  }
  report.modules.live_map = { total_markers: mapView.data.total, layers: mapLayerCounts };

  const nearby = await rpc(coord.token, 'map_nearby', {
    p_community: DEMO_COMM_ID,
    p_lat: 12.8912,
    p_lng: 75.0345,
    p_kind: 'shelter',
    p_radius_m: 30000,
  });
  assert.equal(nearby.status, 200);
  report.modules.map_nearby_shelters = nearby.data.total;

  const alerts = await rpc(coord.token, 'list_emergency_alerts', {
    p_community: DEMO_COMM_ID,
    p_page: 1,
    p_search: '',
    p_severity: '',
    p_category: '',
    p_status: '',
    p_location: '',
    p_id: null,
  });
  assert.equal(alerts.status, 200);
  report.modules.alerts = { total: alerts.data.total };

  const shelters = await rpc(coord.token, 'list_shelters', {
    p_community: DEMO_COMM_ID,
    p_page: 0,
    p_search: '',
    p_status: '',
  });
  assert.equal(shelters.status, 200);
  report.modules.shelters = { total: shelters.data.total };

  const inventory = await rpc(coord.token, 'list_inventory', {
    p_community: DEMO_COMM_ID,
    p_page: 0,
    p_search: '',
    p_category: '',
    p_status: '',
    p_sort: 'updated',
  });
  assert.equal(inventory.status, 200);
  report.modules.resources = { total: inventory.data.total };

  const roster = await rpc(coord.token, 'responder_roster', { p_community: DEMO_COMM_ID });
  assert.equal(roster.status, 200);
  report.modules.responder_roster = {
    teams: roster.data.teams.length,
    volunteers: roster.data.volunteers.length,
  };

  const extAlerts = await rest(
    coord.token,
    `external_alerts?select=id,source_identifier,verification_status,linked_incident_id&community_id=eq.${DEMO_COMM_ID}`,
  );
  assert.equal(extAlerts.status, 200);
  report.modules.external_alerts = {
    total: extAlerts.data.length,
    by_status: extAlerts.data.reduce((acc, row) => {
      acc[row.verification_status] = (acc[row.verification_status] || 0) + 1;
      return acc;
    }, {}),
  };

  const verApps = await rest(
    coord.token,
    `verification_applications?select=id,requested_role,status&community_id=eq.${DEMO_COMM_ID}`,
  );
  assert.equal(verApps.status, 200);
  report.modules.verification_applications = {
    total: verApps.data.length,
    by_status: verApps.data.reduce((acc, row) => {
      acc[row.status] = (acc[row.status] || 0) + 1;
      return acc;
    }, {}),
  };

  const convos = await rpc(coord.token, 'list_conversations', {
    p_community: DEMO_COMM_ID,
    p_search: '',
    p_page: 1,
  });
  assert.equal(convos.status, 200);
  report.modules.coordinator_messages = { total: convos.data.total, unread: convos.data.unread };

  const notifs = await rpc(coord.token, 'list_notifications', { p_page: 1, p_category: '', p_unread: false });
  assert.equal(notifs.status, 200);
  report.modules.coordinator_notifications = { total: notifs.data.total, unread: notifs.data.unread };

  // 4. Test every core + optional demo responder account & RLS scoping
  const coreAccounts = [
    { key: 'rescue1', email: 'demo.rescue1@cdarm.example', expectedRole: 'rescue_team', active: true },
    { key: 'volunteer1', email: 'demo.volunteer1@cdarm.example', expectedRole: 'volunteer', active: true },
    { key: 'shelter1', email: 'demo.shelter1@cdarm.example', expectedRole: 'shelter_manager', active: true },
    { key: 'provider1', email: 'demo.provider1@cdarm.example', expectedRole: 'resource_provider', active: true },
    { key: 'pending1', email: 'demo.pending1@cdarm.example', expectedRole: null, active: false },
  ];

  const optionalAccounts = [
    { key: 'volunteer2', email: 'demo.volunteer2@cdarm.example', expectedRole: 'volunteer', active: true },
    { key: 'teammember1', email: 'demo.teammember1@cdarm.example', expectedRole: 'team_member', active: true },
    { key: 'coordteam1', email: 'demo.coordteam1@cdarm.example', expectedRole: 'coordinator_team', active: true },
  ];

  for (const acc of [...coreAccounts, ...optionalAccounts]) {
    const isOptional = optionalAccounts.includes(acc);
    const s = await signIn(acc.email, responderPassword);
    if (!s.ok) {
      if (isOptional) {
        report.accounts[acc.key] = { email: acc.email, present: false, note: 'Optional --extra-users account not seeded' };
        continue;
      }
      throw new Error(`Core demo account ${acc.email} failed sign-in: ${s.error}`);
    }

    const mems = await rest(
      s.token,
      `memberships?select=role,verified_at,account_status,community_id,organization_id&user_id=eq.${s.userId}`,
    );
    assert.equal(mems.status, 200);

    if (!acc.active) {
      assert.equal(mems.data.length, 0, `${acc.email} should have 0 active memberships`);
      const ownApps = await rest(
        s.token,
        `verification_applications?select=id,status,requested_role&applicant_id=eq.${s.userId}`,
      );
      assert.equal(ownApps.status, 200);
      assert.ok(ownApps.data.length >= 1, `${acc.email} should see own pending application`);
      const blocked = await rpc(s.token, 'list_emergency_alerts', { p_community: DEMO_COMM_ID });
      assert.equal(blocked.ok, false, 'Pending applicant must be denied operational RPCs');
      report.accounts[acc.key] = {
        email: acc.email,
        active_membership: false,
        application_status: ownApps.data[0].status,
        operational_rpc_denied: true,
      };
      continue;
    }

    const activeMem = mems.data.find(
      (m) => m.organization_id === DEMO_ORG_ID && m.community_id === DEMO_COMM_ID && m.verified_at && m.account_status === 'active',
    );
    assert.ok(activeMem, `${acc.email} missing active verified membership in [DEMO] community`);
    assert.equal(activeMem.role, acc.expectedRole);

    // Verify non-coordinators are blocked from coordinator-only analytics
    const deniedAnalytics = await rpc(s.token, 'operational_analytics', { p_community: DEMO_COMM_ID });
    assert.equal(deniedAnalytics.ok, false, `${acc.email} (${acc.expectedRole}) must be denied operational_analytics`);
    report.rls_checks[`${acc.key}_denied_analytics`] = deniedAnalytics.status;

    const accountSummary = {
      email: acc.email,
      role: activeMem.role,
      verified: true,
    };

    if (acc.expectedRole === 'rescue_team' || acc.expectedRole === 'volunteer' || acc.expectedRole === 'team_member') {
      const tasks = await rpc(s.token, 'list_assignments', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_filter: 'all',
        p_target: null,
      });
      assert.equal(tasks.status, 200);
      accountSummary.assignments_total = tasks.data.total;
      accountSummary.assignments_completed = tasks.data.completed_count;
    }

    if (acc.expectedRole === 'shelter_manager') {
      const sh = await rpc(s.token, 'list_shelters', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_search: '',
        p_status: '',
      });
      assert.equal(sh.status, 200);
      assert.equal(sh.data.total, 1, 'Shelter manager should see only their 1 assigned shelter');
      assert.equal(sh.data.records[0].id, DEMO_SHELTERS[0].id);
      accountSummary.assigned_shelter = sh.data.records[0].name;
    }

    if (acc.expectedRole === 'resource_provider') {
      const inv = await rpc(s.token, 'list_inventory', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_search: '',
        p_category: '',
        p_status: '',
        p_sort: 'updated',
      });
      assert.equal(inv.status, 200);
      assert.equal(inv.data.total, 8, 'Resource provider should see all 8 owned demo resources');
      accountSummary.inventory_items = inv.data.total;
    }

    const userAlerts = await rpc(s.token, 'list_emergency_alerts', {
      p_community: DEMO_COMM_ID,
      p_page: 1,
      p_search: '',
      p_severity: '',
      p_category: '',
      p_status: '',
      p_location: '',
      p_id: null,
    });
    assert.equal(userAlerts.status, 200);
    // Draft alert must be hidden from non-coordinators
    assert.equal(
      userAlerts.data.records.some((a) => a.status === 'draft'),
      false,
      'Non-coordinators must not see draft alerts',
    );
    accountSummary.visible_alerts = userAlerts.data.total;

    const userNotifs = await rpc(s.token, 'list_notifications', { p_page: 1, p_category: '', p_unread: false });
    assert.equal(userNotifs.status, 200);
    accountSummary.notifications = userNotifs.data.total;

    const userConvos = await rpc(s.token, 'list_conversations', {
      p_community: DEMO_COMM_ID,
      p_search: '',
      p_page: 1,
    });
    assert.equal(userConvos.status, 200);
    accountSummary.conversations = userConvos.data.total;

    report.accounts[acc.key] = accountSummary;
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('\nLive verification failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
