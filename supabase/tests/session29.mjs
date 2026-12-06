// Disposable PostgreSQL engine. Auth/Storage schemas are test doubles, not hosted Supabase.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();const checks=[];
const root=new URL('../migrations/',import.meta.url);
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function user(n,role='authenticated'){await db.exec(`reset role; select set_config('test.uid','${uid(n)}',false); set role ${role};`);}
async function rpc(name,args){const vals=Object.values(args);return (await db.query(`select to_jsonb(public.${name}(${Object.keys(args).map((key,i)=>`${key}=>$${i+1}`).join(',')})) as value`,vals)).rows[0].value;}
async function denied(fn,code){await assert.rejects(fn,e=>!code||e.code===code);}
try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner_id text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;
create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;`);
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')).sort();
for(const file of migrations){
 // PGlite has core gen_random_uuid but no pgcrypto extension package; no migration uses pgcrypto functions.
 const sql=(await readFile(new URL(file,root),'utf8')).replace('create extension if not exists pgcrypto;','');
 await db.exec(sql);checks.push(`Applied ${file}`);
}
await db.exec(`insert into auth.users(id) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,8)n;
 insert into public.organizations(id,name,is_approved) values('${uid(10)}','Test organization',true);
 insert into public.communities(id,organization_id,name) values('${uid(11)}','${uid(10)}','Test community'),('${uid(12)}','${uid(10)}','Other community');
 insert into public.memberships(user_id,organization_id,community_id,role,verified_at) values
 ('${uid(1)}','${uid(10)}','${uid(11)}','coordinator',now()),('${uid(2)}','${uid(10)}','${uid(11)}','volunteer',now()),
 ('${uid(3)}','${uid(10)}','${uid(12)}','coordinator',now()),('${uid(4)}','${uid(10)}','${uid(11)}','rescue_team',now()),
 ('${uid(5)}','${uid(10)}','${uid(11)}','volunteer',null);
 insert into public.teams(id,organization_id,community_id,name) values('${uid(20)}','${uid(10)}','${uid(11)}','Verified rescue');
 insert into public.team_members(team_id,user_id,organization_id,community_id) values('${uid(20)}','${uid(4)}','${uid(10)}','${uid(11)}');
 insert into public.resource_inventory(id,organization_id,community_id,provider_id,name,quantity) values('${uid(21)}','${uid(10)}','${uid(11)}','${uid(1)}','Water',10);
 insert into public.shelters(id,organization_id,community_id,name,address,capacity) values('${uid(22)}','${uid(10)}','${uid(11)}','Shelter','Test address',20);
 update public.teams set leader_id='${uid(4)}' where id='${uid(20)}';`);
await db.exec(`insert into public.memberships(user_id,organization_id,community_id,role,verified_at) values
 ('${uid(6)}','${uid(10)}','${uid(11)}','resource_provider',now()),('${uid(7)}','${uid(10)}','${uid(11)}','resource_provider',now()),
 ('${uid(5)}','${uid(10)}','${uid(11)}','shelter_manager',now()),('${uid(8)}','${uid(10)}','${uid(11)}','shelter_manager',now());
 update public.shelters set manager_id='${uid(5)}',is_approved=true where id='${uid(22)}';
 insert into public.shelters(id,organization_id,community_id,manager_id,name,address,capacity,is_approved) values('${uid(23)}','${uid(10)}','${uid(11)}','${uid(8)}','Other shelter','Other address',10,true);
 insert into public.help_requests(id,organization_id,community_id,request_type,urgency) values('${uid(40)}','${uid(10)}','${uid(11)}','water','high');`);



await db.exec(`insert into public.incidents(id,organization_id,community_id,reporter_id,category,severity,title,workflow_status,created_at) values
('${uid(300)}','${uid(10)}','${uid(11)}','${uid(2)}','flood','critical','Flood A','in_progress','2026-01-10T00:00Z'),
('${uid(301)}','${uid(10)}','${uid(11)}','${uid(2)}','fire','high','Fire B','resolved','2026-01-10T00:00Z'),
('${uid(302)}','${uid(10)}','${uid(11)}','${uid(2)}','flood','low','Flood C','submitted','2026-01-11T23:59Z'),
('${uid(303)}','${uid(10)}','${uid(11)}','${uid(2)}','other','medium','Other D','closed','2026-02-01T00:00Z'),
('${uid(304)}','${uid(10)}','${uid(12)}','${uid(3)}','flood','critical','Other community','submitted','2026-01-10T00:00Z');
insert into public.help_requests(id,organization_id,community_id,request_type,urgency,stage,created_at) values
('${uid(305)}','${uid(10)}','${uid(11)}','water','high','received','2026-01-10'),('${uid(306)}','${uid(10)}','${uid(11)}','food','low','provided','2026-01-11');
insert into public.operational_assignments(id,organization_id,community_id,incident_id,volunteer_id,priority,instructions,status,created_by,created_at) values
('${uid(310)}','${uid(10)}','${uid(11)}','${uid(300)}','${uid(2)}','critical','Test task instructions','completed','${uid(1)}','2026-01-10'),
('${uid(311)}','${uid(10)}','${uid(11)}','${uid(301)}','${uid(2)}','high','Test task instructions','completed','${uid(1)}','2026-01-10');
insert into public.assignment_history(assignment_id,status,created_at) values
('${uid(310)}','accepted','2026-01-10T00:10Z'),('${uid(310)}','accepted','2026-01-10T00:15Z'),('${uid(311)}','accepted','2026-01-10T00:30Z'),('${uid(311)}','accepted','2026-01-09T00:00Z');
update public.teams set verification_status='approved',availability='available' where id='${uid(20)}';
insert into public.resource_inventory(id,organization_id,community_id,provider_id,name,category,unit,quantity) values
('${uid(320)}','${uid(10)}','${uid(11)}','${uid(6)}','Rice','food','kg',20),('${uid(321)}','${uid(10)}','${uid(11)}','${uid(6)}','Food kits','food','boxes',10);
insert into public.response_links(id,incident_id) values('${uid(322)}','${uid(300)}');
insert into public.response_allocations(link_id,resource_id,quantity,fulfilled_quantity) values('${uid(322)}','${uid(320)}',5,2);
insert into public.shelters(id,organization_id,community_id,name,address,capacity,occupancy,status,is_approved) values('${uid(330)}','${uid(10)}','${uid(11)}','Capacity QA','QA address',10,7,'limited',true),('${uid(331)}','${uid(10)}','${uid(11)}','Closed QA','QA address',5,0,'closed',true);`);
await db.exec(`update public.resource_inventory set expires_on='2025-01-01' where id='${uid(321)}';
insert into public.emergency_alerts(id,organization_id,community_id,title,description,category,severity,affected_location,issuing_authority,created_by,status,created_at,expires_at) values
('${uid(340)}','${uid(10)}','${uid(11)}','Current critical warning','Current critical warning details','flood','critical','QA river','QA authority','${uid(1)}','published','2026-01-01','2080-01-01'),
('${uid(341)}','${uid(10)}','${uid(11)}','Expired critical warning','Expired critical warning details','flood','critical','QA river','QA authority','${uid(1)}','published','2026-01-01','2026-02-01'),
('${uid(342)}','${uid(10)}','${uid(11)}','Draft critical warning','Draft critical warning details','flood','critical','QA river','QA authority','${uid(1)}','draft','2026-01-01',null);`);
const args={p_community:uid(11),p_from:'2026-01-01',p_to:'2026-01-31'};
await user(1);let a=await rpc('operational_analytics',args);
assert.equal(a.metrics.incidents,3);assert.equal(a.metrics.active_incidents,2);assert.equal(a.metrics.resolved_incidents,1);assert.equal(a.metrics.closed_incidents,0);assert.equal(a.metrics.help_requests,2);
assert.equal(a.metrics.response_minutes,20);assert.equal(a.metrics.response_sample,2);assert.equal(a.metrics.response_excluded,1);assert.equal(a.metrics.volunteer_participants,1);assert.equal(a.metrics.teams_available,1);
assert.deepEqual(a.charts.categories,[{label:'fire',value:1},{label:'flood',value:2}]);assert.equal(a.charts.trend.length,2);assert.equal(a.bucket,'day');assert.equal(a.charts.assignments.find(r=>r.label==='completed').value,2);
const kg=a.charts.resources.find(r=>r.category==='food'&&r.unit==='kg'),boxes=a.charts.resources.find(r=>r.category==='food'&&r.unit==='boxes');assert.deepEqual(kg,{category:'food',unit:'kg',total:20,allocated:5,fulfilled:2,remaining:15,usable:15});assert.equal(boxes.total,10);assert.equal(boxes.allocated,0);assert.equal(boxes.usable,0);assert.equal(a.command.critical_alert_count,1);assert.equal(a.command.pending_help,2);assert.equal(a.command.unassigned_incidents,2);
assert.equal(a.metrics.shelter_capacity,40);assert.equal(a.metrics.shelter_occupied,7);assert.equal(a.charts.shelters.find(r=>r.label==='closed').capacity,5);
assert(!JSON.stringify(a).includes('phone'));assert(!JSON.stringify(a).includes('reporter_details'));assert(!JSON.stringify(a).includes('tracking_token'));
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});await writeFile(new URL('../../verification/session29-analytics-fixture.json',import.meta.url),JSON.stringify(a,null,2));
checks.push('Exact aggregate fixtures: 3 incidents, 2 active, 1 resolved, 2 help requests, first-acceptance mean 20 minutes across 2 incidents; duplicate/negative histories excluded; distinct volunteer participation');
await db.exec('reset role');const raw=(await db.query(`select count(*)::int n from public.incidents where community_id=$1 and created_at>='2026-01-01' and created_at<'2026-02-01'`,[uid(11)])).rows[0].n;assert.equal(a.metrics.incidents,raw);
const stock=(await db.query('select quantity,total_quantity from public.resource_inventory where id=$1',[uid(320)])).rows[0];assert.equal(kg.remaining,stock.quantity);assert.equal(kg.total,stock.total_quantity);
const cap=(await db.query("select sum(capacity)::int capacity,sum(occupancy)::int occupied from public.shelters where community_id=$1 and is_approved and status in ('open','limited')",[uid(11)])).rows[0];assert.equal(a.metrics.shelter_capacity,cap.capacity);assert.equal(a.metrics.shelter_occupied,cap.occupied);
checks.push('Analytics reconciled with independent SQL counts, stock quantities and approved intake capacity; units kept separate and closed capacity excluded from available intake');
await user(1);let all=await rpc('operational_analytics',{p_community:uid(11)});assert.equal(all.metrics.incidents,4);assert.equal(all.metrics.closed_incidents,1);assert.equal(all.bucket,'month');
let empty=await rpc('operational_analytics',{p_community:uid(11),p_from:'2025-01-01',p_to:'2025-01-02'});assert.equal(empty.metrics.incidents,0);assert.equal(empty.metrics.response_minutes,null);assert.equal(empty.charts.categories.length,0);assert.equal(empty.metrics.shelter_capacity,40);
await denied(()=>rpc('operational_analytics',{...args,p_to:'2025-01-01'}),'22023');await denied(()=>rpc('operational_analytics',{...args,p_from:null}),'22023');await denied(()=>rpc('operational_analytics',{...args,p_to:'2080-01-01'}),'22023');
for(const n of [2,4,5,6,7]){await user(n);await denied(()=>rpc('operational_analytics',args),'42501');}
await user(3);await denied(()=>rpc('operational_analytics',args),'42501');await user(1,'anon');await denied(()=>rpc('operational_analytics',args),'42501');
await user(2);assert.equal((await rpc('workspace_summary',{p_community:uid(11)})).community,'Test community');await denied(()=>rpc('workspace_summary',{p_community:uid(12)}),'42501');
await db.exec(`reset role;update public.memberships set account_status='suspended' where user_id='${uid(1)}';`);await user(1);await denied(()=>rpc('operational_analytics',args),'42501');
checks.push('Inclusive UTC boundaries, all-time/month buckets, empty/null results, current snapshot independence, invalid dates, coordinator/community/anonymous/suspension permissions');
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});await writeFile(new URL('../../verification/session29-database.json',import.meta.url),JSON.stringify({engine:'Isolated PGlite PostgreSQL',checks},null,2));console.log(JSON.stringify({checks}));
}finally{await db.close();}
