// Real multi-connection PostgreSQL test. Only starts a fresh local cluster, never accepts a remote DB URL.
import {spawn} from 'node:child_process';import {mkdtemp,writeFile,readdir,readFile,unlink,mkdir} from 'node:fs/promises';import {resolve,join} from 'node:path';import {randomUUID} from 'node:crypto';import assert from 'node:assert/strict';
const {Client}=await import(process.env.PG_MODULE||'pg');
if(!process.env.PG_QA_BIN||!process.env.PG_QA_DIR)throw new Error('Set PG_QA_BIN to local PostgreSQL binaries and PG_QA_DIR to an isolated QA directory.');
const bin=resolve(process.env.PG_QA_BIN),base=resolve(process.env.PG_QA_DIR);await mkdir(base,{recursive:true});const data=await mkdtemp(join(base,'session29-'));const password=randomUUID();const pw=join(data,'password.txt');await writeFile(pw,password);
const exe=name=>join(bin,`${name}${process.platform==='win32'?'.exe':''}`);
function run(name,args){return new Promise((res,rej)=>{let log='';const p=spawn(exe(name),args,{windowsHide:true});p.stdout.on('data',b=>log+=b);p.stderr.on('data',b=>log+=b);p.on('error',rej);p.on('exit',code=>code===0?res(log):rej(new Error(`${name} failed: ${log}`)));});}
let server;const clients=[];const port=55429;const checks=[];
try{
await run('initdb',['-D',join(data,'cluster'),'-U','qa','--auth=scram-sha-256',`--pwfile=${pw}`,'--encoding=UTF8','--locale=C']);await unlink(pw);
await new Promise((res,rej)=>{server=spawn(exe('postgres'),['-D',join(data,'cluster'),'-p',String(port),'-h','127.0.0.1'],{windowsHide:true});let log='';server.stderr.on('data',b=>{log+=b;if(log.includes('database system is ready to accept connections'))res();});server.on('error',rej);server.on('exit',code=>rej(new Error(`Postgres exited ${code}: ${log}`)));});
async function connect(){const c=new Client({host:'127.0.0.1',port,user:'qa',password,database:'postgres'});await c.connect();clients.push(c);return c;}
const admin=await connect();
const harness=await readFile(new URL('../supabase/tests/session27.mjs',import.meta.url),'utf8');const boot=harness.match(/await db\.exec\(`(create role anon;[\s\S]*?)`\);/)[1];await admin.query(boot);await admin.query('create publication supabase_realtime');
const root=new URL('../supabase/migrations/',import.meta.url);for(const file of (await readdir(root)).filter(n=>n.endsWith('.sql')).sort())await admin.query(await readFile(new URL(file,root),'utf8'));
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
await admin.query(`insert into auth.users(id) values('${id(1)}'),('${id(6)}');
 insert into public.organizations(id,name) values('${id(10)}','Local QA');
 insert into public.communities(id,organization_id,name) values('${id(11)}','${id(10)}','Local QA');
 insert into public.memberships(user_id,organization_id,community_id,role,verified_at) values('${id(1)}','${id(10)}','${id(11)}','coordinator',now()),('${id(6)}','${id(10)}','${id(11)}','resource_provider',now());
 insert into public.resource_inventory(id,organization_id,community_id,provider_id,name,quantity) values('${id(60)}','${id(10)}','${id(11)}','${id(6)}','QA stock',10);
 insert into public.incidents(id,organization_id,community_id,reporter_id,category,severity) values('${id(30)}','${id(10)}','${id(11)}','${id(1)}','flood','high'),('${id(31)}','${id(10)}','${id(11)}','${id(1)}','flood','high');
 insert into public.shelters(id,organization_id,community_id,name,address,capacity,is_approved) values('${id(22)}','${id(10)}','${id(11)}','QA shelter','QA road',10,true);`);
const a=await connect(),b=await connect();for(const c of [a,b])await c.query(`select set_config('test.uid','${id(1)}',false);set role authenticated;`);
const bpid=(await b.query('select pg_backend_pid() as pid')).rows[0].pid;
async function waitForLock(){const start=Date.now();while(Date.now()-start<5000){const state=(await admin.query('select wait_event_type from pg_stat_activity where pid=$1',[bpid])).rows[0];if(state?.wait_event_type==='Lock')return;await new Promise(r=>setTimeout(r,40));}throw new Error('Second connection did not wait for the row lock.');}
await a.query('begin');await b.query('begin');await a.query('select public.allocate_resource($1,$2,$3,$4)',[id(60),'incident',id(30),7]);
const competing=b.query('select public.allocate_resource($1,$2,$3,$4)',[id(60),'incident',id(31),7]).then(()=>({ok:true}),e=>({ok:false,code:e.code}));
await waitForLock();await a.query('commit');assert.deepEqual(await competing,{ok:false,code:'22023'});await b.query('rollback');
let row=(await admin.query('select quantity,total_quantity from public.resource_inventory where id=$1',[id(60)])).rows[0];assert.equal(row.quantity,3);assert.equal(row.total_quantity,10);
assert.equal(Number((await admin.query('select sum(quantity) as allocated from public.response_allocations where resource_id=$1',[id(60)])).rows[0].allocated),7);
checks.push('Two actual PostgreSQL connections contended on one resource: B was observed waiting on a lock, then rejected after A committed; 3 remaining and 7 allocated from 10 total.');
const shelter=(await admin.query('select * from public.shelters where id=$1',[id(22)])).rows[0];const payload={name:'QA shelter',address:'QA road',capacity:10,occupancy:8,status:'open',latitude:null,longitude:null,facilities:[],contact_person:'',contact_phone:'',accessibility:''};
// Preserve exact microseconds; JavaScript Date truncation is not suitable for optimistic versions.
const stamp=(await admin.query('select updated_at::text as stamp from public.shelters where id=$1',[id(22)])).rows[0].stamp;
await a.query('begin');await b.query('begin');await a.query('select public.save_shelter($1,$2,$3)',[shelter.id,stamp,JSON.stringify(payload)]);
const occupancy=b.query('select public.save_shelter($1,$2,$3)',[shelter.id,stamp,JSON.stringify({...payload,occupancy:9})]).then(()=>({ok:true}),e=>({ok:false,code:e.code}));
await waitForLock();await a.query('commit');assert.deepEqual(await occupancy,{ok:false,code:'40001'});await b.query('rollback');
assert.equal((await admin.query('select occupancy from public.shelters where id=$1',[id(22)])).rows[0].occupancy,8);
checks.push('Two shelter updates serialized on the row: B waited, then received a stale-version error instead of overwriting A.');
const alertData={title:'QA flood warning',description:'Avoid the river and use marked safe routes.',category:'flood',severity:'critical',affected_location:'QA River',latitude:12,longitude:77,issuing_authority:'QA Authority',status:'published',expires_at:null};
await a.query('select public.save_emergency_alert($1,$2,$3,$4)',[id(90),id(11),null,JSON.stringify(alertData)]);
await a.query('begin');await b.query('begin');await a.query('select public.save_emergency_alert($1,$2,$3,$4)',[id(90),id(11),1,JSON.stringify({...alertData,description:'Updated instructions from coordinator A.'})]);
const edit=b.query('select public.save_emergency_alert($1,$2,$3,$4)',[id(90),id(11),1,JSON.stringify({...alertData,description:'Conflicting instructions from coordinator B.'})]).then(()=>({ok:true}),e=>({ok:false,code:e.code}));
await waitForLock();await a.query('commit');assert.deepEqual(await edit,{ok:false,code:'40001'});await b.query('rollback');
assert.equal(Number((await admin.query("select count(*) n from public.user_notifications where category='alert'")).rows[0].n),4);
assert.equal(Number((await admin.query('select count(*) n from public.alert_history')).rows[0].n),2);
const published=(await admin.query("select tablename from pg_publication_tables where pubname='supabase_realtime' order by tablename")).rows.map(r=>r.tablename);assert.deepEqual(published,['emergency_alerts','user_notifications','user_update_signals']);
checks.push('Concurrent alert edits: B waited on advisory lock, then stale-version rejection; only two revisions and their four recipient notifications committed. Realtime publication contains alerts, owned notifications and owned invalidation signals; no message bodies.');
await a.query('begin');await b.query('begin');await a.query('select public.save_map_location($1,$2,$3,$4,$5)', ['resource',id(60),null,12,77]);
const mapEdit=b.query('select public.save_map_location($1,$2,$3,$4,$5)', ['resource',id(60),null,13,78]).then(()=>({ok:true}),e=>({ok:false,code:e.code}));
await waitForLock();await a.query('commit');assert.deepEqual(await mapEdit,{ok:false,code:'40001'});await b.query('rollback');
assert.equal((await admin.query('select latitude from public.map_positions where resource_id=$1',[id(60)])).rows[0].latitude,12);
const nearby=(await a.query('select public.map_nearby($1,$2,$3,$4) result',[id(11),12,77,'resource'])).rows[0].result;assert.equal(nearby.records.length,1);assert.equal(nearby.records[0].distance_m,0);
checks.push('Concurrent first map-position writes serialized on source row; second writer rejected after lock wait. Coordinates persisted exactly and nearby great-circle fallback returned zero distance for the same point.');
const chat=(await a.query("select public.create_conversation($1,$2,'group','QA group',$3::uuid[]) id",[id(100),id(11),[id(6)]])).rows[0].id;
await b.query(`reset role;select set_config('test.uid','${id(6)}',false);set role authenticated;`);
await a.query('begin');await b.query('begin');await a.query('select public.set_conversation_member($1,$2,false)',[chat,id(6)]);
const blockedSend=b.query('select public.send_conversation_message($1,$2,$3)',[id(101),chat,'Should not persist']).then(()=>({ok:true}),e=>({ok:false,code:e.code}));
await waitForLock();await a.query('commit');assert.deepEqual(await blockedSend,{ok:false,code:'42501'});await b.query('rollback');
assert.equal(Number((await admin.query('select count(*) n from public.operational_messages where id=$1',[id(101)])).rows[0].n),0);
await b.query(`reset role;select set_config('test.uid','${id(1)}',false);set role authenticated;`);
await a.query('begin');await b.query('begin');await a.query('select public.send_conversation_message($1,$2,$3)',[id(102),chat,'One persistent message']);
const retry=b.query('select public.send_conversation_message($1,$2,$3)',[id(102),chat,'One persistent message']);
await waitForLock();await a.query('commit');await retry;await b.query('commit');assert.equal(Number((await admin.query('select count(*) n from public.operational_messages where id=$1',[id(102)])).rows[0].n),1);
checks.push('Membership removal serialized against a simultaneous send: removed user was denied after lock wait and no body persisted. Concurrent same-ID send retries persisted exactly one message.');
const analytics=(await a.query('select public.operational_analytics($1) value',[id(11)])).rows[0].value;
const directCounts=(await admin.query('select count(*)::int total from public.incidents where community_id=$1',[id(11)])).rows[0].total;
assert.equal(analytics.metrics.incidents,directCounts);assert.equal(analytics.metrics.response_minutes,null);assert.equal(analytics.metrics.shelter_occupied,8);assert.equal(analytics.metrics.shelter_capacity,10);
const resourceGroup=analytics.charts.resources.find(r=>r.unit==='items');assert.equal(resourceGroup.allocated,7);assert.equal(resourceGroup.remaining,3);
checks.push('Real PostgreSQL analytics reconcile with direct incident count, allocated/remaining stock and shelter occupancy; missing acceptance times remain null.');
const version=(await admin.query('select version()')).rows[0].version;
await writeFile(new URL('../verification/session29-postgres.json',import.meta.url),JSON.stringify({version,host:'isolated localhost cluster; Auth/Storage schema test doubles',migrations:17,checks},null,2));console.log(JSON.stringify({version,checks}));
}finally{for(const c of clients)await c.end().catch(()=>{});if(server)await run('pg_ctl',['-D',join(data,'cluster'),'-m','immediate','stop']).catch(()=>{});}
