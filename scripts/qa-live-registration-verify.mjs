// Safe live QA registration verification helper against hosted Edge Function `register-application`.
// Defaults to non-destructive validation checks once the IP rate limit resets.
// Pass `--submit-qa` ONLY after an unassigned approved QA shelter exists and you intend to create labeled QA applications.
import fs from 'node:fs';
import path from 'node:path';

const SUBMIT_QA = process.argv.includes('--submit-qa');
const WITH_NEGATIVES = process.argv.includes('--with-negatives');
const ROLE_ARG = process.argv.find((arg) => arg.startsWith('--roles='));
const ROLE_FILTER = ROLE_ARG
  ? new Set(ROLE_ARG.slice('--roles='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;

function loadEnvLocal() {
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

const env = loadEnvLocal();
const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';
if (!SUPABASE_URL || !ANON_KEY) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local.');
  process.exit(1);
}

const regUrl = `${SUPABASE_URL}/functions/v1/register-application`;
const originHeaders = { apikey: ANON_KEY, Origin: 'http://localhost:5173' };

function makeForm(fields, file = null) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  if (file) form.append('documents', file);
  return form;
}

async function run() {
  const optsRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/list_registration_options`, {
    method: 'POST', headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' }, body: '{}',
  });
  const opts = await optsRes.json();
  console.log(`list_registration_options: HTTP ${optsRes.status} (scopes=${opts.scopes?.length ?? 0}, teams=${opts.teams?.length ?? 0}, shelters=${opts.shelters?.length ?? 0})`);

  const scope = opts.scopes?.[0];
  const team = opts.teams?.[0];
  const shelter = opts.shelters?.[0];

  const badOrigin = await fetch(regUrl, {
    method: 'POST', headers: { apikey: ANON_KEY, Origin: 'https://evil.example' },
    body: makeForm({ requested_role: 'volunteer', email: 'qa@example.invalid', password: 'qa-long-password-1', contact_name: 'QA', phone: '5550100', details: {} }),
  });
  console.log(`Disallowed origin check: HTTP ${badOrigin.status}`);

  if (!SUBMIT_QA || WITH_NEGATIVES) {
    // Probe negative checks; if HTTP 429 is hit, exit cleanly telling operator to wait for window reset.
    const coordBlock = await fetch(regUrl, {
      method: 'POST', headers: originHeaders,
      body: makeForm({
        requested_role: 'coordinator', email: 'qa-coord-block@example.invalid', password: 'qa-long-password-1',
        contact_name: 'QA Block', phone: '5550100', organization_id: scope?.organization_id ?? '', community_id: scope?.community_id ?? '', details: {},
      }),
    });
    console.log(`Public coordinator signup blocked: HTTP ${coordBlock.status} (${(await coordBlock.text()).slice(0, 120)})`);
    if (coordBlock.status === 429) {
      console.log('Rate limit is active on this IP. Wait ~1 hour before submitting live registration tests.');
      return;
    }

    const badPhone = await fetch(regUrl, {
      method: 'POST', headers: originHeaders,
      body: makeForm({
        requested_role: 'volunteer', email: 'qa-badphone@example.invalid', password: 'qa-long-password-1',
        contact_name: 'QA Phone', phone: '123', organization_id: scope?.organization_id ?? '', community_id: scope?.community_id ?? '',
        details: { skills: ['First aid'], availability: 'Weekends', service_area: 'QA' },
      }),
    });
    console.log(`Short phone rejected: HTTP ${badPhone.status}`);

    const badPdf = new File(['NOT_A_PDF'], 'fake.pdf', { type: 'application/pdf' });
    const badMagic = await fetch(regUrl, {
      method: 'POST', headers: originHeaders,
      body: makeForm({
        requested_role: 'rescue_team', email: 'qa-badpdf@example.invalid', password: 'qa-long-password-1',
        contact_name: 'QA Rescue', phone: '5550100', organization_id: scope?.organization_id ?? '', community_id: scope?.community_id ?? '',
        details: { team_name: 'QA Squad', capabilities: ['Swiftwater'], operating_area: 'QA' },
      }, badPdf),
    });
    console.log(`Invalid PDF magic-byte rejected: HTTP ${badMagic.status}`);
  }

  if (!SUBMIT_QA) {
    console.log('Dry validation checks complete. Re-run with `--submit-qa` ONLY when ready to create labeled synthetic QA applications.');
    return;
  }

  const stamp = Date.now().toString().slice(-6);
  const roles = [
    scope && { requested_role: 'coordinator_team', details: { responsibilities: ['manage_alerts'], responsibilities_text: 'QA-SESSION30 alert coverage' } },
    scope && { requested_role: 'rescue_team', file: new File(['%PDF-1.4\n%QA'], 'qa-rescue.pdf', { type: 'application/pdf' }), details: { team_name: `QA-SESSION30 Team ${stamp}`, capabilities: ['Medical'], operating_area: 'QA District' } },
    scope && { requested_role: 'volunteer', details: { skills: ['First aid'], availability: 'Weekends', service_area: 'QA District' } },
    shelter && { requested_role: 'shelter_manager', shelter_id: shelter.id, details: {} },
    scope && { requested_role: 'resource_provider', details: { resource_types: ['Water', 'Medical'], notes: 'QA-SESSION30 provider' } },
    team && { requested_role: 'team_member', team_id: team.id, details: { notes: 'QA-SESSION30 field logistics' } },
  ].filter((entry) => entry && (!ROLE_FILTER || ROLE_FILTER.has(entry.requested_role)));

  console.log(`Submitting up to ${roles.length} labeled QA applications (note: IP rate limit allows 5 submissions per hour per IP):`);
  for (const r of roles) {
    const email = `qa.session30.${r.requested_role}.${stamp}@example.invalid`;
    const res = await fetch(regUrl, {
      method: 'POST', headers: originHeaders,
      body: makeForm({
        requested_role: r.requested_role,
        email,
        password: `QaSession30!${stamp}`,
        contact_name: `QA-SESSION30 ${r.requested_role}`,
        phone: '5550100',
        organization_id: scope?.organization_id ?? '',
        community_id: scope?.community_id ?? '',
        ...(r.shelter_id ? { shelter_id: r.shelter_id } : {}),
        ...(r.team_id ? { team_id: r.team_id } : {}),
        details: r.details,
      }, r.file ?? null),
    });
    const text = await res.text();
    console.log(`  [${r.requested_role}] HTTP ${res.status} -> ${text.slice(0, 140)}`);
  }
}

run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
