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
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')&&f<='202611100002_response_queries.sql').sort();
for(const file of migrations){
 // PGlite has core gen_random_uuid but no pgcrypto extension package; no migration uses pgcrypto functions.
 const sql=(await readFile(new URL(file,root),'utf8')).replace('create extension if not exists pgcrypto;','');
 await db.exec(sql);checks.push(`Applied ${file}`);
}
await db.exec(`insert into auth.users(id) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,6)n;
 insert into public.organizations(id,name,is_approved) values('${uid(10)}','Test organization',true);
 insert into public.communities(id,organization_id,name) values('${uid(11)}','${uid(10)}','Test community'),('${uid(12)}','${uid(10)}','Other community');
 insert into public.memberships(user_id,organization_id,community_id,role,verified_at) values
 ('${uid(1)}','${uid(10)}','${uid(11)}','coordinator',now()),('${uid(2)}','${uid(10)}','${uid(11)}','volunteer',now()),
 ('${uid(3)}','${uid(10)}','${uid(12)}','coordinator',now()),('${uid(4)}','${uid(10)}','${uid(11)}','rescue_team',now()),
 ('${uid(5)}','${uid(10)}','${uid(11)}','volunteer',null);
 insert into public.teams(id,organization_id,community_id,name) values('${uid(20)}','${uid(10)}','${uid(11)}','Verified rescue');
 insert into public.team_members(team_id,user_id,organization_id,community_id) values('${uid(20)}','${uid(4)}','${uid(10)}','${uid(11)}');
 insert into public.resource_inventory(id,organization_id,community_id,provider_id,name,quantity) values('${uid(21)}','${uid(10)}','${uid(11)}','${uid(1)}','Water',10);
 insert into public.shelters(id,organization_id,community_id,name,address,capacity) values('${uid(22)}','${uid(10)}','${uid(11)}','Shelter','Test address',20);`);
