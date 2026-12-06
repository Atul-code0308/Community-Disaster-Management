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
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')&&f<='202611100004_assignment_queries_and_matrix.sql').sort();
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
 insert into public.shelters(id,organization_id,community_id,name,address,capacity) values('${uid(22)}','${uid(10)}','${uid(11)}','Shelter','Test address',20);
 update public.teams set leader_id='${uid(4)}' where id='${uid(20)}';`);
const draft={title:'Flooded road',description:'Flood water blocking access to homes.',category:'flood',severity:'high',location:'Test road',reported_at:new Date().toISOString(),people_affected:2,latitude:12,longitude:77,assistance:'Evacuation'};
await user(2);await rpc('submit_incident',{p_id:uid(30),p_community:uid(11),p_report:JSON.stringify(draft)});
await rpc('submit_incident',{p_id:uid(31),p_community:uid(11),p_report:JSON.stringify({...draft,title:'Second incident'})});
const offer={p_id:uid(50),p_kind:'incident',p_target:uid(30),p_team:uid(20),p_volunteer:null,p_priority:'high',p_instructions:'Check the flooded road and report safe access routes.'};
await user(1);await denied(()=>rpc('create_assignment',offer),'22023');
await user(4);let roster=await rpc('responder_roster',{p_community:uid(11)});assert.equal(roster.teams[0].verification_status,'pending');assert.equal(roster.teams[0].can_edit,true);
await denied(()=>rpc('review_rescue_team',{p_team:uid(20),p_status:'approved'}),'42501');
await rpc('save_responder_profile',{p_community:uid(11),p_team:uid(20),p_skills:'{water_rescue,first_aid}',p_area:'Northern district',p_availability:'available'});
await user(1);await rpc('review_rescue_team',{p_team:uid(20),p_status:'approved'});
let team=await rpc('create_assignment',offer);assert.equal(team.status,'offered');assert.equal((await rpc('create_assignment',offer)).id,team.id);
await denied(()=>rpc('create_assignment',{...offer,p_id:uid(51),p_target:uid(31)}),'22023');
await denied(()=>rpc('create_assignment',{...offer,p_id:uid(51)}),'22023');
checks.push('Pending rescue teams denied; only coordinators approve; eligible offer persisted; idempotent retry and duplicate/overlapping offers enforced');
await user(2);
await denied(()=>rpc('save_responder_profile',{p_community:uid(11),p_team:uid(20),p_skills:'{}',p_area:'x',p_availability:'available'}),'42501');
await rpc('save_responder_profile',{p_community:uid(11),p_team:null,p_skills:'{first_aid,driving}',p_area:'East district',p_availability:'available'});
roster=await rpc('responder_roster',{p_community:uid(11)});assert.equal(roster.teams.length,0);assert.equal(roster.volunteers.length,1);assert.equal(roster.volunteers[0].eligible,true);
await user(1);let volunteer=await rpc('create_assignment',{...offer,p_id:uid(52),p_team:null,p_volunteer:uid(2)});
await denied(()=>rpc('create_assignment',{...offer,p_id:uid(53),p_team:null,p_volunteer:uid(5)}),'22023');
await user(2);assert.equal((await rpc('list_assignments',{p_community:uid(11)})).records.length,1);
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'accepted'}),'42501');
await denied(()=>db.exec(`update public.operational_assignments set status='completed' where id='${team.id}'`),'42501');
await denied(()=>db.exec(`insert into public.assignment_history(assignment_id,status) values('${team.id}','forged')`),'42501');
await user(3);await denied(()=>rpc('list_assignments',{p_community:uid(11)}),'42501');
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'cancelled',p_note:'Foreign user'}),'42501');
checks.push('Volunteer self-only profile/skills/availability persist; unavailable/unverified eligibility, foreign assignment writes, cross-tenant reads, direct table writes and history forgery denied');
await user(4);let listing=await rpc('list_assignments',{p_community:uid(11)});assert.equal(listing.records.length,1);assert.equal(listing.records[0].location,'Test road');
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'completed',p_note:'Skip acceptance'}),'22023');
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'accepted',p_priority:'low'}),'42501');
team=await rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'accepted'});
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'in_progress'}),'40001');
team=await rpc('update_assignment',{p_id:team.id,p_version:2,p_status:'in_progress',p_note:'Assessing access.'});
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:3,p_status:'completed'}),'22023');
team=await rpc('update_assignment',{p_id:team.id,p_version:3,p_status:'completed',p_note:'Access checked; coordinator informed.'});
listing=await rpc('list_assignments',{p_community:uid(11),p_filter:'history'});assert.equal(listing.completed_count,1);assert.equal(listing.records[0].history.length,4);
assert.equal((await rpc('list_assignments',{p_community:uid(11),p_page:1,p_filter:'all'})).records.length,0);
await user(2);volunteer=await rpc('update_assignment',{p_id:volunteer.id,p_version:1,p_status:'declined',p_note:'Unable to travel.'});
await user(1);let detail=await rpc('get_response_detail',{p_kind:'incident',p_id:uid(30)});assert.equal(detail.team_id,null);assert.deepEqual(detail.volunteer_ids,[]);
checks.push('Accept/start/complete sequence, decline reason, responsible-user history, stale-version conflicts, completed activities and matrix terminal-state projections verified');
await user(4);await rpc('save_responder_profile',{p_community:uid(11),p_team:uid(20),p_skills:'{water_rescue}',p_area:'North',p_availability:'off_duty'});
await user(1);await denied(()=>rpc('create_assignment',{...offer,p_id:uid(54),p_target:uid(31)}),'22023');
await user(2);await rpc('save_responder_profile',{p_community:uid(11),p_team:null,p_skills:'{driving}',p_area:'East',p_availability:'off_duty'});
await user(1);await denied(()=>rpc('create_assignment',{...offer,p_id:uid(54),p_target:uid(31),p_team:null,p_volunteer:uid(2)}),'22023');
await user(4);await rpc('save_responder_profile',{p_community:uid(11),p_team:uid(20),p_skills:'{water_rescue}',p_area:'North',p_availability:'available'});
await user(1);team=await rpc('create_assignment',{...offer,p_id:uid(54),p_target:uid(31)});
await rpc('review_rescue_team',{p_team:uid(20),p_status:'suspended'});
await user(4);assert.equal((await rpc('list_assignments',{p_community:uid(11)})).records.length,0);
await denied(()=>rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'accepted'}),'42501');
await user(1);team=await rpc('update_assignment',{p_id:team.id,p_version:1,p_status:'cancelled',p_note:'Team suspended.'});
checks.push('Off-duty availability blocks new offers, suspended teams cannot act, coordinators can cancel with a reason');
// Matrix controls create offers in the same transaction, with rollback if a later inventory check fails.
await rpc('review_rescue_team',{p_team:uid(20),p_status:'approved'});
await db.exec('reset role;');await db.exec(`insert into public.help_requests(id,organization_id,community_id,request_type,urgency) values('${uid(40)}','${uid(10)}','${uid(11)}','rescue','high');`);
await user(1);let help=await rpc('get_response_detail',{p_kind:'help',p_id:uid(40)});
const matrix={p_kind:'help',p_id:help.id,p_expected:help.updated_at,p_status:'verified',p_priority:'critical',p_team:uid(20),p_volunteers:'{}',p_shelter:null,p_note:'Assess the evacuation route.',p_resource:uid(21),p_quantity:100};
await denied(()=>rpc('manage_response',matrix),'22023');
assert.equal((await rpc('list_assignments',{p_community:uid(11)})).records.length,0);
await rpc('manage_response',{...matrix,p_quantity:2});listing=await rpc('list_assignments',{p_community:uid(11)});assert.equal(listing.records.length,1);assert.equal(listing.records[0].status,'offered');assert.equal(listing.records[0].help_request_id,help.id);
await user(4);team=await rpc('update_assignment',{p_id:listing.records[0].id,p_version:1,p_status:'accepted'});
team=await rpc('update_assignment',{p_id:team.id,p_version:2,p_status:'in_progress'});
await user(1);team=await rpc('update_assignment',{p_id:team.id,p_version:3,p_status:'completed',p_note:'Completion confirmed with team leader.'});assert.equal(team.status,'completed');
checks.push('Response Matrix offers, help-linked tasks, atomic rollback across resources and assignments, and coordinator completion confirmation passed');
help=await rpc('get_response_detail',{p_kind:'help',p_id:uid(40)});
await rpc('manage_response',{...matrix,p_expected:help.updated_at,p_resource:null,p_quantity:0});
assert.equal((await rpc('list_assignments',{p_community:uid(11)})).records.length,1);
checks.push('Reoffering the same responder after a completed task creates a new offer, not a stale association');
await db.exec(`reset role;insert into public.verification_applications(organization_id,community_id,applicant_id,requested_role,status,application_details)
 values('${uid(10)}','${uid(11)}','${uid(6)}','volunteer','approved','{"skills":["First aid"],"service_area":"West district"}');
 insert into public.memberships(user_id,organization_id,community_id,role,verified_at) values('${uid(6)}','${uid(10)}','${uid(11)}','volunteer',now());`);
await user(6);roster=await rpc('responder_roster',{p_community:uid(11)});assert.deepEqual(roster.volunteers[0].skills,['First aid']);assert.equal(roster.volunteers[0].service_area,'West district');assert.equal(roster.volunteers[0].availability,'off_duty');
await db.exec(`reset role;update public.memberships set account_status='suspended' where user_id='${uid(6)}';`);
await user(6);await denied(()=>rpc('list_assignments',{p_community:uid(11)}),'42501');
checks.push('Approved registration skills/service area initialize the profile; availability requires explicit opt-in; suspended users denied');
await user(1,'anon');await denied(()=>rpc('responder_roster',{p_community:uid(11)}),'42501');
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});
await writeFile(new URL('../../verification/session24-database.json',import.meta.url),JSON.stringify({engine:'Disposable PGlite, Auth/Storage schema test doubles; pgcrypto extension declaration skipped',checks},null,2));
console.log(checks.join('\n'));
}catch(e){console.error(JSON.stringify({message:e.message,code:e.code,where:e.where,position:e.position,query:e.query?.slice(Math.max(0,Number(e.position)-300),Number(e.position)+300)},null,2));process.exitCode=1;}finally{await db.close();}
