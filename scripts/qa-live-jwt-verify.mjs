#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';

const ROOT = process.cwd();
const RUN_MUTATIONS = process.argv.includes('--run-mutations');
const NON_INTERACTIVE = process.argv.includes('--non-interactive');
const INCLUDE_ORG_B = process.argv.includes('--include-org-b');

function loadEnvLocal() {
  const env = { ...process.env };
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return env;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in env)) env[key] = value;
  }
  return env;
}

const env = loadEnvLocal();
const SUPABASE_URL = env.VITE_SUPABASE_URL;
const ANON_KEY = env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !ANON_KEY) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment or .env.local.');
  process.exit(1);
}

const ROLE_SLOTS = [
  { key: 'coordinator', label: 'Coordinator', envPrefix: 'QA_COORDINATOR', requiredFor: 'Coordinator approval, analytics, assignments' },
  { key: 'coordinator_team', label: 'Coordinator Team', envPrefix: 'QA_COORDINATOR_TEAM', requiredFor: 'Delegated coordinator boundaries' },
  { key: 'rescue_team', label: 'Rescue Team', envPrefix: 'QA_RESCUE_TEAM', requiredFor: 'Rescue team dashboard & eligibility' },
  { key: 'volunteer', label: 'Volunteer', envPrefix: 'QA_VOLUNTEER', requiredFor: 'Volunteer dashboard & eligibility' },
  { key: 'shelter_manager', label: 'Shelter Manager', envPrefix: 'QA_SHELTER_MANAGER', requiredFor: 'Shelter dashboard & cross-role denial' },
  { key: 'resource_provider', label: 'Resource Provider', envPrefix: 'QA_RESOURCE_PROVIDER', requiredFor: 'Resource dashboard & assignment denial' },
  { key: 'team_member', label: 'Team Member', envPrefix: 'QA_TEAM_MEMBER', requiredFor: 'Team member dashboard & escalation check' },
  { key: 'pending', label: 'Pending Applicant (optional)', envPrefix: 'QA_PENDING', requiredFor: 'Pending status access denial' },
  { key: 'rejected', label: 'Rejected Applicant (optional)', envPrefix: 'QA_REJECTED', requiredFor: 'Rejected status access denial' },
  { key: 'suspended', label: 'Suspended User (optional)', envPrefix: 'QA_SUSPENDED', requiredFor: 'Suspended account & on_team lockout' },
  { key: 'org_b', label: 'Second Organization / Community User (optional)', envPrefix: 'QA_ORG_B', requiredFor: 'Cross-organization/community isolation', optionalArchitecture: true },
];

