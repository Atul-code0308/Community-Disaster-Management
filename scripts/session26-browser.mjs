// Browser workflow fixtures are mocks, not hosted Supabase verification.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('verification',{recursive:true});const browser=await chromium.launch({headless:true});const results=[];
try{for(const role of ['coordinator','volunteer','shelter_manager'])for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:900}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));let saves=0,acks=0,reads=0,sends=0,listCalls=0;let failAlerts=false;let realtime;
 const alert={id:'alert-qa',title:'QA Critical Flood Warning',description:'Move away from the river and use marked safe shelter routes.',category:'flood',severity:'critical',affected_location:'QA River District',latitude:12,longitude:77,issuing_authority:'QA District Agency',status:'published',effective_status:'published',version:1,acknowledged:false,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),expires_at:'2080-01-01T00:00:00Z'};const alerts=[alert];
 const notice={id:'notice-qa',category:'alert',title:'Critical emergency alert · published',body:'Open the record for the latest authorized details.',href:'/alerts?alert=alert-qa',read_at:null,created_at:new Date().toISOString()};
 await context.addInitScript(()=>localStorage.setItem('cdarm.auth.session',JSON.stringify({access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Date.now()/1000+3600,user:{id:'qa-user',email:'qa@example.test',email_confirmed_at:'2026-01-01'}})));
 await page.routeWebSocket('wss://session26-test.supabase.co/**',ws=>{
  ws.onMessage(raw=>{const msg=JSON.parse(String(raw));if(Array.isArray(msg)){const [join,ref,topic,event,payload]=msg;if(event==='phx_join'){ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:payload.config.postgres_changes.map((c,i)=>({...c,id:i+1}))}}]));realtime=()=>ws.send(JSON.stringify([join,null,topic,'postgres_changes',{ids:[1],data:{schema:'public',table:'user_notifications',type:'INSERT',commit_timestamp:new Date().toISOString(),columns:[],record:{id:'new',user_id:'qa-user'},old_record:{}}}]));}else if(event==='heartbeat')ws.send(JSON.stringify([join,ref,topic,'phx_reply',{status:'ok',response:{}}]));}
  });
 });
 await page.route('https://session26-test.supabase.co/**',async route=>{
 const url=route.request().url();const body=route.request().postDataJSON();let data=[];
 if(url.includes('/memberships?'))data=[{role,verified_at:'2026-01-01',account_status:'active',community_id:'community',organization_id:'org'}];
 else if(url.includes('/rpc/list_emergency_alerts')){listCalls++;if(failAlerts)return route.fulfill({status:503,contentType:'application/json',body:'{}'});const records=alerts.filter(a=>(!body.p_search||a.title.includes(body.p_search))&&(!body.p_severity||a.severity===body.p_severity)&&(!body.p_status||a.effective_status===body.p_status));data={records,total:records.length};}
 else if(url.includes('/rpc/save_emergency_alert')){saves++;data={...alert,...body.p_data,id:body.p_id,version:(body.p_version??0)+1,effective_status:body.p_data.status};const index=alerts.findIndex(a=>a.id===data.id);if(index>=0)alerts[index]=data;else alerts.push(data);}
 else if(url.includes('/rpc/acknowledge_alert')){acks++;alert.acknowledged=true;data=null;}
 else if(url.includes('/rpc/list_notifications')){const records=(!body.p_category||body.p_category==='alert')&&(!body.p_unread||!notice.read_at)?[notice]:[];data={records,total:records.length,unread:notice.read_at?0:1};}
 else if(url.includes('/rpc/set_notification_read')){reads++;notice.read_at=body.p_read?new Date().toISOString():null;data=null;}
 else if(url.includes('/rpc/message_recipients'))data=[{id:'coordinator',name:'QA Coordinator',role:'coordinator'}];
 else if(url.includes('/rpc/send_operational_message')){sends++;data=body.p_id;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:5190/alerts');await page.getByRole('heading',{name:alert.title}).waitFor();await page.getByText(/Realtime: Subscribed/).waitFor();
 assert.equal(await page.getByRole('button',{name:'Create emergency alert',exact:true}).count(),role==='coordinator'?1:0);
 await page.getByRole('button',{name:'Acknowledge this alert'}).click();await page.getByRole('button',{name:'Acknowledged',exact:true}).waitFor();assert.equal(acks,1);
 await page.getByLabel('Severity',{exact:true}).selectOption('low');await page.getByRole('heading',{name:'No alerts found'}).waitFor();await page.getByLabel('Severity',{exact:true}).selectOption('');await page.getByRole('heading',{name:alert.title}).waitFor();
 if(role==='coordinator'){
 await page.getByRole('button',{name:'Create emergency alert',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel(/Alert title/).fill('QA Evacuation Update');await dialog.getByLabel('Description and safety instructions').fill('Use the marked routes to the designated safe shelter.');await dialog.getByLabel('Affected area').fill('QA East District');await dialog.getByLabel('Issuing authority').fill('QA Agency');await dialog.getByLabel('Alert status').selectOption('published');await dialog.getByRole('button',{name:'Save and publish'}).click();await page.getByRole('heading',{name:'QA Evacuation Update'}).waitFor();assert.equal(saves,1);
 }
 const before=listCalls;realtime();await page.waitForFunction(()=>document.body.textContent.includes('QA Critical Flood Warning'));await page.waitForTimeout(350);assert(listCalls>before);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`verification/session26-${role}-${width}-alerts.png`,fullPage:true});
 await page.getByRole('button',{name:'Notifications, 1 unread',exact:true}).click();await page.getByRole('link',{name:'Open notification center'}).click();await page.getByRole('heading',{name:'Notification center',exact:true}).waitFor();await page.getByRole('button',{name:'Mark as read',exact:true}).click();await page.getByRole('button',{name:'Mark as unread',exact:true}).waitFor();assert.equal(reads,1);await page.getByRole('button',{name:'Notifications, 0 unread',exact:true}).waitFor();
 await page.getByLabel(/Recipient/).selectOption('coordinator');await page.getByLabel(/^Message/).fill('QA operational update for the coordinator.');await page.getByRole('button',{name:'Send in-app message'}).click();await page.getByText('Message saved. An in-app notification was created for the recipient.').waitFor();assert.equal(sends,1);
 await page.getByLabel('Notification category').selectOption('shelter');await page.getByRole('heading',{name:'No notifications',exact:true}).waitFor();await page.getByLabel('Notification category').selectOption('');await page.getByRole('link',{name:'Open related alert'}).waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`verification/session26-${role}-${width}-notifications.png`,fullPage:true});
 await page.getByRole('link',{name:'Open related alert'}).click();assert(page.url().includes('alert=alert-qa'));await page.getByRole('heading',{name:alert.title}).waitFor();failAlerts=true;await page.getByRole('button',{name:'Refresh alerts'}).click();await page.getByRole('heading',{name:'Alerts unavailable'}).waitFor();failAlerts=false;await page.getByRole('button',{name:'Try again'}).click();await page.getByRole('heading',{name:alert.title}).waitFor();
 assert.deepEqual(errors,[]);results.push({role,width,saves,acks,reads,sends,realtimeInvalidation:true,noOverflow:true,errors});await context.close();
}await writeFile('verification/session26-browser.json',JSON.stringify({backend:'Mocked REST and WebSocket; not hosted Supabase',results},null,2));console.log(JSON.stringify(results));}finally{await browser.close();}
