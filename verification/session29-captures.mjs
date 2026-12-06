// Browser layout and interaction checks. REST/WebSocket are QA doubles; analytics fixture comes from isolated SQL tests.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import {readFile,writeFile,mkdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const fixture=JSON.parse(await readFile('verification/session29-analytics-fixture.json','utf8'));
await mkdir('verification',{recursive:true});const browser=await chromium.launch({headless:true});const results=[];
const stamp=new Date().toISOString();
async function setup(role,width){const context=await browser.newContext({viewport:{width,height:950}});const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));let unavailable=false,calls=0;
if(role)await context.addInitScript(role=>localStorage.setItem('cdarm.auth.session',JSON.stringify({access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Date.now()/1000+3600,user:{id:'qa-user',email:'qa@example.test',email_confirmed_at:'2026-01-01'}})),role);
await page.routeWebSocket('wss://session29-test.supabase.co/**',ws=>ws.close());
await page.route('https://session29-test.supabase.co/**',route=>{const url=route.request().url(),body=route.request().postDataJSON();let data=[];
if(url.includes('/memberships?'))data=[{role,verified_at:stamp,account_status:'active',community_id:'community',organization_id:'org'}];
else if(url.includes('/rpc/workspace_summary'))data={community:'Database QA community',organization:'QA organization'};
else if(url.includes('/rpc/operational_analytics')){calls++;if(unavailable)return route.fulfill({status:503,contentType:'application/json',body:'{}'});data=structuredClone(fixture);data.community='Database QA community';data.command.critical_alert_count=1;data.command.critical_alerts=[{id:'alert',title:'QA critical flood warning',affected_location:'QA River',updated_at:stamp}];if(body.p_from==='2025-01-01'){data.metrics.incidents=0;data.metrics.response_minutes=null;data.charts.categories=[];}}
else if(url.includes('/rpc/list_assignments'))data={records:role==='coordinator'?[]:[{id:'task',incident_id:'incident',help_request_id:null,team_id:role==='rescue_team'?'team':null,volunteer_id:role==='volunteer'?'qa-user':null,reference:'INC-QA-29',title:'Current field assignment',location:'Safe assembly point',latitude:12,longitude:77,priority:'high',instructions:'Report to the safe assembly point and await instructions.',team_name:role==='rescue_team'?'QA Rescue team':null,volunteer_name:'QA Volunteer',status:'offered',version:1,updated_at:stamp,completion_note:'',history:[]}],total:role==='coordinator'?0:1,completed_count:0};
else if(url.includes('/rpc/responder_roster'))data={teams:role==='rescue_team'?[{id:'team',name:'QA Rescue team',skills:['Rescue'],service_area:'QA district',availability:'available',verification_status:'approved',active_tasks:1,eligible:false,can_edit:true,members:[]}]:[],volunteers:role==='volunteer'?[{id:'qa-user',name:'QA Volunteer',skills:['First aid'],service_area:'QA district',availability:'available',verification_status:'approved',active_tasks:1,eligible:false,can_edit:true}]:[]};
else if(url.includes('/rpc/map_location_targets')||url.includes('/rpc/message_recipients')||url.includes('/rpc/inventory_providers'))data=[];
else if(url.includes('/rpc/map_viewport'))data={records:[],total:0,limit:500,queried_at:stamp};
else if(url.includes('/rpc/'))data={records:[],total:0,unread:0};
else if(url.includes('/profiles?'))data=[{user_id:'qa-user',display_name:'QA Member',contact_phone:'',emergency_contact_name:'',emergency_contact_phone:'',notification_preferences:{alerts:true,incidents:true,messages:true,resources:true,shelters:true}}];
else if(url.includes('/organizations?'))data=[{name:'QA organization'}];else if(url.includes('/communities?'))data=[{id:'community',name:'Database QA community',organization_id:'org'}];
return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});});
return {context,page,errors,fail:()=>{unavailable=true;},calls:()=>calls};}
async function noOverflow(page,path){const over=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,items:[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,5).map(e=>e.className)}));assert(over.scroll<=over.width+1,`${path}: ${JSON.stringify(over)}`);}

try{for(const width of [390,768,1440])for(const role of ['coordinator','rescue_team','volunteer']){
 const {context,page}=await setup(role,width);
 const routes=role==='coordinator'?['/dashboard/coordinator','/analytics']:['/dashboard/'+role];
 for(const route of routes){await page.goto('http://127.0.0.1:5194'+route);await page.getByText(role==='coordinator'?(route==='/analytics'?'20 min':'1. Critical alerts · 1'):'Current field assignment',{exact:true}).waitFor();await page.evaluate(()=>{window.scrollTo(0,0);if(document.activeElement instanceof HTMLElement)document.activeElement.blur();});await page.waitForTimeout(100);await noOverflow(page,route);const name=role==='coordinator'?(route==='/analytics'?'analytics':'command'):role;await page.screenshot({path:`verification/session29-${name}-${width}.png`,fullPage:true});}
 await context.close();
}console.log('Captured twelve final desktop/tablet/mobile views with scroll reset.');}finally{await browser.close();}
