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
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')&&f<='202611100006_inventory_shelter_queries.sql').sort();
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
const draft={title:'Flooded road',description:'Flood water blocking access to homes.',category:'flood',severity:'high',location:'Test road',reported_at:new Date().toISOString(),people_affected:2};
await user(2);for(const n of [30,31])await rpc('submit_incident',{p_id:uid(n),p_community:uid(11),p_report:JSON.stringify(draft)});
const resourceData={name:'Drinking water',category:'water',provider_id:uid(6),total_quantity:10,unit:'bottles',location:'Depot',expires_on:'2080-01-01',availability:'available',low_stock_threshold:3};
const save={p_id:uid(60),p_community:uid(11),p_expected:null,p_data:JSON.stringify(resourceData)};
await user(6);let resource=await rpc('save_resource',save);assert.equal(resource.quantity,10);assert.equal(resource.total_quantity,10);
await denied(()=>rpc('save_resource',{...save,p_id:uid(61),p_data:JSON.stringify({...resourceData,total_quantity:-1})}),'22023');
let list=await rpc('list_inventory',{p_community:uid(11),p_search:'Drinking',p_category:'water'});assert.equal(list.total,1);assert.equal(list.records[0].remaining_quantity,10);
await user(7);assert.equal((await rpc('list_inventory',{p_community:uid(11)})).total,0);
await denied(()=>rpc('inventory_detail',{p_id:uid(60)}),'42501');await denied(()=>rpc('save_resource',{...save,p_expected:resource.updated_at}),'42501');
await user(3);await denied(()=>rpc('list_inventory',{p_community:uid(11)}),'42501');
await user(6);await denied(()=>db.exec(`update public.resource_inventory set quantity=999 where id='${uid(60)}'`),'42501');
checks.push('Resources persisted; provider ownership, cross-community isolation, search/filter and direct-write protection verified');
await user(1);
// Concurrent client submissions; PGlite serializes engine execution (not a multi-backend lock-wait test).
const contenders=await Promise.allSettled([30,31].map(n=>rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:uid(n),p_quantity:7,p_expected:null})));
assert.equal(contenders.filter(r=>r.status==='fulfilled').length,1);assert.equal(contenders.filter(r=>r.status==='rejected').length,1);
let detail=await rpc('inventory_detail',{p_id:uid(60)});assert.equal(detail.resource.remaining_quantity,3);assert.equal(detail.resource.allocated_quantity,7);
const a=detail.allocations[0];const other=a.target_id===uid(30)?uid(31):uid(30);
await denied(()=>rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:other,p_quantity:-1}),'22023');
await user(6);await denied(()=>rpc('save_resource',{...save,p_expected:resource.updated_at}),'40001');
await denied(()=>rpc('save_resource',{...save,p_expected:detail.resource.updated_at,p_data:JSON.stringify({...resourceData,total_quantity:6})}),'22023');
await denied(()=>rpc('save_resource',{...save,p_expected:detail.resource.updated_at,p_data:JSON.stringify({...resourceData,unit:'litres'})}),'22023');
resource=await rpc('save_resource',{...save,p_expected:detail.resource.updated_at,p_data:JSON.stringify({...resourceData,total_quantity:20})});assert.equal(resource.quantity,13);
await user(1);await rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:other,p_quantity:5});
await user(7);await denied(()=>rpc('fulfil_allocation',{p_id:a.id,p_expected:a.updated_at,p_fulfilled:4}),'42501');
await user(6);await rpc('fulfil_allocation',{p_id:a.id,p_expected:a.updated_at,p_fulfilled:4});
detail=await rpc('inventory_detail',{p_id:uid(60)});let first=detail.allocations.find(x=>x.id===a.id);assert.equal(detail.resource.remaining_quantity,8);assert.equal(detail.resource.fulfilled_quantity,4);
await denied(()=>rpc('fulfil_allocation',{p_id:a.id,p_expected:first.updated_at,p_fulfilled:3}),'22023');
await denied(()=>rpc('fulfil_allocation',{p_id:a.id,p_expected:first.updated_at,p_fulfilled:8}),'22023');
await user(1);await denied(()=>rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:a.target_id,p_quantity:0,p_expected:first.updated_at}),'22023');
await rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:a.target_id,p_quantity:4,p_expected:first.updated_at});
detail=await rpc('inventory_detail',{p_id:uid(60)});assert.equal(detail.resource.remaining_quantity,11);assert.equal(detail.resource.allocated_quantity,9);assert(detail.history.some(h=>h.action==='fulfilled'));assert(detail.history.some(h=>h.action==='released'));
checks.push('Two competing allocation submissions cannot over-allocate; totals, reservations, cumulative fulfilment, release floors and stale stock edits verified');
await user(6);resource=await rpc('save_resource',{...save,p_expected:detail.resource.updated_at,p_data:JSON.stringify({...resourceData,total_quantity:20,expires_on:'2020-01-01'})});
await user(1);await denied(()=>rpc('allocate_resource',{p_resource:uid(60),p_kind:'help',p_target:uid(40),p_quantity:1}),'22023');
assert.equal((await rpc('list_inventory',{p_community:uid(11),p_status:'expired'})).total,1);
await user(6);resource=await rpc('save_resource',{...save,p_expected:resource.updated_at,p_data:JSON.stringify({...resourceData,total_quantity:20})});
await user(1);let incident=await rpc('get_response_detail',{p_kind:'incident',p_id:uid(31)});
await rpc('manage_response',{p_kind:'incident',p_id:incident.id,p_expected:incident.updated_at,p_status:'under_review',p_priority:'high',p_team:null,p_volunteers:'{}',p_shelter:null,p_resource:uid(60),p_quantity:6});
detail=await rpc('inventory_detail',{p_id:uid(60)});assert.equal(detail.resource.remaining_quantity,20-detail.allocations.reduce((n,a)=>n+a.quantity,0));
await rpc('allocate_resource',{p_resource:uid(60),p_kind:'shelter',p_target:uid(22),p_quantity:2});
detail=await rpc('inventory_detail',{p_id:uid(60)});assert(detail.allocations.some(a=>a.kind==='shelter'));assert.equal(detail.resource.remaining_quantity+detail.resource.allocated_quantity,20);
checks.push('Expired stock rejected; Response Matrix shares one stock ledger without double deduction; shelter allocations supported');
const releasable=detail.allocations.find(a=>a.kind==='incident'&&a.fulfilled_quantity===0);
await db.exec(`reset role;update public.incidents set workflow_status='closed',status='resolved' where id='${releasable.target_id}';`);await user(1);
await denied(()=>rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:releasable.target_id,p_quantity:releasable.quantity+1,p_expected:releasable.updated_at}),'22023');
await rpc('allocate_resource',{p_resource:uid(60),p_kind:'incident',p_target:releasable.target_id,p_quantity:0,p_expected:releasable.updated_at});
assert.equal((await rpc('inventory_detail',{p_id:uid(60)})).resource.remaining_quantity,detail.resource.remaining_quantity+releasable.quantity);
checks.push('Closed operations reject increased allocations but allow safe release of unfulfilled stock');
await user(5);let shelters=await rpc('list_shelters',{p_community:uid(11)});assert.equal(shelters.total,1);let shelter=shelters.records[0];
const shelterData={name:'Test shelter',address:'Test road 1',capacity:20,occupancy:15,status:'open',latitude:12,longitude:77,contact_person:'Manager',contact_phone:'1234567890',facilities:['Water','Medical room'],accessibility:'Step-free entrance'};
let sargs={p_id:uid(22),p_expected:shelter.updated_at,p_data:JSON.stringify(shelterData)};
await denied(()=>rpc('save_shelter',{...sargs,p_data:JSON.stringify({...shelterData,capacity:30})}),'42501');
await denied(()=>rpc('save_shelter',{...sargs,p_data:JSON.stringify({...shelterData,occupancy:21})}),'22023');
await denied(()=>db.exec(`update public.shelters set occupancy=99 where id='${uid(22)}'`),'42501');
shelter=await rpc('save_shelter',sargs);sargs={...sargs,p_expected:shelter.updated_at};
await denied(()=>rpc('save_shelter',{...sargs,p_data:JSON.stringify({...shelterData,status:'closed'})}),'22023');
await denied(()=>rpc('save_shelter',{...sargs,p_data:JSON.stringify({...shelterData,latitude:91})}),'23514');
assert.equal((await rpc('list_shelters',{p_community:uid(11)})).records[0].available_spaces,5);
await user(8);await denied(()=>rpc('save_shelter',sargs),'42501');await denied(()=>rpc('shelter_events',{p_id:uid(22)}),'42501');
await user(1);await denied(()=>rpc('save_shelter',{...sargs,p_data:JSON.stringify({...shelterData,capacity:10})}),'22023');
shelter=await rpc('save_shelter',{...sargs,p_data:JSON.stringify({...shelterData,capacity:25})});
await user(5);await denied(()=>rpc('save_shelter',sargs),'40001');
assert.equal((await rpc('shelter_events',{p_id:uid(22)})).records.length,2);
await rpc('save_shelter',{...sargs,p_expected:shelter.updated_at,p_data:JSON.stringify({...shelterData,capacity:25,occupancy:0,status:'closed'})});
assert.equal((await rpc('list_shelters',{p_community:uid(11)})).records[0].available_spaces,0);
await user(1,'anon');await denied(()=>rpc('list_inventory',{p_community:uid(11)}),'42501');
checks.push('Own-shelter access, private contact/coordinates, approved capacity, over-occupancy/closure rejection, coordinator-only capacity changes, stale writes and occupancy history verified');
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});
await writeFile(new URL('../../verification/session25-database.json',import.meta.url),JSON.stringify({engine:'Disposable PGlite with Auth/Storage stubs. Concurrent client calls are engine-serialized, not a production PostgreSQL lock-wait test.',checks},null,2));console.log(checks.join('\n'));
}catch(e){console.error(JSON.stringify({message:e.message,stack:e.stack,code:e.code,where:e.where,position:e.position,query:e.query?.slice(Math.max(0,Number(e.position)-300),Number(e.position)+300)},null,2));process.exitCode=1;}finally{await db.close();}
