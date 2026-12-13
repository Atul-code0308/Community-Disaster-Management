#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { DEMO_COMM_ID, DEMO_ORG_ID, runDemoSeed } from './demo-seed-core.mjs';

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

function minimalValidPdfBlob() {
  const content = '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
  return new Blob([content], { type: 'application/pdf' });
}

function randomTrackingSecret() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('base64url');
}

async function main() {
  const env = loadEnvLocal();
  const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const ANON_KEY = env.VITE_SUPABASE_ANON_KEY || '';
  const ORIGIN = (env.DEMO_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');
  const extraUsers = process.argv.includes('--extra-users');

  if (!SUPABASE_URL || !ANON_KEY) {
    console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in environment or .env.local.');
    process.exit(1);
  }

  const coordEmail = env.DEMO_COORDINATOR_EMAIL || (await ask('Existing authorized Coordinator email: '));
  const coordPassword = env.DEMO_COORDINATOR_PASSWORD || (await ask('Coordinator password: ', true));
  const responderPassword =
    env.DEMO_RESPONDER_PASSWORD || (await ask('Password to assign to new [DEMO] responder accounts (>= 10 chars): ', true));

  if (!coordEmail || !coordPassword) {
    console.error('Coordinator email and password are required.');
    process.exit(1);
  }
  if (!responderPassword || responderPassword.length < 10) {
    console.error('DEMO_RESPONDER_PASSWORD must be at least 10 characters.');
    process.exit(1);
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
    return { ok: true, token: data.access_token, userId: data.user.id, email };
  }

  const api = {
    async signInCoordinator() {
      const s = await signIn(coordEmail, coordPassword);
      if (!s.ok) throw new Error(`Coordinator sign-in failed: ${s.error}`);
      return s;
    },
    async trySignInDemoUser(spec) {
      const s = await signIn(spec.email, responderPassword);
      return s.ok ? s : null;
    },
    async registerDemoUser(spec) {
      const form = new FormData();
      form.set('requested_role', spec.requested_role);
      form.set('email', spec.email);
      form.set('password', responderPassword);
      form.set('contact_name', spec.contact_name);
      form.set('phone', spec.phone);
      form.set('organization_id', DEMO_ORG_ID);
      form.set('community_id', DEMO_COMM_ID);
      form.set('details', JSON.stringify(spec.details));
      if (spec.shelter_id) form.set('shelter_id', spec.shelter_id);
      if (spec.team_id) form.set('team_id', spec.team_id);
      if (spec.needsDocument) form.append('documents', minimalValidPdfBlob(), 'demo-rescue-credentials.pdf');

      const res = await fetch(`${SUPABASE_URL}/functions/v1/register-application`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Origin: ORIGIN },
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(`register-application failed for ${spec.email} (HTTP ${res.status}): ${data?.error || 'unknown error'}`);
      }
      return data;
    },
    async getMemberships(session) {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/memberships?select=role,verified_at,account_status,community_id,organization_id&user_id=eq.${encodeURIComponent(session.userId)}`,
        { headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.token}` } },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`Failed reading memberships: HTTP ${res.status}`);
      return data;
    },
    async listCoordinatorApplications(session, communityId) {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/verification_applications?select=id,applicant_id,requested_role,status&community_id=eq.${encodeURIComponent(communityId)}`,
        { headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.token}` } },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`Failed reading verification_applications: HTTP ${res.status}`);
      return data;
    },
    async updateOwnProfile(session, patch) {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?user_id=eq.${encodeURIComponent(session.userId)}`,
        {
          method: 'PATCH',
          headers: {
            apikey: ANON_KEY,
            Authorization: `Bearer ${session.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(patch),
        },
      );
      if (!res.ok) throw new Error(`Failed updating profile for ${session.email}: HTTP ${res.status}`);
    },
    async listExternalAlerts(session, communityId) {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/external_alerts?select=id,source_identifier,verification_status,linked_incident_id&community_id=eq.${encodeURIComponent(communityId)}`,
        { headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.token}` } },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`Failed reading external_alerts: HTTP ${res.status}`);
      return data;
    },
    async submitPublicHelp(h) {
      const form = new FormData();
      form.set('idempotency_key', h.idempotency_key);
      form.set('tracking_secret', randomTrackingSecret());
      form.set('organization_id', DEMO_ORG_ID);
      form.set('community_id', DEMO_COMM_ID);
      form.set('requester_name', h.requester_name);
      form.set('phone', h.phone);
      form.set('precise_location', h.precise_location);
      form.set('latitude', h.latitude);
      form.set('longitude', h.longitude);
      form.set('request_type', h.request_type);
      form.set('description', h.description);
      form.set('people_affected', h.people_affected);
      form.set('urgency', h.urgency);
      form.set('injury_information', h.injury_information);
      form.set('special_assistance', h.special_assistance);

      const res = await fetch(`${SUPABASE_URL}/functions/v1/public-help`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, Origin: ORIGIN },
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(`public-help failed for ${h.requester_name} (HTTP ${res.status}): ${data?.error || 'unknown error'}`);
      }
      return data;
    },
    async rpc(session, fn, args) {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${session.token}`,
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
      if (!res.ok) {
        throw new Error(`RPC ${fn} failed (HTTP ${res.status}): ${data?.message || data?.error || text}`);
      }
      return data;
    },
  };

  console.log('Starting CDARM [DEMO] Dakshina Kannada seed...');
  const result = await runDemoSeed(api, { extraUsers });
  console.log('\nSeed completed successfully.');
  console.log(JSON.stringify({ community_id: DEMO_COMM_ID, organization_id: DEMO_ORG_ID, stats: result.stats }, null, 2));
  console.log('\nSeeded demo login emails (password = DEMO_RESPONDER_PASSWORD):');
  for (const [key, session] of Object.entries(result.sessions)) {
    console.log(`  - ${key}: ${session.email}`);
  }
}

main().catch((err) => {
  console.error('\nDemo seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
