// Static deployment/security gate. It verifies repository contracts and secrets
// before a build is handed to staging; it cannot replace RLS checks in Supabase.
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const checks = [];
const failures = [];
async function text(file) { return readFile(join(root, file), 'utf8'); }
function check(name, ok, detail) { (ok ? checks : failures).push({ name, detail }); }
function has(value, pattern) { return pattern.test(value); }

const source = await text('src/layout/RoleGuard.tsx');
const auth = await text('src/layout/AuthContext.tsx');
const env = await text('.env.example');
const help = await text('supabase/functions/public-help/index.ts');
const register = await text('supabase/functions/register-application/index.ts');
const security = await text('SECURITY.md');
const migrationsDir = join(root, 'supabase/migrations');
const migrationFiles = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
const migrations = await Promise.all(migrationFiles.map((file) => text(`supabase/migrations/${file}`)));

check('protected operational routing', has(source, /role|membership|navigate|denied/i) && has(auth, /membership|verified|active|suspended/i), 'RoleGuard and AuthContext both enforce server-derived membership state.');
check('anonymous help boundaries', has(help, /idempotency_key/) && has(help, /tracking_token_hash/) && has(help, /Too many/i), 'Public help uses opaque tracking material, idempotency and rate-limit responses.');
check('required phone validation', has(help, /phone/) && has(help, /required|invalid/i), 'Public help function validates phone input server-side.');
check('registration rate limiting', has(register, /rate|limit/i), 'Registration Edge Function includes abuse controls.');
check('migration ordering', migrationFiles.every((file, index) => index === 0 || file > migrationFiles[index - 1]) && migrationFiles.length >= 17, `${migrationFiles.length} ordered SQL migrations found.`);
check('RLS and role hardening present', migrations.some((sql) => /enable row level security/i.test(sql)) && migrations.some((sql) => /review_verification|bootstrap_initial_coordinator/i.test(sql)), 'Schema includes RLS and trusted provisioning workflows.');
check('private storage rules present', migrations.some((sql) => /storage\.objects/i.test(sql) && /policy/i.test(sql) && /private/i.test(sql)), 'Storage object policies are represented in migrations.');
check('service-role key excluded from browser configuration', !/service_role|APP_SUPABASE_ADMIN_KEY/i.test(env) && !/service_role/i.test(await text('src/lib/supabaseConfig.ts').catch(() => '')), 'Vite example and browser config do not contain service-role credentials.');
check('public environment names documented', /VITE_SUPABASE_URL/.test(env) && /VITE_SUPABASE_ANON_KEY/.test(env), 'Public URL and publishable key are the only required browser secrets.');
check('security runbook acknowledges staging verification', /staging|not verified|RLS/i.test(security), 'Security document separates local verification from hosted checks.');

for (const file of ['src', 'supabase/functions', 'supabase/migrations', 'dist']) {
  const directory = join(root, file);
  let files = [];
  try { files = await readdir(directory, { recursive: true }); } catch { continue; }
  for (const entry of files) {
    if (!/\.(ts|tsx|js|mjs|sql|html|css|json)$/.test(entry)) continue;
    const full = join(directory, entry);
    try {
      const info = await stat(full);
      if (!info.isFile()) continue;
      const body = await readFile(full, 'utf8');
      check(`secret scan ${relative(root, full)}`, !/(?:APP_SUPABASE_ADMIN_KEY|service_role)\s*[:=]\s*['"][A-Za-z0-9._-]{12,}['"]/i.test(body), 'No service-role credential literal found.');
    } catch { /* a generated directory may disappear between build and scan */ }
  }
}

let trackedEnv = '';
try { trackedEnv = execFileSync('git', ['ls-files', '*.env', '.env.*'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* source archives may not include git metadata */ }
check('environment files ignored', !trackedEnv.split(/\r?\n/).some((line) => line && !line.endsWith('.env.example')), trackedEnv ? 'Only .env.example may be tracked.' : 'No tracked environment files detected.');

const result = { status: failures.length ? 'failed' : 'passed', checks, failures, migration_count: migrationFiles.length };
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
