// Actual browser and Supabase JS protocol, mocked REST/WebSocket server. No hosted delivery claim.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('verification',{recursive:true});const browser=await chromium.launch({headless:true});const results=[];
const until=async fn=>{const start=Date.now();while(!await fn()){if(Date.now()-start>15000)throw new Error('Condition timed out');await new Promise(r=>setTimeout(r,70));}};
try{for(const role of ['coordinator','volunteer'])for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:1000}});const page=await context.newPage();page.setDefaultTimeout(15000);console.log('Checking',role,width);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let socket,topic,joinRef,bindings=[],joins=0,connections=0,creates=0,leaves=0,sends=0,reads=0,historyCalls=0,denied=false,closed=false;
 const stamp=new Date().toISOString();let members=[{id:'qa-user',name:'QA Member',last_read_seq:'0'},{id:'other',name:'QA Coordinator',last_read_seq:'0'}];
 const conversation={id:'chat-1',title:'River operations',kind:'group',created_by:'qa-user',updated_at:stamp,participants:'QA Member · QA Coordinator',unread:1};
 const messages=[{id:'m1',sender_id:'other',sender_name:'QA Coordinator',body:'Check the safe access route.',created_at:stamp,sequence:'1',read_count:0}];
 await context.addInitScript(()=>localStorage.setItem('cdarm.auth.session',JSON.stringify({access_token:'qa-jwt',refresh_token:'qa-refresh',expires_at:Date.now()/1000+3600,user:{id:'qa-user',email:'qa@example.test',email_confirmed_at:'2026-01-01'}})));
 await page.routeWebSocket('wss://session28-test.supabase.co/**',ws=>{
  connections++;socket=ws;ws.onClose(()=>{closed=true;});ws.onMessage(raw=>{
   const [jr,ref,t,event,payload]=JSON.parse(String(raw));
   if(event==='phx_join'){
    joins++;topic=t;joinRef=jr;bindings=payload.config.postgres_changes.map((b,i)=>({...b,id:i+1}));
    ws.send(JSON.stringify([jr,ref,t,'phx_reply',{status:'ok',response:{postgres_changes:bindings}}]));
   }else if(event==='phx_leave'){leaves++;ws.send(JSON.stringify([jr,ref,t,'phx_reply',{status:'ok',response:{}}]));}
   else if(event==='heartbeat')ws.send(JSON.stringify([jr,ref,t,'phx_reply',{status:'ok',response:{}}]));
  });
 });
 const signal=()=>{const binding=bindings.find(b=>b.table==='user_update_signals'&&b.event==='UPDATE');assert(binding);socket.send(JSON.stringify([joinRef,null,topic,'postgres_changes',{ids:[binding.id],data:{schema:'public',table:'user_update_signals',type:'UPDATE',commit_timestamp:new Date().toISOString(),columns:[{name:'user_id',type:'uuid'}],record:{user_id:'qa-user'},old_record:{},errors:[]}}]));};
 await page.route('https://session28-test.supabase.co/**',async route=>{
  const url=route.request().url(),body=route.request().postDataJSON();let data=[];
  if(url.includes('/memberships?'))data=[{role,verified_at:stamp,account_status:'active',community_id:'community',organization_id:'org'}];
  else if(url.includes('/rpc/list_notifications'))data={records:[],total:0,unread:0};
  else if(url.includes('/rpc/list_conversations')){const match=!body.p_search||conversation.title.toLowerCase().includes(body.p_search.toLowerCase());data={records:denied||!match?[]:[conversation],total:denied||!match?0:1,unread:denied?0:conversation.unread};}
  else if(url.includes('/rpc/conversation_history')){historyCalls++;if(denied||body.p_conversation!=='chat-1')return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:'42501'})});data={conversation,members,records:messages,has_older:false};}
  else if(url.includes('/rpc/send_conversation_message')){sends++;assert(!('sender_id'in body));await new Promise(r=>setTimeout(r,300));messages.push({id:body.p_id,sender_id:'qa-user',sender_name:'QA Member',body:body.p_body,created_at:stamp,sequence:String(messages.length+1),read_count:0});data=body.p_id;}
  else if(url.includes('/rpc/read_conversation')){reads++;conversation.unread=0;members[0].last_read_seq=body.p_through;data=null;}
  else if(url.includes('/rpc/message_recipients'))data=[{id:'other',name:'QA Coordinator',role:'coordinator'},{id:'third',name:'QA Volunteer',role:'volunteer'}];
  else if(url.includes('/rpc/set_conversation_member')){members=body.p_active?[...members,{id:body.p_user,name:'QA Volunteer',last_read_seq:'0'}]:members.filter(m=>m.id!==body.p_user);data=null;}
  else if(url.includes('/rpc/create_conversation')){creates++;assert(body.p_members.length>0);assert(!body.created_by);data='chat-1';}
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:5193/messages');await page.getByRole('heading',{name:'Messages',exact:true}).waitFor();await until(()=>bindings.length===6);
 await page.getByText(/Realtime: Subscribed/).waitFor();assert(bindings.every(b=>['INSERT','UPDATE'].includes(b.event)));assert(bindings.filter(b=>b.table==='user_update_signals').every(b=>b.filter==='user_id=eq.qa-user'));
 await page.getByLabel('Search conversations').fill('Nothing matches');await page.getByText(/No conversations match/).waitFor();await page.getByLabel('Search conversations').fill('River');
 await page.getByRole('button',{name:/River operations/}).click();await page.getByText('Check the safe access route.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Mark displayed messages read'}).click();await until(()=>reads===1);await page.getByText('Displayed messages marked as read.').waitFor();
 await page.getByRole('textbox',{name:/^Message/}).fill('Persistent browser test message');await page.getByRole('button',{name:'Send message',exact:true}).click();await page.getByRole('button',{name:'Saving…',exact:true}).waitFor();await page.getByText('Persistent browser test message',{exact:true}).waitFor();assert.equal(sends,1);
 await page.getByRole('textbox',{name:/^Message/}).fill('Draft stays while updates arrive');const before=historyCalls;messages.push({id:'remote',sender_id:'other',sender_name:'QA Coordinator',body:'Incoming realtime reply',created_at:stamp,sequence:'3',read_count:0});conversation.unread=1;signal();
 await page.getByText('Incoming realtime reply',{exact:true}).waitFor();assert(historyCalls>before);assert.equal(await page.getByRole('textbox',{name:/^Message/}).inputValue(),'Draft stays while updates arrive');
 if(role==='coordinator'){
  await page.locator('summary').filter({hasText:'conversation members'}).click();await page.getByLabel('Add approved member').selectOption('third');await page.getByRole('button',{name:'Add member',exact:true}).click();await until(()=>members.length===3);await page.getByRole('button',{name:'Remove QA Volunteer'}).click();await until(()=>members.length===2);
 }else assert.equal(await page.getByRole('button',{name:/Remove QA/}).count(),0);
 await page.screenshot({path:`verification/session28-${role}-${width}.png`,fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 socket.send(JSON.stringify([joinRef,null,topic,'phx_error',{}]));await page.getByText(/Reconnecting; periodic refresh/).waitFor();await until(()=>joins>=2);await page.getByText(/Realtime: Subscribed/).waitFor();
 await page.getByRole('button',{name:'New conversation',exact:true}).click();if(role==='coordinator'){await page.getByLabel('Conversation type').selectOption('group');await page.getByRole('checkbox',{name:/QA Coordinator/}).check();}else{await page.getByRole('combobox',{name:/Recipient/}).selectOption('other');}await page.getByRole('button',{name:'Create conversation',exact:true}).click();await until(()=>creates===1);await page.getByText('Incoming realtime reply',{exact:true}).waitFor();assert.equal(connections,1);
 denied=true;signal();await page.getByText(/This conversation may be unavailable/).waitFor();assert.equal(await page.getByText('Incoming realtime reply',{exact:true}).count(),0);
 await page.getByRole('button',{name:/account menu/i}).click();await page.getByRole('menuitem',{name:/sign out/i}).click();await page.getByRole('heading',{name:'Sign in to your account'}).waitFor();await until(()=>closed||leaves>0);
 assert.equal(errors.length,0);results.push({role,width,sends,reads,creates,historyCalls,connections,joins,subscriptionCleaned:closed||leaves>0,noOverflow:true,errors});await context.close();
}
await writeFile('verification/session28-browser.json',JSON.stringify({services:'Mocked REST and Realtime WebSocket; real Supabase JS/React browser lifecycle',results},null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
