import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration=readFileSync(resolve(process.cwd(),'supabase/migrations/202611060006_public_help_tracking.sql'),'utf8');
const edge=readFileSync(resolve(process.cwd(),'supabase/functions/public-help/index.ts'),'utf8');

describe('public help backend security contract',()=>{
  it('keeps anonymous writes behind the Edge Function and keeps private tables behind RLS',()=>{
    expect(migration).toMatch(/alter table public\.help_request_documents enable row level security/i);
    expect(migration).toMatch(/alter table public\.help_request_notifications enable row level security/i);
    expect(migration).toMatch(/public_help_open boolean not null default false/i);
    expect(migration).toMatch(/values\('help-request-photos','help-request-photos',false/i);
    expect(migration).not.toMatch(/create policy\s+\w+\s+on public\.help_requests for select to anon/i);
    expect(migration).not.toMatch(/create policy\s+\w+\s+on storage\.objects for select to anon/i);
    expect(edge).toMatch(/Deno\.env\.get\('APP_SUPABASE_ADMIN_KEY'\)/);
    expect(edge).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"`]/);
  });
  it('requires phone validation, rate limits traffic and makes submission idempotent',()=>{
    expect(edge).toMatch(/phoneDigits\.length<7\|\|phoneDigits\.length>15/);
    expect(edge).toMatch(/consume\('submit',10\)/);
    expect(edge).toMatch(/consume\('track',20\)/);
    expect(edge).toMatch(/\.eq\('idempotency_key',idempotencyKey\)/);
    expect(edge).toMatch(/tracking_token_hash:tokenHash/);
  });
  it('hashes tracking secrets and returns only a safe tracking projection',()=>{
    expect(edge).toMatch(/sha256\(`\$\{trackingPepper\}:\$\{token\}`\)/);
    expect(migration).toMatch(/p_reference text,p_token_hash text/);
    expect(migration).toMatch(/'reference',h\.public_reference,'status',h\.public_status,'submitted_at',h\.created_at/);
    expect(migration).not.toMatch(/'precise_location'|'phone'|'requester_name'.{0,80}track_public_help_request/s);
    expect(edge).toMatch(/email intentionally omits the requester’s phone and exact location\./i);
  });
});
