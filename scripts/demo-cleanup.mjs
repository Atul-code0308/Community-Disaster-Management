#!/usr/bin/env node
/**
 * Safe CDARM Demo Cleanup Inspector & Instructions Helper.
 *
 * Because CDARM's RLS and table grants intentionally block authenticated clients
 * from deleting operational, audit, history, and auth.users rows, full cleanup
 * must be executed by the database owner in the Supabase SQL Editor using:
 *   supabase/demo/99_demo_cleanup.sql
 *
 * This script NEVER performs automatic destructive database operations.
 * It checks whether the isolated [DEMO] community still has records and
 * guides safe cleanup + post-cleanup verification.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { DEMO_COMM_ID, DEMO_ORG_ID } from './demo-seed-core.mjs';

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
  const verifyClean = process.argv.includes('--verify-clean');
  const env = loadEnvLocal();
  const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const ANON_KEY = env.VITE_SUPABASE_ANON_KEY || '';

  console.log('CDARM Safe Demo Cleanup Helper');
  console.log(`Target isolated demo scope:`);
  console.log(`  Organization ID: ${DEMO_ORG_ID} ([DEMO] Karnataka Coastal Relief Network)`);
  console.log(`  Community ID:    ${DEMO_COMM_ID} ([DEMO] Dakshina Kannada District)`);
  console.log('');
  console.log('To safely remove ONLY demo data (without affecting real operational records):');
  console.log('  1. Open your Supabase Dashboard -> SQL Editor.');
  console.log('  2. Copy and run the contents of: supabase/demo/99_demo_cleanup.sql');
  console.log('  3. Optionally run: node scripts/demo-cleanup.mjs --verify-clean');

  if (!SUPABASE_URL || !ANON_KEY) {
    console.log('\nSkipping live status check (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not configured).');
    return;
  }

  const coordEmail = env.DEMO_COORDINATOR_EMAIL || (await ask('\nCoordinator email to check demo status (or press Enter to skip): '));
  if (!coordEmail) return;
  const coordPassword = env.DEMO_COORDINATOR_PASSWORD || (await ask('Coordinator password: ', true));
  if (!coordPassword) return;

  const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: coordEmail, password: coordPassword }),
  });
  const auth = await authRes.json().catch(() => null);
  if (!authRes.ok || !auth?.access_token) {
    throw new Error(`Sign-in failed: ${auth?.error_description || auth?.msg || `HTTP ${authRes.status}`}`);
  }

  const headers = { apikey: ANON_KEY, Authorization: `Bearer ${auth.access_token}`, 'Content-Type': 'application/json' };
  const memRes = await fetch(
    `${SUPABASE_URL}/rest/v1/memberships?select=id&organization_id=eq.${DEMO_ORG_ID}&community_id=eq.${DEMO_COMM_ID}&user_id=eq.${auth.user.id}`,
    { headers },
  );
  const mems = await memRes.json();
  if (!Array.isArray(mems) || mems.length === 0) {
    console.log('\nStatus: Clean — Coordinator has no membership in the [DEMO] community.');
    return;
  }

  const analyticsRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/operational_analytics`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ p_community: DEMO_COMM_ID }),
  });
  if (!analyticsRes.ok) {
    console.log(`\nStatus: Unable to query [DEMO] analytics (HTTP ${analyticsRes.status}).`);
    return;
  }
  const analytics = await analyticsRes.json();
  const m = analytics.metrics || {};
  console.log('\nCurrent [DEMO] community counts:');
  console.log(
    JSON.stringify(
      {
        incidents: m.incidents ?? 0,
        help_requests: m.help_requests ?? 0,
        active_assignments: m.active_assignments ?? 0,
        teams_approved: m.teams_approved ?? 0,
        volunteers_approved: m.volunteers_approved ?? 0,
        resource_items: m.resource_items ?? 0,
        shelter_capacity: m.shelter_capacity ?? 0,
      },
      null,
      2,
    ),
  );

  if (verifyClean) {
    console.error('\nVerification failed: [DEMO] records still exist. Run supabase/demo/99_demo_cleanup.sql in SQL Editor.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Demo cleanup helper error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
