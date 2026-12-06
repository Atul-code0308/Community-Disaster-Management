const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});const results=[];
await mkdir('verification',{recursive:true});
try{
for(const role of ['rescue_team','volunteer','coordinator'])for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:900}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));let saves=0;let offers=0;
 const profile={id:role==='volunteer'?'qa-user':'team',name:role==='volunteer'?'QA Volunteer':'QA Rescue Team',skills:['First aid'],service_area:'QA District',availability:'available',verification_status:'approved',active_tasks:1,eligible:role==='coordinator',can_edit:role!=='coordinator',leader_id:'qa-user',leader_name:'QA Leader',members:[{id:'qa-user',name:'QA Member'}]};
 const task={id:'task',incident_id:'incident',help_request_id:null,team_id:role==='volunteer'?null:'team',volunteer_id:role==='volunteer'?'qa-user':null,reference:'INC-QA-ONLY',title:'QA Flood Assessment',location:'QA test road',latitude:12,longitude:77,priority:'high',instructions:'Assess road access and report safe routes.',team_name:role==='volunteer'?null:'QA Rescue Team',volunteer_name:role==='volunteer'?'QA Volunteer':null,status:'offered',version:1,updated_at:new Date().toISOString(),completion_note:'',history:[]};
 const operation={id:'incident',kind:'incident',reference:'INC-QA-ONLY',title:'QA Flood Assessment',status:'submitted',category:'flood',severity:'high',priority:'high',location:'QA test road',description:'QA-only incident details.',people_affected:2,assistance:'Assess safe access.',reported_at:task.updated_at,updated_at:task.updated_at,latitude:12,longitude:77,team_id:'team',team_name:'QA Rescue Team',volunteer_ids:[],resources:[],shelter_id:null,shelter_name:null,documents:[],history:[]};
 await context.addInitScript(()=>localStorage.setItem('cdarm.auth.session',JSON.stringify({access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-user',email:'qa@example.test',email_confirmed_at:'2026-01-01'}})));
 await page.route('https://session24-test.supabase.co/**',async route=>{
 const url=route.request().url();const body=route.request().postDataJSON();let data=[];
 if(url.includes('/memberships?'))data=[{role,verified_at:'2026-01-01',account_status:'active',community_id:'community',organization_id:'org'}];
 else if(url.includes('/rpc/responder_roster'))data={teams:role==='volunteer'?[]:[profile],volunteers:role==='volunteer'?[profile]:[]};
 else if(url.includes('/rpc/list_assignments')){const terminal=['completed','declined','cancelled'].includes(task.status);data={records:body.p_filter==='all'||(body.p_filter==='active'&&!terminal)||(body.p_filter==='history'&&terminal)?[task]:[],total:body.p_filter==='active'&&terminal?0:1,completed_count:task.status==='completed'?1:0};}
 else if(url.includes('/rpc/save_responder_profile')){saves++;profile.skills=body.p_skills;profile.service_area=body.p_area;profile.availability=body.p_availability;data=null;}
 else if(url.includes('/rpc/update_assignment')){task.status=body.p_status;task.version++;task.completion_note=body.p_note;task.updated_at=new Date().toISOString();task.history.push({id:String(task.version),status:task.status,actor_id:'qa-user',created_at:task.updated_at,note:body.p_note,details:{instructions:task.instructions}});data=task;}
 else if(url.includes('/rpc/list_response_matrix'))data={total:1,records:[operation]};
 else if(url.includes('/rpc/get_response_detail'))data=operation;
 else if(url.includes('/rpc/response_options'))data={teams:[profile],volunteers:[],resources:[],shelters:[]};
 else if(url.includes('/rpc/create_assignment')){offers++;data=task;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto(`http://127.0.0.1:5188/${role==='coordinator'?'assignments':`dashboard/${role}`}`);
 await page.locator('.assignment-instructions').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:`verification/session24-${role}-${width}.png`,fullPage:true});
 if(role!=='coordinator'){
 await page.getByText('Profile and availability',{exact:true}).click();
 await page.getByLabel('Availability',{exact:true}).selectOption('busy');await page.getByRole('button',{name:'Save profile and availability'}).click();await page.getByText('Changes saved to the database.',{exact:true}).waitFor();assert.equal(saves,1);
 await page.getByRole('button',{name:'Accept assignment',exact:true}).click();await page.getByRole('button',{name:'Start task',exact:true}).waitFor();await page.getByRole('button',{name:'Start task',exact:true}).click();
 await page.getByRole('button',{name:'Complete task',exact:true}).waitFor();await page.getByLabel('Outcome / reason / progress note').fill('QA completion confirmation.');await page.getByRole('button',{name:'Complete task',exact:true}).click();await page.getByText('No assignments to show',{exact:true}).waitFor();
 await page.getByLabel('Show assignments').selectOption('history');await page.getByText('Status: Completed',{exact:true}).waitFor();await page.getByText('Assignment history (3)').click();
 }else{
 await page.getByLabel('Linked incident or help request').selectOption('incident:incident');await page.getByLabel('Eligible team or volunteer').selectOption('team:team');await page.getByLabel('Assignment instructions',{exact:true}).fill('Assess the location and send a progress update.');await page.getByRole('button',{name:'Offer assignment',exact:true}).click();await page.getByText('Changes saved to the database.',{exact:true}).waitFor();assert.equal(offers,1);
 await page.goto('http://127.0.0.1:5188/response-matrix');await page.getByRole('button',{name:'Quick view'}).click();await page.getByRole('heading',{name:'Responder assignments',exact:true}).waitFor();
 await page.getByLabel('Eligible team or volunteer').selectOption('team:team');await page.getByLabel('Assignment instructions',{exact:true}).fill('QA task offered from matrix details.');await page.getByRole('button',{name:'Offer assignment',exact:true}).click();await page.getByText('Assignment changes saved to the database.',{exact:true}).waitFor();assert.equal(offers,2);
 }
 assert.deepEqual(errors,[]);results.push({role,width,checks:role==='coordinator'?['render','no overflow','create assignment','matrix embedded assignment and detail refresh']:['render','no overflow','profile save','accept','start','complete','history'],network:'Mocked Auth/REST only'});await context.close();
}
await writeFile('verification/session24-browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
