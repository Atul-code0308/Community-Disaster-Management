const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('verification',{recursive:true});const browser=await chromium.launch({headless:true});const results=[];
try{for(const role of ['resource_provider','shelter_manager','coordinator'])for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:900}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));let saves=0;let fulfilled=0;let allocations=0;
 const resource={id:'resource',name:'QA Drinking Water',category:'water',provider_id:'qa-user',provider_name:'QA Provider',total_quantity:10,allocated_quantity:7,fulfilled_quantity:0,remaining_quantity:3,unit:'bottles',location:'QA Depot',expires_on:'2080-01-01',availability:'available',low_stock_threshold:5,low_stock:true,expired:false,expiring:false,updated_at:new Date().toISOString()};
 const shelter={id:'shelter',name:'QA Shelter',address:'QA Road',latitude:12,longitude:77,contact_person:'QA Manager',contact_phone:'1234567890',capacity:20,occupancy:17,available_spaces:3,facilities:['Water','Medical room'],accessibility:'Step-free entrance',status:'open',is_approved:true,can_edit:true,updated_at:new Date().toISOString()};
 const allocation={id:'allocation',quantity:7,fulfilled_quantity:0,updated_at:resource.updated_at,kind:'help',target_id:'help',reference:'HELP-QA',title:'Water request',location:'QA Road',status:'reserved'};
 const rows=[resource];
 await context.addInitScript(()=>localStorage.setItem('cdarm.auth.session',JSON.stringify({access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Date.now()/1000+3600,user:{id:'qa-user',email:'qa@example.test',email_confirmed_at:'2026-01-01'}})));
 await page.route('https://session25-test.supabase.co/**',async route=>{
 const url=route.request().url();const body=route.request().postDataJSON();let data=[];
 if(url.includes('/memberships?'))data=[{role,verified_at:'2026-01-01',account_status:'active',community_id:'community',organization_id:'org'}];
 else if(url.includes('/rpc/list_inventory'))data={total:rows.length,records:rows};
 else if(url.includes('/rpc/inventory_providers'))data=[{id:'qa-user',name:'QA Provider'}];
 else if(url.includes('/rpc/save_resource')){saves++;data={...resource,...body.p_data,id:body.p_id};rows.push(data);}
 else if(url.includes('/rpc/inventory_detail'))data={resource,allocations:[allocation],history:[],more:false};
 else if(url.includes('/rpc/fulfil_allocation')){fulfilled++;allocation.fulfilled_quantity=body.p_fulfilled;resource.fulfilled_quantity=body.p_fulfilled;data=null;}
 else if(url.includes('/rpc/allocate_resource')){allocations++;resource.remaining_quantity-=body.p_quantity;resource.allocated_quantity+=body.p_quantity;data=null;}
 else if(url.includes('/rpc/list_response_matrix'))data={total:1,records:[{id:'incident',kind:'incident',reference:'INC-QA',title:'QA incident',assistance:'Water supply',category:'flood',status:'submitted'}]};
 else if(url.includes('/rpc/list_shelters'))data={total:1,records:[shelter]};
 else if(url.includes('/rpc/shelter_events'))data={records:[],more:false};
 else if(url.includes('/rpc/save_shelter')){saves++;Object.assign(shelter,body.p_data);shelter.available_spaces=shelter.capacity-shelter.occupancy;data=shelter;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto(`http://127.0.0.1:5189/${role==='coordinator'?'resources':`dashboard/${role}`}`);
 if(role==='shelter_manager'){
 await page.getByText('QA Shelter',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:`verification/session25-${role}-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:'Update shelter / view history'}).click();await page.getByLabel('Approved capacity',{exact:false}).waitFor();assert.equal(await page.getByLabel('Approved capacity',{exact:false}).isDisabled(),true);
 await page.getByLabel('Occupied spaces',{exact:false}).fill('21');await page.getByRole('button',{name:'Save shelter'}).click();await page.getByText('Occupancy must be between zero and approved capacity.').waitFor();assert.equal(saves,0);
 await page.getByLabel('Occupied spaces',{exact:false}).fill('18');await page.getByRole('button',{name:'Save shelter'}).click();await page.getByText('Shelter updates saved to the database.').waitFor();assert.equal(saves,1);await page.getByText('2 available spaces',{exact:true}).waitFor();
 }else{
 await page.getByText('QA Drinking Water',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:`verification/session25-${role}-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:'Add resource'}).click();await page.getByLabel('Resource name',{exact:false}).fill('QA Blankets');await page.getByLabel('Total stock accounted for',{exact:false}).fill('50');if(role==='coordinator')await page.getByLabel('Approved provider',{exact:false}).selectOption('qa-user');
 await page.getByRole('button',{name:'Save resource'}).click();await page.getByText('Inventory changes saved to the database.').waitFor();assert.equal(saves,1);
 await page.getByRole('button',{name:role==='coordinator'?'Requests, allocations and history':'Allocation requests and history',exact:true}).first().click();
 if(role==='coordinator'){
 await page.getByText('Review incoming assistance requests / allocate resources',{exact:true}).click();await page.getByLabel('Request / shelter',{exact:true}).selectOption('incident:incident');await page.getByLabel('Quantity to allocate',{exact:true}).fill('2');await page.getByRole('button',{name:'Allocate resource',exact:true}).click();await page.getByText('Allocation changes saved.').waitFor();assert.equal(allocations,1);
 }else{await page.getByLabel('Cumulative fulfilled quantity').fill('3');await page.getByRole('button',{name:'Record fulfilment'}).click();await page.getByText('Allocation changes saved.').waitFor();assert.equal(fulfilled,1);assert.equal(resource.remaining_quantity,3);}
 }
 assert.deepEqual(errors,[]);results.push({role,width,checks:role==='shelter_manager'?['render','no overflow','capacity cannot be edited by manager','over-occupancy rejected','occupancy saved']:['render','no overflow','add resource',role==='coordinator'?'allocate to incident':'record fulfilment without double stock deduction'],network:'Mocked Auth/REST only'});await context.close();
}await writeFile('verification/session25-browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));}finally{await browser.close();}
