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
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')&&f<='202611110002_operational_notifications.sql').sort();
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

const data={title:'Severe flood warning',description:'Move to designated safe shelter areas.',category:'flood',severity:'critical',affected_location:'River district',latitude:12,longitude:77,issuing_authority:'Test agency',status:'draft',expires_at:'2080-01-01T00:00:00Z'};
await user(2);await denied(()=>rpc('save_emergency_alert',{p_id:uid(70),p_community:uid(11),p_version:null,p_data:JSON.stringify(data)}),'42501');
await user(1);let a=await rpc('save_emergency_alert',{p_id:uid(70),p_community:uid(11),p_version:null,p_data:JSON.stringify(data)});
assert.equal(a.version,1);
await user(2);assert.equal((await rpc('list_emergency_alerts',{p_community:uid(11)})).total,0);assert.equal((await db.query('select * from public.emergency_alerts')).rows.length,0);
await user(3);await denied(()=>rpc('list_emergency_alerts',{p_community:uid(11)}),'42501');
await user(1);a=await rpc('save_emergency_alert',{p_id:a.id,p_community:uid(11),p_version:1,p_data:JSON.stringify({...data,status:'published'})});
await denied(()=>rpc('save_emergency_alert',{p_id:a.id,p_community:uid(11),p_version:1,p_data:JSON.stringify({...data,status:'closed'})}),'40001');
await user(2);let list=await rpc('list_emergency_alerts',{p_community:uid(11),p_status:'published',p_severity:'critical',p_location:'River'});assert.equal(list.total,1);
await rpc('acknowledge_alert',{p_id:a.id,p_version:2});assert.equal((await rpc('list_emergency_alerts',{p_community:uid(11)})).records[0].acknowledged,true);
let notices=await rpc('list_notifications',{});assert.equal(notices.unread,1);const notice=notices.records[0];assert.equal(notice.category,'alert');
await user(4);await denied(()=>rpc('set_notification_read',{p_id:notice.id,p_read:true}),'42501');assert(!(await db.query('select * from public.user_notifications')).rows.some(n=>n.id===notice.id));
await user(2);await rpc('set_notification_read',{p_id:notice.id,p_read:true});assert.equal((await rpc('list_notifications',{})).unread,0);await rpc('set_notification_read',{p_id:notice.id,p_read:false});assert.equal((await rpc('list_notifications',{})).unread,1);
await denied(()=>db.exec(`update public.emergency_alerts set status='published'`),'42501');await denied(()=>db.exec(`insert into public.user_notifications(user_id) values('${uid(2)}')`),'42501');
checks.push('Coordinator publishing, draft invisibility, scope isolation, stale writes, acknowledgement and notification ownership/read-unread tested');
await user(1);a=await rpc('save_emergency_alert',{p_id:a.id,p_community:uid(11),p_version:2,p_data:JSON.stringify({...data,status:'published',description:'Updated safety instructions for river district.'})});
await user(2);assert.equal((await rpc('list_emergency_alerts',{p_community:uid(11)})).records[0].acknowledged,false);
await denied(()=>rpc('acknowledge_alert',{p_id:a.id,p_version:2}),'40001');
await user(1);a=await rpc('save_emergency_alert',{p_id:a.id,p_community:uid(11),p_version:3,p_data:JSON.stringify({...data,status:'closed'})});
await denied(()=>rpc('save_emergency_alert',{p_id:a.id,p_community:uid(11),p_version:4,p_data:JSON.stringify({...data,status:'published'})}),'22023');
await user(2);await denied(()=>rpc('acknowledge_alert',{p_id:a.id,p_version:4}),'42501');
checks.push('Published updates invalidate acknowledgement; closed alerts cannot republish');
await user(1);await rpc('send_operational_message',{p_id:uid(71),p_community:uid(11),p_recipient:uid(2),p_body:'Please review your assigned task.'});
await rpc('send_operational_message',{p_id:uid(71),p_community:uid(11),p_recipient:uid(2),p_body:'Please review your assigned task.'});
await user(2);assert.equal((await rpc('list_notifications',{p_category:'message'})).total,1);assert.equal((await rpc('get_operational_message',{p_id:uid(71)})).body,'Please review your assigned task.');
await user(4);assert.equal(await rpc('get_operational_message',{p_id:uid(71)}),null);
await denied(()=>rpc('send_operational_message',{p_id:uid(72),p_community:uid(11),p_recipient:uid(2),p_body:'Not allowed'}),'42501');
checks.push('Private messages and transactional notifications: recipient isolation and retry deduplication verified');
await user(2);await rpc('submit_incident',{p_id:uid(80),p_community:uid(11),p_report:JSON.stringify({title:'Flooded road',description:'Flood water blocking access to homes.',category:'flood',severity:'high',location:'Test road',reported_at:new Date().toISOString(),people_affected:2})});
assert.equal((await rpc('list_notifications',{p_category:'incident'})).total,1);

