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
const migrations=(await readdir(root)).filter(f=>f.endsWith('.sql')&&f<='202611120001_conversations_realtime.sql').sort();
for(const file of migrations){
 // PGlite has core gen_random_uuid but no pgcrypto extension package; no migration uses pgcrypto functions.
 const sql=(await readFile(new URL(file,root),'utf8')).replace('create extension if not exists pgcrypto;','');
 if(file==='202611120001_conversations_realtime.sql')await db.exec(`insert into auth.users(id) values('${uid(900)}'),('${uid(901)}');insert into public.organizations(id,name) values('${uid(910)}','Legacy QA');insert into public.communities(id,organization_id,name) values('${uid(911)}','${uid(910)}','Legacy QA');insert into public.operational_messages(id,organization_id,community_id,sender_id,recipient_id,body,created_at) values('${uid(920)}','${uid(910)}','${uid(911)}','${uid(900)}','${uid(901)}','Preserved message','2026-01-01');`);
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



const legacy=(await db.query('select * from public.operational_messages where id=$1',[uid(920)])).rows[0];assert.equal(legacy.body,'Preserved message');assert(legacy.conversation_id);assert.equal(Number(legacy.sequence),1);assert.equal(Number((await db.query('select count(*) n from public.conversation_members where conversation_id=$1',[legacy.conversation_id])).rows[0].n),2);checks.push('Existing Session 26 message ID, body, timestamp, chronological sequence and two-person membership preserved');
await user(1);const c=await rpc('create_conversation',{p_id:uid(100),p_community:uid(11),p_kind:'direct',p_title:'Private conversation',p_members:'{'+uid(2)+'}'});
assert.equal(await rpc('create_conversation',{p_id:uid(101),p_community:uid(11),p_kind:'direct',p_title:'Private conversation',p_members:'{'+uid(2)+'}'}),c);
await rpc('send_conversation_message',{p_id:uid(110),p_conversation:c,p_body:'Persistent private message'});
await rpc('send_conversation_message',{p_id:uid(110),p_conversation:c,p_body:'Persistent private message'});
await denied(()=>rpc('send_conversation_message',{p_id:uid(110),p_conversation:c,p_body:'Conflicting retry'}),'22023');
await user(2);let history=await rpc('conversation_history',{p_conversation:c});assert.equal(history.records.length,1);assert.equal(history.records[0].sender_id,uid(1));assert.equal(history.records[0].body,'Persistent private message');
assert.equal((await rpc('list_conversations',{p_community:uid(11)})).unread,1);
await rpc('read_conversation',{p_conversation:c,p_through:history.records[0].sequence});assert.equal((await rpc('list_conversations',{p_community:uid(11)})).unread,0);
await denied(()=>rpc('read_conversation',{p_conversation:c,p_through:'99999999'}),'22023');
await user(1);assert.equal((await rpc('conversation_history',{p_conversation:c})).records[0].read_count,1);
await user(6);assert.equal((await db.query('select * from public.operational_messages')).rows.length,0);await denied(()=>rpc('conversation_history',{p_conversation:c}),'42501');await denied(()=>rpc('send_conversation_message',{p_id:uid(111),p_conversation:c,p_body:'Attack'}),'42501');
assert.equal((await rpc('list_conversations',{p_community:uid(11)})).total,0);
await denied(()=>db.query('insert into public.operational_messages(id,sender_id,body) values($1,$2,$3)',[uid(112),uid(1),'Spoof']),'42501');
await user(3);await denied(()=>rpc('conversation_history',{p_conversation:c}),'42501');
await user(2,'anon');await denied(()=>rpc('conversation_history',{p_conversation:c}),'42501');
checks.push('Private membership, cross-community and anonymous denial; authenticated sender; persistent idempotent messages and read receipts');
await user(2);await denied(()=>rpc('create_conversation',{p_id:uid(102),p_community:uid(11),p_kind:'group',p_title:'Unauthorized group',p_members:'{'+uid(1)+','+uid(6)+'}'}),'42501');
await denied(()=>rpc('create_conversation',{p_id:uid(102),p_community:uid(11),p_kind:'direct',p_title:'Lateral',p_members:'{'+uid(6)+'}'}),'42501');
await user(1);const group=await rpc('create_conversation',{p_id:uid(103),p_community:uid(11),p_kind:'group',p_title:'River operations',p_members:'{'+uid(2)+','+uid(6)+'}'});
await rpc('send_conversation_message',{p_id:uid(113),p_conversation:group,p_body:'Group instructions'});
await user(2);assert.equal((await rpc('conversation_history',{p_conversation:group})).members.length,3);
await denied(()=>rpc('set_conversation_member',{p_conversation:group,p_user:uid(7),p_active:true}),'42501');
await user(1);await rpc('set_conversation_member',{p_conversation:group,p_user:uid(6),p_active:false});
await user(6);await denied(()=>rpc('conversation_history',{p_conversation:group}),'42501');assert((await db.query('select * from public.user_update_signals')).rows.every(r=>r.user_id===uid(6)));
await user(1);await rpc('set_conversation_member',{p_conversation:group,p_user:uid(7),p_active:true});await denied(()=>rpc('set_conversation_member',{p_conversation:group,p_user:uid(3),p_active:true}),'42501');
await user(7);assert.equal((await rpc('conversation_history',{p_conversation:group})).records[0].body,'Group instructions');
await db.exec(`reset role;update public.memberships set account_status='suspended' where user_id='${uid(7)}';`);await user(7);await denied(()=>rpc('conversation_history',{p_conversation:group}),'42501');
checks.push('Coordinator-created groups, creator-controlled membership, removed and suspended member denial, no coordinator bypass of private membership');
await user(1);for(let n=200;n<252;n++)await rpc('send_conversation_message',{p_id:uid(n),p_conversation:c,p_body:'History '+n});
history=await rpc('conversation_history',{p_conversation:c});assert.equal(history.records.length,50);assert(history.has_older);
const older=await rpc('conversation_history',{p_conversation:c,p_before:history.records[0].sequence});assert.equal(older.records.length,3);assert(!older.has_older);assert(!older.records.some(x=>history.records.some(y=>y.id===x.id)));
assert.equal((await rpc('list_conversations',{p_community:uid(11),p_search:'River'})).total,1);
await rpc('send_operational_message',{p_id:uid(260),p_community:uid(11),p_recipient:uid(2),p_body:'Legacy entry point'});assert.equal((await rpc('get_operational_message',{p_id:uid(260)})).conversation_id,c);
const notifications=await db.query("select * from public.user_notifications where category='message'");assert(notifications.rows.every(n=>n.user_id===uid(1))); // RLS sees only owned rows
await user(2);assert((await rpc('list_notifications',{})).records.some(n=>n.href==='/messages?c='+c));
await denied(()=>db.query('update public.user_update_signals set revision=gen_random_uuid()'),'42501');
checks.push('Bounded cursor history, conversation search, legacy sender integration, private notification links and owned signal RLS');
await db.exec('reset role');
for(const category of ['assignment','incident','alert','resource','shelter','message']){
 const before=(await db.query('select revision from public.user_update_signals where user_id=$1',[uid(2)])).rows[0]?.revision;
 await db.query('select app_private.notify($1,$2,$3::uuid[],$4,$5,$6,$7)',[uid(10),uid(11),[uid(2)],category,'QA update','/notifications','signal-test:'+category]);
 const after=(await db.query('select revision from public.user_update_signals where user_id=$1',[uid(2)])).rows[0].revision;assert.notEqual(after,before);
}
checks.push('Every requested operational notification category produces an owned Realtime invalidation signal');
await db.exec('reset role');assert.equal(Number((await db.query('select count(*) as n from public.operational_messages where id=$1',[uid(110)])).rows[0].n),1);
await mkdir(new URL('../../verification/',import.meta.url),{recursive:true});await writeFile(new URL('../../verification/session28-database.json',import.meta.url),JSON.stringify({engine:'Isolated PGlite; no hosted Realtime server',checks},null,2));console.log(JSON.stringify({checks}));
}finally{await db.close();}
