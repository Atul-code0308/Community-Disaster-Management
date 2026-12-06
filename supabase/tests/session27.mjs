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
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')&&f<='202611110003_map_location_services.sql').sort();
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


const viewport={p_community:uid(11),p_south:-90,p_west:-180,p_north:90,p_east:180};
const incident={title:'Private river incident',description:'Flood water blocking access to homes.',category:'flood',severity:'high',location:'Private residence',latitude:12,longitude:77,reported_at:new Date().toISOString(),people_affected:2};
await user(2);await rpc('submit_incident',{p_id:uid(80),p_community:uid(11),p_report:JSON.stringify(incident)});
// Even a reporter is not automatically an operational responder on the map.
assert.equal((await rpc('map_viewport',viewport)).records.filter(r=>r.kind==='incident').length,0);
await user(1);await db.exec(`reset role;update public.shelters set latitude=12.01,longitude=77.01,status='open',occupancy=2 where id='${uid(22)}';
 update public.help_requests set location_latitude=12.02,location_longitude=77.02 where id='${uid(40)}';`);
await user(1);let list=await rpc('map_viewport',viewport);assert(list.records.some(r=>r.kind==='incident'));assert(list.records.some(r=>r.kind==='help'));assert(!list.records.some(r=>r.kind==='team'));assert(!JSON.stringify(list).includes('tracking_token'));
await user(3);await denied(()=>rpc('map_viewport',viewport),'42501');
await user(2,'anon');await denied(()=>rpc('map_viewport',viewport),'42501');
await user(6);list=await rpc('map_viewport',viewport);assert.deepEqual(list.records.map(r=>r.kind),['shelter']);
checks.push('Coordinator viewport persists real coordinates; ordinary members, reporters and anonymous users cannot read private incident/help points; cross-community access denied');
await user(2);await rpc('save_responder_profile',{p_community:uid(11),p_team:null,p_skills:'{first_aid}',p_area:'River district',p_availability:'available'});
await user(1);let offer=await rpc('create_assignment',{p_id:uid(81),p_kind:'incident',p_target:uid(80),p_team:null,p_volunteer:uid(2),p_priority:'high',p_instructions:'Check access from safe routes.'});
await user(2);assert((await rpc('map_viewport',viewport)).records.some(r=>r.kind==='incident'));
await user(1);await rpc('update_assignment',{p_id:offer.id,p_version:offer.version,p_status:'cancelled',p_note:'Test reassignment.'});
await user(2);assert(!(await rpc('map_viewport',viewport)).records.some(r=>r.kind==='incident'));
checks.push('Active assignment grants map coordinates; cancelling the assignment removes that access');
await user(6);await rpc('save_resource',{p_id:uid(82),p_community:uid(11),p_expected:null,p_data:JSON.stringify({name:'Water bottles',category:'water',provider_id:uid(6),total_quantity:10,unit:'bottles',location:'Depot',availability:'available',low_stock_threshold:2})});
let targets=await rpc('map_location_targets',{p_community:uid(11)});assert.equal(targets.length,1);assert.equal(targets[0].latitude,null);
await rpc('save_map_location',{p_kind:'resource',p_id:uid(82),p_expected:null,p_lat:12.005,p_lng:77.005});
let target=(await rpc('map_location_targets',{p_community:uid(11)}))[0];assert.equal(target.latitude,12.005);
await denied(()=>rpc('save_map_location',{p_kind:'resource',p_id:uid(82),p_expected:null,p_lat:13,p_lng:77}),'40001');
await user(7);assert(!(await rpc('map_viewport',viewport)).records.some(r=>r.kind==='resource'));await denied(()=>rpc('save_map_location',{p_kind:'resource',p_id:uid(82),p_expected:target.expected,p_lat:13,p_lng:77}),'42501');
await denied(()=>db.query('select * from public.map_positions'),'42501');
await user(6);await rpc('save_map_location',{p_kind:'resource',p_id:uid(82),p_expected:target.expected,p_lat:12.005,p_lng:77.005,p_shared:true});
await user(7);assert((await rpc('map_viewport',viewport)).records.some(r=>r.kind==='resource'));
let nearby=await rpc('map_nearby',{p_community:uid(11),p_lat:12,p_lng:77,p_kind:'resource',p_radius_m:2000});assert.equal(nearby.records.length,1);assert(nearby.records[0].distance_m>700&&nearby.records[0].distance_m<900);
assert.equal((await rpc('map_nearby',{p_community:uid(11),p_lat:12,p_lng:77,p_kind:'shelter',p_radius_m:2000})).records.length,1);
await denied(()=>rpc('map_nearby',{p_community:uid(11),p_lat:91,p_lng:77,p_kind:'shelter'}),'22023');await denied(()=>rpc('map_nearby',{p_community:uid(11),p_lat:12,p_lng:77,p_kind:'help'}),'22023');
checks.push('Provider ownership, stale writes and default-private coordinates enforced; explicit sharing enables nearby resource search; nearby shelter/distance calculations validated');
await user(1);await denied(()=>rpc('save_map_location',{p_kind:'team',p_id:uid(20),p_expected:null,p_lat:12,p_lng:77}),'42501');
await rpc('review_rescue_team',{p_team:uid(20),p_status:'approved'});
await db.exec(`reset role;update public.teams set leader_id=null where id='${uid(20)}';`);await user(4);await denied(()=>rpc('save_map_location',{p_kind:'team',p_id:uid(20),p_expected:null,p_lat:12,p_lng:77}),'42501');await db.exec(`reset role;update public.teams set leader_id='${uid(4)}' where id='${uid(20)}';`);
await user(4);await rpc('save_map_location',{p_kind:'team',p_id:uid(20),p_expected:null,p_lat:12.03,p_lng:77.03});
assert((await rpc('map_viewport',viewport)).records.some(r=>r.kind==='team'));
await user(2);assert(!(await rpc('map_viewport',viewport)).records.some(r=>r.kind==='team'));
await user(1);const alert={title:'River flood area',description:'Avoid the affected river area.',category:'flood',severity:'critical',affected_location:'River district',issuing_authority:'QA Authority',status:'published',latitude:12,longitude:77,expires_at:'2080-01-01'};let a=await rpc('save_emergency_alert',{p_id:uid(83),p_community:uid(11),p_version:null,p_data:JSON.stringify(alert)});
await rpc('save_map_location',{p_kind:'zone',p_id:a.id,p_expected:a.updated_at,p_lat:12,p_lng:77,p_radius_m:500});
list=await rpc('map_viewport',{...viewport,p_layers:'{zone}',p_severity:'critical',p_category:'flood'});assert.equal(list.total,1);assert.equal(list.records[0].radius_m,500);assert.equal((await rpc('map_viewport',{...viewport,p_south:12.002,p_north:12.003,p_west:77.002,p_east:77.003,p_layers:'{zone}'})).total,1);
assert.equal((await rpc('map_viewport',{...viewport,p_south:20,p_north:21,p_west:70,p_east:71})).total,0);
assert.equal((await rpc('map_viewport',{...viewport,p_layers:'{}'})).total,0);
await denied(()=>rpc('map_viewport',{...viewport,p_south:40,p_north:30}),'22023');
checks.push('Only approved rescue teams receive private manual positions; coordinator-defined alert areas and viewport/layer/severity/category filters verified');
// Antimeridian positions are legitimate records, not fake production markers.
await db.exec(`reset role;update public.shelters set latitude=0,longitude=179.9 where id='${uid(22)}';`);
await user(7);assert((await rpc('map_viewport',{...viewport,p_south:-1,p_north:1,p_west:179,p_east:-179})).records.some(r=>r.kind==='shelter'));
await db.exec(`reset role;update public.memberships set account_status='suspended' where user_id='${uid(7)}';`);await user(7);await denied(()=>rpc('map_viewport',viewport),'42501');
checks.push('Antimeridian viewport and suspended-member access tested; no external geocoding/GPS service implied');
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});await writeFile(new URL('../../verification/session27-database.json',import.meta.url),JSON.stringify({engine:'PGlite PostgreSQL with Auth/Storage test schemas; no PostGIS extension installed',checks},null,2));console.log(JSON.stringify({checks}));
}finally{await db.close();}