await user(2);await rpc('save_responder_profile',{p_community:uid(11),p_team:null,p_skills:'{first_aid}',p_area:'River area',p_availability:'available'});
await user(1);let offer=await rpc('create_assignment',{p_id:uid(81),p_kind:'incident',p_target:uid(80),p_team:null,p_volunteer:uid(2),p_priority:'high',p_instructions:'Check access and report conditions.'});
await user(2);assert.equal((await rpc('list_notifications',{p_category:'assignment'})).total,1);
await rpc('update_assignment',{p_id:offer.id,p_version:offer.version,p_status:'accepted'});
assert.equal((await rpc('list_notifications',{p_category:'assignment'})).total,2);
await user(6);await rpc('save_resource',{p_id:uid(82),p_community:uid(11),p_expected:null,p_data:JSON.stringify({name:'Water bottles',category:'water',provider_id:uid(6),total_quantity:10,unit:'bottles',location:'Depot',availability:'available',low_stock_threshold:2})});
await user(1);await rpc('allocate_resource',{p_resource:uid(82),p_kind:'incident',p_target:uid(80),p_quantity:3});
await user(6);assert.equal((await rpc('list_notifications',{p_category:'resource'})).total,1);
await user(5);const shelter=(await rpc('list_shelters',{p_community:uid(11)})).records[0];
await rpc('save_shelter',{p_id:shelter.id,p_expected:shelter.updated_at,p_data:JSON.stringify({name:'Shelter',address:'Test road',capacity:20,occupancy:3,status:'open',latitude:12,longitude:77,contact_person:'Manager',contact_phone:'1234567890',facilities:['Water'],accessibility:'Step free'})});
assert.equal((await rpc('list_notifications',{p_category:'shelter'})).total,1);
await user(1);await db.exec(`reset role;update public.help_requests set stage='verified' where id='${uid(40)}';
 insert into auth.users(id) values('${uid(9)}');
 insert into public.verification_applications(organization_id,community_id,applicant_id,requested_role,status,application_details)
 values('${uid(10)}','${uid(11)}','${uid(9)}','volunteer','rejected','{}');`);
await user(1);assert((await rpc('list_notifications',{p_category:'help_request'})).total>=2);
await user(9);const registration=(await rpc('list_notifications',{}));assert.equal(registration.total,1);assert.equal(registration.records[0].category,'registration');await rpc('set_notification_read',{p_id:registration.records[0].id,p_read:true});
checks.push('Assignment offer/accept, resource allocation, shelter occupancy, help update and rejected-applicant notification producers verified');
// Expiry remains effective even before a trusted scheduler updates persisted status.
await user(1);await rpc('save_emergency_alert',{p_id:uid(83),p_community:uid(11),p_version:null,p_data:JSON.stringify({...data,status:'published'})});
await db.exec(`reset role;update public.emergency_alerts set created_at=now()-interval '2 days',expires_at=now()-interval '1 day',version=version+1 where id='${uid(83)}';`);
await user(2);assert.equal((await rpc('list_emergency_alerts',{p_community:uid(11),p_id:uid(83)})).records[0].effective_status,'expired');
await denied(()=>rpc('acknowledge_alert',{p_id:uid(83),p_version:2}),'42501');await denied(()=>rpc('expire_emergency_alerts',{}),'42501');
await db.exec('reset role');assert.equal(await rpc('expire_emergency_alerts',{}),1);
checks.push('Effective expiration, acknowledgement rejection and trusted-only expiry sweep verified');

await db.exec(`reset role;update public.memberships set account_status='suspended' where user_id='${uid(2)}';`);
await user(2);assert.equal((await rpc('list_notifications',{})).total,0);await denied(()=>rpc('set_notification_read',{p_id:notice.id,p_read:true}),'42501');assert.equal((await db.query('select * from public.emergency_alerts')).rows.length,0);
checks.push('Incident producer persists notifications; suspension immediately revokes alert/notification reads');
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});await writeFile(new URL('../../verification/session26-database.json',import.meta.url),JSON.stringify({engine:'PGlite PostgreSQL (local Auth/Storage stubs)',checks},null,2));console.log(JSON.stringify({passed:checks.length,checks}));
} finally {await db.close();}
