const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});const results=[];
const record={id:'00000000-0000-4000-8000-000000000030',kind:'incident',reference:'INC-QA-ONLY',title:'QA flood incident',category:'flood',severity:'high',priority:'critical',status:'submitted',location:'QA test road',description:'Test-only water blocking a road.',people_affected:2,assistance:'Evacuation',reported_at:new Date().toISOString(),updated_at:new Date().toISOString(),latitude:12,longitude:77,team_id:null,team_name:null,shelter_id:null,shelter_name:null,volunteer_ids:[],resources:[],contact:{name:'QA Reporter'},documents:[],history:[{id:'history',status:'submitted',created_at:new Date().toISOString(),note:'',actor_id:'qa-user'}]};
await mkdir('verification',{recursive:true});
try{
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
 const context=await browser.newContext({viewport});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));let writes=0;
 await context.addInitScript(()=>localStorage.setItem('cdarm.auth.session',JSON.stringify({access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-user',email:'qa@example.test',email_confirmed_at:'2026-01-01'}})));
 await page.route('https://session23-test.supabase.co/**',async route=>{
  const url=route.request().url();const body=route.request().postDataJSON();let data=[];
  if(url.includes('/memberships?'))data=[{role:'coordinator',verified_at:'2026-01-01',account_status:'active',community_id:'00000000-0000-4000-8000-000000000011',organization_id:'00000000-0000-4000-8000-000000000010'}];
  else if(url.includes('/rpc/list_response_matrix'))data={total:body.p_search==='nothing'?0:1,records:body.p_search==='nothing'?[]:[record]};
  else if(url.includes('/rpc/my_incidents'))data={total:writes?1:0,records:writes?[record]:[]};
  else if(url.includes('/rpc/get_response_detail'))data=record;
  else if(url.includes('/rpc/response_options'))data={teams:[],volunteers:[],resources:[],shelters:[]};
  else if(url.includes('/rpc/manage_response')){record.status=body.p_status;record.updated_at=new Date().toISOString();data=null;}
  else if(url.includes('/rpc/submit_incident')){writes++;data={id:record.id,reference_number:record.reference};}
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:5186/response-matrix');
 await page.getByRole('button',{name:'Quick view'}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:`verification/session23-matrix-${viewport.width}.png`,fullPage:true});
 await page.getByRole('button',{name:'Quick view'}).click();await page.getByRole('heading',{name:'Status and coordination history'}).waitFor();
 await page.getByLabel('Workflow status').selectOption('under_review');await page.getByRole('button',{name:'Save coordination update'}).click();
 await page.getByText('Changes saved to the database. No real-world dispatch is confirmed.').waitFor();
 await page.screenshot({path:`verification/session23-details-${viewport.width}.png`,fullPage:true});
 await page.getByRole('button',{name:'Close dialog'}).click();
 await page.getByLabel('Search reference, category or location').fill('nothing');await page.getByText('No matching incidents or help requests').waitFor();
 await page.goto('http://127.0.0.1:5186/report-incident');
 await page.getByLabel('Incident title',{exact:false}).fill('QA flood incident');await page.getByLabel('Category',{exact:false}).selectOption('flood');await page.getByLabel('Severity',{exact:false}).selectOption('high');
 await page.getByLabel('Location / address',{exact:false}).fill('QA test road');await page.getByLabel('Detailed description',{exact:false}).fill('Test-only water blocking access to homes.');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:`verification/session23-report-${viewport.width}.png`,fullPage:true});
 await page.getByRole('button',{name:'Submit incident',exact:true}).click();await page.getByRole('heading',{name:'Incident saved'}).waitFor();assert.equal(writes,1);
 assert.deepEqual(errors,[]);results.push({viewport,checks:['matrix rendering','no horizontal page overflow','detail timeline','coordinator status save','search empty state','incident form submission'],network:'Mocked Auth/REST, not live Supabase'});
 record.status='submitted';await context.close();
 }
 await writeFile('verification/session23-browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