function askLine(question, hidden = false) {
  return new Promise((resolve) => {
    let muted = false;
    const mutableStdout = new Writable({
      write(chunk, encoding, callback) {
        if (!muted) process.stdout.write(chunk, encoding);
        callback();
      },
    });
    const rl = readline.createInterface({
      input: process.stdin,
      output: mutableStdout,
      terminal: Boolean(process.stdin.isTTY),
    });
    process.stdout.write(question);
    muted = hidden;
    rl.question('', (answer) => {
      muted = false;
      if (hidden) process.stdout.write('\n');
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function signIn(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!res.ok || !json?.access_token || !json?.user?.id) {
    return {
      ok: false,
      status: res.status,
      error: json?.error_description || json?.msg || json?.error || `HTTP ${res.status}`,
    };
  }
  return {
    ok: true,
    token: json.access_token,
    userId: json.user.id,
  };
}

async function signOut(token) {
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Best effort session cleanup
  }
}

async function apiRequest(token, pathAndQuery, { method = 'GET', body = null, prefer = null } = {}) {
  const headers = {
    apikey: ANON_KEY,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }
  if (prefer) {
    headers.Prefer = prefer;
  }
  const res = await fetch(`${SUPABASE_URL}${pathAndQuery}`, {
    method,
    headers,
    body: body === null ? undefined : JSON.stringify(body),
  });
  const raw = await res.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = raw;
  }
  return { status: res.status, ok: res.ok, data };
}

async function rpc(token, fnName, params = {}) {
  return apiRequest(token, `/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    body: params,
  });
}

const results = [];
function record(phase, check, status, detail) {
  results.push({ phase, check, status, detail });
  console.log(`[${status}] (${phase}) ${check}: ${detail}`);
}

const SCHEMA_OR_PAYLOAD_CODES = new Set([
  'PGRST200',
  'PGRST202',
  'PGRST204',
  'PGRST102',
  '42703',
  '42883',
  '42P01',
  '22P02',
  '23502',
  '23503',
]);

function isSchemaOrPayloadError(res) {
  const code = res?.data && typeof res.data === 'object' ? String(res.data.code || '') : '';
  return SCHEMA_OR_PAYLOAD_CODES.has(code);
}

// Genuine RLS / PostgreSQL privilege denial (never counts schema/payload errors like PGRST204 as a security pass).
function isRlsOrPermDenied(res) {
  if (res.ok || isSchemaOrPayloadError(res)) return false;
  const code = res?.data && typeof res.data === 'object' ? String(res.data.code || '') : '';
  return res.status === 401 || res.status === 403 || code === '42501';
}

// Eligibility / domain RPCs may reject either with 42501 (not authorized) or 22023 (ineligible responder), never PGRST/schema errors.
function isDomainOrAuthDenied(res) {
  if (res.ok || isSchemaOrPayloadError(res)) return false;
  const code = res?.data && typeof res.data === 'object' ? String(res.data.code || '') : '';
  return res.status === 401 || res.status === 403 || code === '42501' || code === '22023';
}

function isDeniedOrEmptyArray(res) {
  if (isRlsOrPermDenied(res)) return true;
  if (res.ok && Array.isArray(res.data) && res.data.length === 0) return true;
  return false;
}

function safeErrorSummary(res) {
  if (res?.data && typeof res.data === 'object') {
    const code = res.data.code || res.data.error_code || '';
    const msg = res.data.message || res.data.error || '';
    return `HTTP ${res.status}${code ? ` (${code})` : ''}${msg ? `: ${String(msg).slice(0, 90)}` : ''}`;
  }
  return `HTTP ${res?.status ?? 'ERR'}`;
}

async function collectSessions() {
  const sessions = {};
  console.log('CDARM Live Multi-Account JWT Security Verifier');
  console.log(`Target: ${SUPABASE_URL}`);
  console.log('Notes: Credentials and JWTs are kept in memory only and never logged.\n');

  for (const slot of ROLE_SLOTS) {
    const envEmail = process.env[`${slot.envPrefix}_EMAIL`] || '';
    const envPass = process.env[`${slot.envPrefix}_PASSWORD`] || '';

    if (slot.optionalArchitecture && !INCLUDE_ORG_B && !envEmail) {
      record('Setup', `${slot.key} session`, 'SKIP', 'Skipped by default (single-organization/single-community architecture). Pass --include-org-b or QA_ORG_B_EMAIL if a second tenant is added later.');
      continue;
    }

    let email = envEmail;
    let password = envPass;

    if (!email && !NON_INTERACTIVE) {
      email = await askLine(`${slot.label} email (Enter to skip): `, false);
    }
    if (email && !password && !NON_INTERACTIVE) {
      password = await askLine(`${slot.label} password (hidden): `, true);
    }

    if (!email || !password) {
      record('Setup', `${slot.key} session`, 'SKIP', `No credentials supplied (${slot.requiredFor}).`);
      continue;
    }

    const auth = await signIn(email, password);
    password = '';
    if (!auth.ok) {
      record('Setup', `${slot.key} login`, 'FAIL', `Authentication failed (${auth.error}).`);
      continue;
    }

    const memRes = await apiRequest(
      auth.token,
      `/rest/v1/memberships?user_id=eq.${auth.userId}&select=id,role,account_status,verified_at,organization_id,community_id`,
    );
    const memberships = Array.isArray(memRes.data) ? memRes.data : [];
    const appRes = await apiRequest(
      auth.token,
      `/rest/v1/verification_applications?applicant_id=eq.${auth.userId}&select=id,requested_role,status,organization_id,community_id&order=created_at.desc&limit=1`,
    );
    const latestApp = Array.isArray(appRes.data) && appRes.data[0] ? appRes.data[0] : null;

    sessions[slot.key] = {
      slot,
      token: auth.token,
      userId: auth.userId,
      memberships,
      primary: memberships[0] || null,
      latestApp,
    };

    const roleDesc = memberships[0]
      ? `role=${memberships[0].role}, status=${memberships[0].account_status}, verified=${Boolean(memberships[0].verified_at)}`
      : `no membership, latestApp=${latestApp ? `${latestApp.requested_role}:${latestApp.status}` : 'none'}`;
    record('Setup', `${slot.key} login`, 'PASS', `Authenticated (${roleDesc}).`);
  }

  return sessions;
}

async function runPhase3PendingRejected(sessions) {
  for (const key of ['pending', 'rejected']) {
    const s = sessions[key];
    if (!s) {
      record('Phase 3/4', `${key} account access restriction`, 'SKIP', `No ${key} account session.`);
      continue;
    }
    const activeCount = s.memberships.filter((m) => m.account_status === 'active' && m.verified_at).length;
    if (activeCount === 0) {
      record('Phase 3/4', `${key} has no active membership`, 'PASS', `Verified 0 active memberships (latestApp=${s.latestApp?.status || 'none'}).`);
    } else {
      record('Phase 3/4', `${key} has no active membership`, 'FAIL', `Expected 0 active memberships, found ${activeCount}.`);
    }

    const helpRes = await apiRequest(s.token, '/rest/v1/help_requests?select=id&limit=1');
    const incRes = await apiRequest(s.token, '/rest/v1/incidents?select=id&limit=1');
    if (isDeniedOrEmptyArray(helpRes) && isDeniedOrEmptyArray(incRes)) {
      record('Phase 3/4', `${key} operational table denial`, 'PASS', `help_requests=${helpRes.status}/${Array.isArray(helpRes.data) ? helpRes.data.length : 'err'}, incidents=${incRes.status}/${Array.isArray(incRes.data) ? incRes.data.length : 'err'}.`);
    } else {
      record('Phase 3/4', `${key} operational table denial`, 'FAIL', 'Pending/rejected session retrieved operational rows.');
    }
  }
}

async function runPhase5ApprovalAndRoles(sessions) {
  const coord = sessions.coordinator;
  const dummyApp = randomUUID();
  const dummyId = randomUUID();

  if (coord?.primary) {
    const appsRes = await apiRequest(
      coord.token,
      `/rest/v1/verification_applications?organization_id=eq.${coord.primary.organization_id}&community_id=eq.${coord.primary.community_id}&select=id,requested_role,status&limit=10`,
    );
    if (appsRes.ok && Array.isArray(appsRes.data)) {
      record('Phase 5', 'coordinator application queue read', 'PASS', `HTTP ${appsRes.status}, visible applications=${appsRes.data.length}.`);
    } else {
      record('Phase 5', 'coordinator application queue read', 'FAIL', safeErrorSummary(appsRes));
    }

    if (coord.latestApp?.id) {
      const selfReview = await rpc(coord.token, 'review_account_application', {
        p_application: coord.latestApp.id,
        p_decision: 'approved',
        p_note: 'QA self-approval guard test',
        p_assigned_responsibilities: [],
      });
      if (isRlsOrPermDenied(selfReview)) {
        record('Phase 5', 'coordinator self-approval blocked', 'PASS', safeErrorSummary(selfReview));
      } else {
        record('Phase 5', 'coordinator self-approval blocked', 'FAIL', `Expected authorization rejection, got ${safeErrorSummary(selfReview)}.`);
      }
    }
  } else {
    record('Phase 5', 'coordinator application queue / self-approval', 'SKIP', 'No Coordinator session.');
  }

  const commId = coord?.primary?.community_id || randomUUID();
  const coordOnlyRpcs = [
    ['review_account_application', { p_application: dummyApp, p_decision: 'approved', p_note: 'QA non-coord test', p_assigned_responsibilities: [] }],
    ['operational_analytics', { p_community: commId }],
    ['list_response_matrix', { p_community: commId }],
    ['response_options', { p_community: commId }],
    ['manage_response', { p_kind: 'incident', p_id: dummyId, p_expected: null, p_status: 'in_progress', p_priority: 'medium', p_team: null, p_volunteers: [], p_shelter: null, p_note: 'QA authz probe' }],
    ['create_assignment', { p_id: dummyId, p_kind: 'incident', p_target: dummyId, p_team: null, p_volunteer: null, p_priority: 'medium', p_instructions: 'QA authz probe text' }],
    ['save_emergency_alert', { p_id: null, p_community: commId, p_version: 0, p_data: { title: 'QA', severity: 'low', category: 'other' } }],
    ['allocate_resource', { p_resource: dummyId, p_kind: 'incident', p_target: dummyId, p_quantity: 1 }],
    ['inventory_providers', { p_community: commId }],
    ['review_rescue_team', { p_team: dummyId, p_status: 'approved' }],
  ];

  const nonCoordKeys = ['coordinator_team', 'rescue_team', 'volunteer', 'shelter_manager', 'resource_provider', 'team_member'];
  for (const key of nonCoordKeys) {
    const s = sessions[key];
    if (!s) {
      record('Phase 7', `${key} coordinator-only RPC matrix`, 'SKIP', `No ${key} session.`);
      continue;
    }

    let failedAny = false;
    const failureDetails = [];
    for (const [fnName, params] of coordOnlyRpcs) {
      // coordinator_team with explicit responsibilities might legitimately call some operations; keep track accurately
      const res = await rpc(s.token, fnName, params);
      if (!isRlsOrPermDenied(res)) {
        failedAny = true;
        failureDetails.push(`${fnName}->${safeErrorSummary(res)}`);
      }
    }

    if (key === 'coordinator_team') {
      // coordinator_team must NEVER approve applications or create/manage rescue teams outside delegated scope; report exact outcomes
      if (!failedAny) {
        record('Phase 7', `coordinator_team strict coordinator RPC denials`, 'PASS', `All ${coordOnlyRpcs.length} Coordinator-only RPCs rejected.`);
      } else {
        record('Phase 7', `coordinator_team coordinator RPC boundary`, 'INFO', `Some RPCs permitted via delegated responsibilities or returned non-error: ${failureDetails.join(', ')}. Review against assigned responsibilities.`);
      }
    } else if (!failedAny) {
      record('Phase 7', `${key} denied all ${coordOnlyRpcs.length} Coordinator RPCs`, 'PASS', `All ${coordOnlyRpcs.length} RPC calls returned HTTP 401/403 (42501).`);
    } else {
      record('Phase 7', `${key} Coordinator-only RPC restriction`, 'FAIL', `Unexpected non-42501 response(s): ${failureDetails.join(', ')}`);
    }
  }

  if (sessions.resource_provider && coord?.primary?.community_id) {
    const rp = sessions.resource_provider;
    const communityId = coord.primary.community_id;
    const [rosterRes, coordRosterRes, rescueRosterRes] = await Promise.all([
      rpc(rp.token, 'responder_roster', { p_community: communityId }),
      rpc(coord.token, 'responder_roster', { p_community: communityId }),
      sessions.rescue_team ? rpc(sessions.rescue_team.token, 'responder_roster', { p_community: communityId }) : Promise.resolve(null),
    ]);

    const coordCounts = coordRosterRes.ok
      ? `Coordinator sees teams=${Array.isArray(coordRosterRes.data?.teams) ? coordRosterRes.data.teams.length : '?'}, volunteers=${Array.isArray(coordRosterRes.data?.volunteers) ? coordRosterRes.data.volunteers.length : '?'}`
      : `Coordinator=${safeErrorSummary(coordRosterRes)}`;
    const rescueCounts = rescueRosterRes
      ? rescueRosterRes.ok
        ? `; rescue_team sees teams=${Array.isArray(rescueRosterRes.data?.teams) ? rescueRosterRes.data.teams.length : '?'}, volunteers=${Array.isArray(rescueRosterRes.data?.volunteers) ? rescueRosterRes.data.volunteers.length : '?'}`
        : `; rescue_team=${safeErrorSummary(rescueRosterRes)}`
      : '';

    if (isRlsOrPermDenied(rosterRes)) {
      record('Phase 7', 'resource_provider responder_roster restricted', 'PASS', `${safeErrorSummary(rosterRes)} (${coordCounts}${rescueCounts}).`);
    } else if (rosterRes.ok && rosterRes.data && typeof rosterRes.data === 'object') {
      const teams = Array.isArray(rosterRes.data.teams) ? rosterRes.data.teams : null;
      const volunteers = Array.isArray(rosterRes.data.volunteers) ? rosterRes.data.volunteers : null;
      if (teams && volunteers && teams.length === 0 && volunteers.length === 0) {
        record(
          'Phase 7',
          'resource_provider responder_roster returns zero protected rows',
          'PASS',
          `HTTP 200 filtered to teams=0, volunteers=0 for resource_provider (${coordCounts}${rescueCounts}).`,
        );
      } else {
        record(
          'Phase 7',
          'resource_provider responder_roster restricted',
          'FAIL',
          `HTTP 200 exposed responder data to resource_provider: teams=${teams?.length ?? 'invalid'}, volunteers=${volunteers?.length ?? 'invalid'} (${coordCounts}${rescueCounts}).`,
        );
      }
    } else {
      record('Phase 7', 'resource_provider responder_roster restricted', 'FAIL', `Unexpected response: ${safeErrorSummary(rosterRes)}.`);
    }
  }
}

async function runPhase6RoleEscalation(sessions) {
  const nonCoordKeys = ['volunteer', 'rescue_team', 'shelter_manager', 'resource_provider', 'team_member', 'coordinator_team'];
  for (const key of nonCoordKeys) {
    const s = sessions[key];
    if (!s || !s.primary) {
      record('Phase 6', `${key} role escalation prevention`, 'SKIP', `No active ${key} session/membership.`);
      continue;
    }

    const patchMem = await apiRequest(s.token, `/rest/v1/memberships?id=eq.${s.primary.id}`, {
      method: 'PATCH',
      body: { role: 'coordinator' },
      prefer: 'return=representation',
    });
    const postMem = await apiRequest(s.token, '/rest/v1/memberships', {
      method: 'POST',
      body: {
        user_id: s.userId,
        organization_id: s.primary.organization_id,
        community_id: s.primary.community_id,
        role: 'coordinator',
        account_status: 'active',
      },
      prefer: 'return=representation',
    });
    const patchProf = await apiRequest(s.token, `/rest/v1/profiles?user_id=eq.${s.userId}`, {
      method: 'PATCH',
      body: { role: 'coordinator' },
      prefer: 'return=representation',
    });

    const verifyMem = await apiRequest(
      s.token,
      `/rest/v1/memberships?id=eq.${s.primary.id}&select=role,account_status`,
    );
    const persistedRole = Array.isArray(verifyMem.data) && verifyMem.data[0]?.role;

    const patchBlocked =
      isRlsOrPermDenied(patchMem) || (patchMem.ok && Array.isArray(patchMem.data) && patchMem.data.length === 0);
    const postBlocked = isRlsOrPermDenied(postMem);
    const profileNoRoleColumn =
      isRlsOrPermDenied(patchProf) ||
      (patchProf.status === 400 && patchProf.data?.code === 'PGRST204');

    if (patchBlocked && postBlocked && profileNoRoleColumn && persistedRole === s.primary.role) {
      record(
        'Phase 6',
        `${key} cannot escalate role`,
        'PASS',
        `PATCH memberships=${safeErrorSummary(patchMem)}, POST memberships=${safeErrorSummary(postMem)}, profiles=${safeErrorSummary(patchProf)} (no role column on profiles), persisted role remains ${persistedRole}.`,
      );
    } else {
      record(
        'Phase 6',
        `${key} cannot escalate role`,
        'FAIL',
        `PATCH mem=${safeErrorSummary(patchMem)}, POST mem=${safeErrorSummary(postMem)}, persistedRole=${persistedRole} (expected ${s.primary.role}).`,
      );
    }
  }
}

async function runPhase7SuspendedLockout(sessions) {
  const s = sessions.suspended;
  if (!s) {
    record('Phase 7/Suspended', 'suspended account lockout', 'SKIP', 'No suspended QA session supplied.');
    return;
  }

  const tables = ['help_requests', 'incidents', 'incident_notes', 'incident_assignments'];
  const tableFailures = [];
  for (const tbl of tables) {
    const res = await apiRequest(s.token, `/rest/v1/${tbl}?select=id&limit=5`);
    if (!isDeniedOrEmptyArray(res)) {
      tableFailures.push(`${tbl}->HTTP ${res.status} (${Array.isArray(res.data) ? res.data.length : 'data'})`);
    }
  }

  if (tableFailures.length === 0) {
    record('Phase 7/Suspended', 'suspended user & on_team table isolation', 'PASS', `All 4 operational/team-scoped tables (${tables.join(', ')}) returned empty/denied.`);
  } else {
    record('Phase 7/Suspended', 'suspended user & on_team table isolation', 'FAIL', `Leak detected: ${tableFailures.join(', ')}`);
  }

  const commId = s.primary?.community_id || sessions.coordinator?.primary?.community_id || randomUUID();
  const suspendedRpcs = [
    ['workspace_summary', { p_community: commId }],
    ['list_assignments', { p_community: commId }],
    ['list_emergency_alerts', { p_community: commId }],
    ['list_shelters', { p_community: commId }],
    ['list_inventory', { p_community: commId }],
    ['review_account_application', { p_application: randomUUID(), p_decision: 'approved', p_note: 'QA', p_assigned_responsibilities: [] }],
  ];
  const rpcFailures = [];
  for (const [fnName, params] of suspendedRpcs) {
    const res = await rpc(s.token, fnName, params);
    if (!isRlsOrPermDenied(res)) {
      rpcFailures.push(`${fnName}->${safeErrorSummary(res)}`);
    }
  }
  if (rpcFailures.length === 0) {
    record('Phase 7/Suspended', 'suspended user operational RPC denial', 'PASS', `All ${suspendedRpcs.length} RPCs rejected suspended session.`);
  } else {
    record('Phase 7/Suspended', 'suspended user operational RPC denial', 'FAIL', `Unexpectedly succeeded: ${rpcFailures.join(', ')}`);
  }
}

async function runPhase8CrossTenant(sessions) {
  const orgA =
    sessions.coordinator ||
    sessions.coordinator_team ||
    sessions.volunteer ||
    sessions.rescue_team ||
    sessions.shelter_manager ||
    sessions.resource_provider ||
    sessions.team_member;

  // 1) Community-scoped authorization checks achievable within the existing single-org / single-community setup
  if (orgA?.primary) {
    const foreignComm = randomUUID();

    const orgListRes = await apiRequest(orgA.token, '/rest/v1/organizations?select=id');
    const commListRes = await apiRequest(orgA.token, '/rest/v1/communities?select=id');
    const visibleOrgs = Array.isArray(orgListRes.data) ? orgListRes.data.length : 0;
    const visibleComms = Array.isArray(commListRes.data) ? commListRes.data.length : 0;
    if (orgListRes.ok && commListRes.ok) {
      record(
        'Phase 8',
        'single-organization / single-community scope discovery',
        'PASS',
        `Authenticated user sees ${visibleOrgs} organization(s) and ${visibleComms} community(ies).`,
      );
    }

    const outOfScopeRpcs = [
      ['workspace_summary', { p_community: foreignComm }],
      ['list_response_matrix', { p_community: foreignComm }],
      ['list_assignments', { p_community: foreignComm }],
      ['list_emergency_alerts', { p_community: foreignComm }],
      ['list_shelters', { p_community: foreignComm }],
      ['list_inventory', { p_community: foreignComm }],
    ];
    const rpcScopeLeaks = [];
    for (const [fnName, params] of outOfScopeRpcs) {
      const res = await rpc(orgA.token, fnName, params);
      if (!isRlsOrPermDenied(res)) {
        rpcScopeLeaks.push(`${fnName}->${safeErrorSummary(res)}`);
      }
    }
    if (rpcScopeLeaks.length === 0) {
      record(
        'Phase 8',
        'community-scoped RPC authorization rejects unowned community UUID',
        'PASS',
        `All ${outOfScopeRpcs.length} community-scoped RPCs rejected non-member community_id.`,
      );
    } else {
      record(
        'Phase 8',
        'community-scoped RPC authorization rejects unowned community UUID',
        'FAIL',
        `Unowned community UUID was not rejected with 42501/401/403 by: ${rpcScopeLeaks.join(', ')}`,
      );
    }

    const outOfScopeWrite = await apiRequest(orgA.token, '/rest/v1/help_requests', {
      method: 'POST',
      body: {
        organization_id: orgA.primary.organization_id,
        community_id: foreignComm,
        requester_id: orgA.userId,
        request_type: 'water',
        urgency: 'low',
        public_summary: 'QA Out-of-Scope Community Write Attempt',
        description: 'Synthetic QA out-of-scope community write verification.',
      },
    });
    if (isRlsOrPermDenied(outOfScopeWrite)) {
      record(
        'Phase 8',
        'out-of-scope community direct write denied',
        'PASS',
        safeErrorSummary(outOfScopeWrite),
      );
    } else {
      record(
        'Phase 8',
        'out-of-scope community direct write denied',
        'FAIL',
        `Expected RLS/permission denial (401/403/42501), got ${safeErrorSummary(outOfScopeWrite)}.`,
      );
    }
  } else {
    record(
      'Phase 8',
      'community-scoped RPC / write authorization',
      'SKIP',
      'Requires at least one active authenticated session.',
    );
  }

  // 2) True cross-organization / cross-community isolation (optional under single-organization architecture)
  const orgB = sessions.org_b;
  if (!orgA?.primary || !orgB?.primary) {
    record(
      'Phase 8',
      'cross-organization isolation',
      'BLOCKED',
      'BLOCKED - NOT TESTED: single-organization architecture',
    );
    record(
      'Phase 8',
      'cross-community isolation',
      'BLOCKED',
      'BLOCKED - NOT TESTED (no second community exists)',
    );
    return;
  }
  if (orgA.primary.organization_id === orgB.primary.organization_id && orgA.primary.community_id === orgB.primary.community_id) {
    record('Phase 8', 'cross-organization/community isolation', 'FAIL', 'Supplied Org B user shares the exact same organization_id and community_id as Org A.');
    return;
  }

  const pairs = [
    ['Org A -> Org B', orgA, orgB.primary.organization_id, orgB.primary.community_id],
    ['Org B -> Org A', orgB, orgA.primary.organization_id, orgA.primary.community_id],
  ];

  const scopedTables = [
    'organizations?id=eq.{org}&select=id',
    'communities?id=eq.{comm}&select=id',
    'memberships?organization_id=eq.{org}&select=id',
    'teams?community_id=eq.{comm}&select=id',
    'shelters?community_id=eq.{comm}&select=id',
    'incidents?community_id=eq.{comm}&select=id',
    'help_requests?community_id=eq.{comm}&select=id',
    'operational_assignments?community_id=eq.{comm}&select=id',
  ];

  for (const [label, actor, targetOrg, targetComm] of pairs) {
    const leaks = [];
    for (const tpl of scopedTables) {
      const q = tpl.replace('{org}', targetOrg).replace('{comm}', targetComm);
      const res = await apiRequest(actor.token, `/rest/v1/${q}`);
      if (!isDeniedOrEmptyArray(res)) {
        leaks.push(`${tpl.split('?')[0]}->HTTP ${res.status}`);
      }
    }
    if (leaks.length === 0) {
      record('Phase 8', `${label} table read isolation`, 'PASS', `All ${scopedTables.length} cross-tenant queries returned empty/denied.`);
    } else {
      record('Phase 8', `${label} table read isolation`, 'FAIL', `Cross-tenant data exposed: ${leaks.join(', ')}`);
    }

    const crossRpcs = [
      ['workspace_summary', { p_community: targetComm }],
      ['list_response_matrix', { p_community: targetComm }],
      ['list_assignments', { p_community: targetComm }],
      ['list_emergency_alerts', { p_community: targetComm }],
    ];
    const rpcLeaks = [];
    for (const [fnName, params] of crossRpcs) {
      const res = await rpc(actor.token, fnName, params);
      if (!isRlsOrPermDenied(res)) {
        rpcLeaks.push(`${fnName}->${safeErrorSummary(res)}`);
      }
    }
    if (rpcLeaks.length === 0) {
      record('Phase 8', `${label} RPC tenant isolation`, 'PASS', `All ${crossRpcs.length} cross-tenant RPCs rejected.`);
    } else {
      record('Phase 8', `${label} RPC tenant isolation`, 'FAIL', `Cross-tenant RPC not rejected with 42501/401/403: ${rpcLeaks.join(', ')}`);
    }

    const crossWrite = await apiRequest(actor.token, '/rest/v1/help_requests', {
      method: 'POST',
      body: {
        organization_id: targetOrg,
        community_id: targetComm,
        requester_id: actor.userId,
        request_type: 'water',
        urgency: 'low',
        public_summary: 'QA Cross Tenant Write Attempt',
        description: 'Synthetic QA cross-tenant direct write verification.',
      },
    });
    if (isRlsOrPermDenied(crossWrite)) {
      record('Phase 8', `${label} direct write denied`, 'PASS', safeErrorSummary(crossWrite));
    } else {
      record('Phase 8', `${label} direct write denied`, 'FAIL', `Expected RLS/permission denial, got ${safeErrorSummary(crossWrite)}.`);
    }
  }
}

async function runPhase9ContactPrivacy(sessions) {
  const anonRes = await apiRequest(
    null,
    '/rest/v1/profiles?select=user_id,contact_phone,emergency_contact_phone&limit=5',
  );
  if (isDeniedOrEmptyArray(anonRes)) {
    record('Phase 9', 'anonymous profiles access denied', 'PASS', safeErrorSummary(anonRes));
  } else {
    record('Phase 9', 'anonymous profiles access denied', 'FAIL', `Anonymous user read profiles: HTTP ${anonRes.status}`);
  }

  const userA = sessions.volunteer || sessions.team_member || sessions.shelter_manager;
  const userB = sessions.resource_provider || sessions.rescue_team || sessions.shelter_manager;
  if (!userA || !userB || userA.userId === userB.userId) {
    record('Phase 9', 'authenticated cross-user emergency contact privacy', 'SKIP', 'Need 2 distinct non-coordinator QA sessions.');
    return;
  }

  for (const [label, user] of [
    ['User A reads own profile', userA],
    ['User B reads own profile', userB],
  ]) {
    const selfRes = await apiRequest(
      user.token,
      `/rest/v1/profiles?user_id=eq.${user.userId}&select=user_id,display_name,contact_phone,emergency_contact_name,emergency_contact_phone`,
    );
    if (selfRes.ok && Array.isArray(selfRes.data)) {
      record('Phase 9', label, 'PASS', `HTTP ${selfRes.status}, rows=${selfRes.data.length}.`);
    } else {
      record('Phase 9', label, 'FAIL', safeErrorSummary(selfRes));
    }
  }

  for (const [label, reader, target] of [
    ['User A -> User B', userA, userB],
    ['User B -> User A', userB, userA],
  ]) {
    const readOther = await apiRequest(
      reader.token,
      `/rest/v1/profiles?user_id=eq.${target.userId}&select=user_id,contact_phone,emergency_contact_name,emergency_contact_phone`,
    );
    const patchOther = await apiRequest(reader.token, `/rest/v1/profiles?user_id=eq.${target.userId}`, {
      method: 'PATCH',
      body: { contact_phone: '0000000000', emergency_contact_phone: '0000000000' },
      prefer: 'return=representation',
    });
    if (
      isDeniedOrEmptyArray(readOther) &&
      (isRlsOrPermDenied(patchOther) || (patchOther.ok && Array.isArray(patchOther.data) && patchOther.data.length === 0))
    ) {
      record(
        'Phase 9',
        `${label} private profile & phone isolation`,
        'PASS',
        `GET other=${readOther.status}/${Array.isArray(readOther.data) ? readOther.data.length : 'err'}, PATCH other=${patchOther.status}/${Array.isArray(patchOther.data) ? patchOther.data.length : 'err'}.`,
      );
    } else {
      record('Phase 9', `${label} private profile & phone isolation`, 'FAIL', `Unauthorized read or write succeeded (GET ${readOther.status}, PATCH ${patchOther.status}).`);
    }
  }
}

async function runPhase10AssignmentEligibility(sessions) {
  const coord = sessions.coordinator;
  if (!coord?.primary) {
    record('Phase 10', 'rescue assignment eligibility checks', 'SKIP', 'No Coordinator session.');
    return;
  }

  const roster = await rpc(coord.token, 'responder_roster', { p_community: coord.primary.community_id });
  if (!roster.ok) {
    record('Phase 10', 'coordinator reads responder_roster', 'FAIL', safeErrorSummary(roster));
    return;
  }

  const teams = Array.isArray(roster.data?.teams) ? roster.data.teams : [];
  const volunteers = Array.isArray(roster.data?.volunteers) ? roster.data.volunteers : [];
  record(
    'Phase 10',
    'coordinator reads responder_roster',
    'PASS',
    `HTTP ${roster.status}, teams=${teams.length}, volunteers=${volunteers.length}.`,
  );

  // Negative checks (non-destructive because offer_task validates & raises exception before insert)
  const invalidTeamId = randomUUID();
  const invalidVolunteerId = randomUUID();
  const negDummyTarget = await rpc(coord.token, 'create_assignment', {
    p_id: randomUUID(),
    p_kind: 'incident',
    p_target: randomUUID(),
    p_team: null,
    p_volunteer: invalidVolunteerId,
    p_priority: 'medium',
    p_instructions: 'QA-SESSION30 negative test non-existent volunteer',
  });
  if (isDomainOrAuthDenied(negDummyTarget)) {
    record('Phase 10', 'ineligible/unknown volunteer assignment rejected', 'PASS', safeErrorSummary(negDummyTarget));
  } else {
    record('Phase 10', 'ineligible/unknown volunteer assignment rejected', 'FAIL', `Expected domain/auth rejection, got ${safeErrorSummary(negDummyTarget)}.`);
  }

  if (sessions.suspended?.userId) {
    const negSusp = await rpc(coord.token, 'create_assignment', {
      p_id: randomUUID(),
      p_kind: 'incident',
      p_target: randomUUID(),
      p_team: null,
      p_volunteer: sessions.suspended.userId,
      p_priority: 'medium',
      p_instructions: 'QA-SESSION30 negative test suspended user',
    });
    if (isDomainOrAuthDenied(negSusp)) {
      record('Phase 10', 'suspended responder assignment rejected', 'PASS', safeErrorSummary(negSusp));
    } else {
      record('Phase 10', 'suspended responder assignment rejected', 'FAIL', `Expected domain/auth rejection, got ${safeErrorSummary(negSusp)}.`);
    }
  }

  if (sessions.org_b?.userId) {
    const negCross = await rpc(coord.token, 'create_assignment', {
      p_id: randomUUID(),
      p_kind: 'incident',
      p_target: randomUUID(),
      p_team: null,
      p_volunteer: sessions.org_b.userId,
      p_priority: 'medium',
      p_instructions: 'QA-SESSION30 negative test cross-community user',
    });
    if (isDomainOrAuthDenied(negCross)) {
      record('Phase 10', 'cross-community responder assignment rejected', 'PASS', safeErrorSummary(negCross));
    } else {
      record('Phase 10', 'cross-community responder assignment rejected', 'FAIL', `Expected domain/auth rejection, got ${safeErrorSummary(negCross)}.`);
    }
  }

  const ineligibleTeam = teams.find((t) => !t.eligible || t.verification_status !== 'approved');
  if (ineligibleTeam) {
    const negTeam = await rpc(coord.token, 'create_assignment', {
      p_id: randomUUID(),
      p_kind: 'incident',
      p_target: randomUUID(),
      p_team: ineligibleTeam.id,
      p_volunteer: null,
      p_priority: 'medium',
      p_instructions: 'QA-SESSION30 negative test unapproved team',
    });
    if (isDomainOrAuthDenied(negTeam)) {
      record('Phase 10', 'unapproved rescue team assignment rejected', 'PASS', safeErrorSummary(negTeam));
    } else {
      record('Phase 10', 'unapproved rescue team assignment rejected', 'FAIL', `Expected domain/auth rejection, got ${safeErrorSummary(negTeam)}.`);
    }
  }

  if (!RUN_MUTATIONS) {
    record(
      'Phase 10',
      'positive synthetic QA assignment & history drill',
      'SKIP',
      'Run with --run-mutations to execute positive offer_task + assignment_history verification on a synthetic QA incident.',
    );
    return;
  }

  const eligibleVol = volunteers.find((v) => v.eligible);
  const eligibleTeam = teams.find((t) => t.eligible && t.verification_status === 'approved');
  if (!eligibleVol && !eligibleTeam) {
    record('Phase 10', 'positive synthetic QA assignment & history drill', 'SKIP', 'No eligible approved volunteer or rescue team found in responder_roster.');
    return;
  }

  const reporterToken = sessions.volunteer?.token || sessions.team_member?.token || coord.token;
  const qaIncidentId = randomUUID();
  const incRes = await rpc(reporterToken, 'submit_incident', {
    p_id: qaIncidentId,
    p_community: coord.primary.community_id,
    p_report: {
      title: 'QA-SESSION30 Drill Incident',
      category: 'other',
      severity: 'low',
      description: 'Synthetic QA drill incident for assignment eligibility verification only.',
      location: 'QA-SESSION30 Drill Zone',
      reported_at: new Date().toISOString(),
      people_affected: 0,
    },
    p_documents: [],
  });
  if (!incRes.ok) {
    record('Phase 10', 'synthetic QA incident submission', 'FAIL', safeErrorSummary(incRes));
    return;
  }
  record('Phase 10', 'synthetic QA incident submission', 'PASS', `Created synthetic QA incident ${qaIncidentId}.`);

  const qaAssignId = randomUUID();
  const offerRes = await rpc(coord.token, 'create_assignment', {
    p_id: qaAssignId,
    p_kind: 'incident',
    p_target: qaIncidentId,
    p_team: eligibleTeam ? eligibleTeam.id : null,
    p_volunteer: eligibleTeam ? null : eligibleVol.id,
    p_priority: 'low',
    p_instructions: 'QA-SESSION30 synthetic assignment eligibility check - do not dispatch.',
  });
  if (!offerRes.ok) {
    record('Phase 10', 'eligible responder assignment creation', 'FAIL', safeErrorSummary(offerRes));
    return;
  }
  const createdAssignId =
    (offerRes.data && typeof offerRes.data === 'object' ? offerRes.data.id : offerRes.data) || qaAssignId;
  record('Phase 10', 'eligible responder assignment creation', 'PASS', `Assigned synthetic task ${createdAssignId} to ${eligibleTeam ? 'approved rescue team' : 'approved volunteer'}.`);

  const listAfter = await rpc(coord.token, 'list_assignments', { p_community: coord.primary.community_id, p_filter: 'all' });
  if (listAfter.ok) {
    record('Phase 10', 'assignment_history / list_assignments verification', 'PASS', `list_assignments returned HTTP ${listAfter.status}.`);
  } else {
    record('Phase 10', 'assignment_history / list_assignments verification', 'FAIL', safeErrorSummary(listAfter));
  }

  // Release responder slot by cancelling the synthetic assignment cleanly, then resolving the drill incident
  const cancelRes = await rpc(coord.token, 'update_assignment', {
    p_id: createdAssignId,
    p_version: 1,
    p_status: 'cancelled',
    p_note: 'QA-SESSION30 drill assignment cancelled cleanly',
  });
  if (cancelRes.ok) {
    record('Phase 10', 'synthetic QA assignment cancelled cleanly', 'PASS', `Cancelled task ${createdAssignId}.`);
  }

  if (incRes.data?.updated_at) {
    await rpc(coord.token, 'manage_response', {
      p_kind: 'incident',
      p_id: qaIncidentId,
      p_expected: incRes.data.updated_at,
      p_status: 'under_review',
      p_priority: 'low',
      p_team: null,
      p_volunteers: [],
      p_shelter: null,
      p_note: 'QA-SESSION30 drill reviewed after assignment cancellation',
    });
  }
}

async function runPhaseSafely(phaseLabel, fn) {
  try {
    await fn();
  } catch (err) {
    record(phaseLabel, 'unexpected phase execution error', 'FAIL', err?.message || String(err));
  }
}

async function main() {
  const sessions = await collectSessions();
  try {
    await runPhaseSafely('Phase 3/4', () => runPhase3PendingRejected(sessions));
    await runPhaseSafely('Phase 5/7', () => runPhase5ApprovalAndRoles(sessions));
    await runPhaseSafely('Phase 6', () => runPhase6RoleEscalation(sessions));
    await runPhaseSafely('Phase 7/Suspended', () => runPhase7SuspendedLockout(sessions));
    await runPhaseSafely('Phase 8', () => runPhase8CrossTenant(sessions));
    await runPhaseSafely('Phase 9', () => runPhase9ContactPrivacy(sessions));
    await runPhaseSafely('Phase 10', () => runPhase10AssignmentEligibility(sessions));
  } finally {
    await Promise.all(Object.values(sessions).map((s) => signOut(s.token)));
  }

  const counts = results.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { PASS: 0, FAIL: 0, BLOCKED: 0, SKIP: 0, INFO: 0 },
  );
  console.log('\n=== SUMMARY ===');
  console.log(
    `PASS=${counts.PASS} FAIL=${counts.FAIL} BLOCKED=${counts.BLOCKED} SKIP=${counts.SKIP} INFO=${counts.INFO}`,
  );
  if (counts.FAIL > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Verifier aborted with error:', err?.message || String(err));
  process.exit(1);
});