const draft={title:'Flooded road',description:'Flood water blocking access to homes.',category:'flood',severity:'high',location:'Test road',reported_at:new Date().toISOString(),people_affected:0,latitude:12,longitude:77,assistance:'Evacuation',contact:{name:'Reporter'}};
const submit={p_id:uid(30),p_community:uid(11),p_report:JSON.stringify(draft),p_documents:'[]'};
await user(2);const incident=await rpc('submit_incident',submit);assert.equal(incident.workflow_status,'submitted');assert.match(incident.reference_number,/^INC-/);
assert.equal((await rpc('submit_incident',submit)).id,incident.id);
await denied(()=>rpc('submit_incident',{...submit,p_id:uid(31),p_report:JSON.stringify({...draft,latitude:91})}),'23514');
assert.equal((await rpc('my_incidents',{p_community:uid(11)})).total,1);
checks.push('Incident persisted, unique reference generated, repeat submission idempotent, invalid coordinates rolled back');
await denied(()=>db.exec(`update public.incidents set status='resolved' where id='${uid(30)}'`),'42501');
await denied(()=>rpc('list_response_matrix',{p_community:uid(11)}),'42501');
await user(3);await denied(()=>rpc('get_response_detail',{p_kind:'incident',p_id:uid(30)}),'42501');
await denied(()=>rpc('list_response_matrix',{p_community:uid(11)}),'42501');
await user(5);await denied(()=>rpc('submit_incident',{...submit,p_id:uid(32)}),'42501');
checks.push('Unverified, non-coordinator, cross-community and direct REST mutations denied');
await user(1);
let detail=await rpc('get_response_detail',{p_kind:'incident',p_id:uid(30)});
const decision=()=>({p_kind:'incident',p_id:uid(30),p_expected:detail.updated_at,p_status:detail.status,p_priority:'critical',p_team:uid(20),p_volunteers:`{${uid(2)}}`,p_shelter:uid(22),p_note:'Reviewed',p_resource:uid(21),p_quantity:4});
await denied(()=>rpc('manage_response',{...decision(),p_status:'resolved'}),'22023');
await denied(()=>rpc('manage_response',{...decision(),p_volunteers:`{${uid(5)}}`}),'22023');
await denied(()=>rpc('manage_response',{...decision(),p_quantity:11}),'22023');
await denied(()=>rpc('manage_response',{...decision(),p_quantity:-1}),'22023');
for(const state of ['under_review','confirmed','assigned','in_progress','resolved','closed']){
 const old=decision();await rpc('manage_response',{...old,p_status:state});
 await denied(()=>rpc('manage_response',old),'40001');
 detail=await rpc('get_response_detail',{p_kind:'incident',p_id:uid(30)});
 assert.equal(detail.status,state);
}
assert.equal(detail.resources[0].quantity,4);assert.equal(detail.team_name,'Verified rescue');assert.equal(detail.shelter_name,'Shelter');assert.deepEqual(detail.volunteer_ids,[uid(2)]);
assert.equal(detail.history.filter(h=>!h.note).length,7);
assert.equal((await rpc('response_options',{p_community:uid(11)})).resources[0].quantity,6);
checks.push('All seven lifecycle states, complete history, verified assignments, shelter and atomic inventory allocation persisted; stale edits and invalid allocations rejected');
await rpc('manage_response',{...decision(),p_quantity:0});
detail=await rpc('get_response_detail',{p_kind:'incident',p_id:uid(30)});
assert.equal(detail.resources.length,0);assert.equal((await rpc('response_options',{p_community:uid(11)})).resources[0].quantity,10);
await rpc('manage_response',{...decision(),p_quantity:4});detail=await rpc('get_response_detail',{p_kind:'incident',p_id:uid(30)});
await user(3);await denied(()=>rpc('manage_response',decision()),'42501');
await user(1,'anon');await denied(()=>rpc('submit_incident',submit),'42501');await user(1);
checks.push('Allocation release restores inventory; foreign coordinator writes and anonymous submissions denied');
assert.equal((await rpc('list_response_matrix',{p_community:uid(11),p_search:'Flooded',p_priority:'critical',p_status:'closed'})).total,1);
assert.equal((await rpc('list_response_matrix',{p_community:uid(11),p_search:'nonexistent'})).total,0);
assert.equal((await rpc('list_response_matrix',{p_community:uid(11),p_page:1})).records.length,0);
await db.exec('reset role;');
await db.exec(`insert into public.help_requests(id,organization_id,community_id,request_type,urgency,phone,public_reference,tracking_token_hash,idempotency_key) values('${uid(40)}','${uid(10)}','${uid(11)}','rescue','critical','1234567890','HELP-TEST','secret-hash','test-key');`);
await user(1);let help=await rpc('get_response_detail',{p_kind:'help',p_id:uid(40)});
await rpc('manage_response',{...decision(),p_kind:'help',p_id:help.id,p_expected:help.updated_at,p_status:'verified',p_resource:null,p_quantity:0});
help=await rpc('get_response_detail',{p_kind:'help',p_id:uid(40)});assert.equal(help.status,'verified');
const listed=await rpc('list_response_matrix',{p_community:uid(11)});assert.equal(listed.total,2);assert(!JSON.stringify(listed).includes('secret-hash'));assert(!JSON.stringify(listed).includes('1234567890'));
checks.push('Unified incident/help query, literal search, filters, pagination and public-help status sync verified; list excludes contacts and tracking secrets');
await user(2);
const path=`${uid(2)}/${uid(33)}/photo`;
await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['incident-attachments',path]);
await rpc('submit_incident',{...submit,p_id:uid(33),p_documents:JSON.stringify([{path,name:'photo.png'}])});
assert.equal((await db.query('select name from storage.objects')).rows.length,1);
await user(3);assert.equal((await db.query('select name from storage.objects')).rows.length,0);
await user(2);await denied(()=>db.exec(`insert into public.response_history(incident_id,status) values('${uid(30)}','forged')`),'42501');
await db.exec(`reset role;update public.memberships set account_status='suspended' where user_id='${uid(2)}';`);
await user(2);await denied(()=>rpc('get_response_detail',{p_kind:'incident',p_id:uid(33)}),'42501');assert.equal((await db.query('select name from storage.objects')).rows.length,0);
checks.push('Private attachment linkage/read permissions, suspended access denial and immutable history verified against SQL roles');
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});
await writeFile(new URL('../../verification/session23-database.json',import.meta.url),JSON.stringify({engine:'Local PGlite; Auth/Storage test doubles; pgcrypto extension statement skipped',checks},null,2));
console.log(checks.join('\n'));
}catch(e){console.error(JSON.stringify({message:e.message,code:e.code,where:e.where,position:e.position,query:e.query},null,2));process.exitCode=1;}finally{await db.close();}

