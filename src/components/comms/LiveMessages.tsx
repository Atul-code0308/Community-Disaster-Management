import {useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {Button,Input,Modal,Select,Textarea} from '@/components/ui';
import {PageContainer} from '@/layout/PageContainer';
import {useAuth} from '@/layout/AuthContext';
import {usePersistentNotifications} from '@/layout/NotificationContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {useMediaQuery} from '@/hooks/useMediaQuery';
import {createConversation,readConversation,sendConversationMessage,setConversationMember,type ConversationPage,type History} from '@/lib/messagingBackend';
import {label} from '@/lib/incidentBackend';
import '@/styles/messages.css';
import './liveMessages.css';

export default function LiveMessages(){
 const {membership}=useAuth();const connection=usePersistentNotifications();const [params,setParams]=useSearchParams();const selected=params.get('c');
 const [search,setSearch]=useState('');const [page,setPage]=useState(1);const [creating,setCreating]=useState(false);const narrow=useMediaQuery('(max-width: 899px)');
 const query=useLogisticsQuery<ConversationPage>('list_conversations',{p_community:membership?.community_id,p_search:search,p_page:page},connection.revision,!!membership?.community_id);
 const pick=(id:string)=>setParams({c:id});
 return <PageContainer title="Messages" description="Private conversations for your approved community." actions={<Button onClick={()=>setCreating(true)}>New conversation</Button>}>
  <div className="cc live-messages">
   <p role="status">{query.error?'Backend unavailable':query.data?'Live database':'Loading conversations…'} · Realtime: {connection.realtime}{connection.realtime==='Connection interrupted'?'. Reconnecting; periodic refresh remains available.':''}</p>
   <p>In-app communication only. Sending a message does not contact emergency dispatch, email or SMS services.</p>
   <Button onClick={connection.refresh}>Refresh conversations</Button>
   <div className="cc__panes">
    {(!narrow||!selected)&&<section className="cl" aria-label="Conversations">
     <div className="cl__tools"><Input label="Search conversations" value={search} maxLength={200} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><p>{query.data?.unread??0} unread messages</p></div>
     {query.error&&<p role="alert">{query.error}</p>}{query.loading&&<p role="status">Loading conversations…</p>}
     {query.data?.records.length===0&&<p className="cl__empty">No conversations match. Start a conversation with your coordination team.</p>}
     <ul className="cl__list">{query.data?.records.map(c=><li key={c.id}><button className={`ci ${c.id===selected?'is-active':''} ${c.unread?'has-unread':''}`} onClick={()=>pick(c.id)} aria-current={c.id===selected?'true':undefined}>
      <span className="ci__main"><span className="ci__title">{c.title}</span><span className="ci__preview">{c.participants}</span><span>{label(c.kind)} · <time dateTime={c.updated_at}>{new Date(c.updated_at).toLocaleString()}</time></span>{c.unread>0&&<span className="ci__unread">{c.unread} unread</span>}</span>
     </button></li>)}</ul>
     <nav className="cl__tools" aria-label="Conversation pages"><Button disabled={page===1} onClick={()=>setPage(x=>x-1)}>Previous conversations</Button><span>Page {page}</span><Button disabled={!query.data||page*20>=query.data.total} onClick={()=>setPage(x=>x+1)}>Next conversations</Button></nav>
    </section>}
    {(!narrow||selected)&&(selected?<DatabaseThread key={selected} id={selected} back={()=>setParams({})}/>:<section className="th th--empty"><p>Select a conversation to read its history.</p></section>)}
   </div>
  </div>
  <Modal open={creating} onClose={()=>setCreating(false)} title="New private conversation"><CreateConversation onCreated={id=>{setCreating(false);connection.refresh();pick(id);}}/></Modal>
 </PageContainer>;
}

function DatabaseThread({id,back}:{id:string;back:()=>void}){
 const {session,role}=useAuth();const connection=usePersistentNotifications();const [before,setBefore]=useState<string|null>(null);const [membersOpen,setMembersOpen]=useState(false);
 const query=useLogisticsQuery<History>('conversation_history',{p_conversation:id,p_before:before},connection.revision);
 const [body,setBody]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const lock=useRef(false);const pending=useRef<{body:string;id:string}|null>(null);
 async function perform(action:()=>Promise<unknown>,message:string){if(lock.current)return;lock.current=true;setBusy(true);setError('');setSuccess('');try{await action();setSuccess(message);connection.refresh();}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 async function send(e:React.FormEvent){e.preventDefault();if(!session||lock.current)return;const text=body.trim();if(pending.current?.body!==text)pending.current={body:text,id:crypto.randomUUID()};const request=pending.current;
  await perform(async()=>{await sendConversationMessage(session,request.id,id,text);setBody('');pending.current=null;setBefore(null);},'Message saved.');
 }
 const latest=query.data?.records.at(-1);const own=query.data?.members.find(m=>m.id===session?.user.id);
 return <section className="th" aria-label="Message history">
  <header className="th__head"><Button onClick={back}>Back to conversations</Button><div className="th__title"><h2>{query.data?.conversation.title??'Conversation'}</h2><p>Only active conversation members can access this history.</p></div></header>
  {error&&<p role="alert">{error}</p>}{success&&<p role="status">{success}</p>}
  {query.loading&&<p role="status">Loading message history…</p>}{query.error&&<p role="alert">{query.error} This conversation may be unavailable or your access may have changed.</p>}
  {query.data&&<>
   <div className="live-message-actions"><Button disabled={!query.data.has_older||busy} onClick={()=>setBefore(query.data!.records[0].sequence)}>Older messages</Button><Button disabled={!before||busy} onClick={()=>setBefore(null)}>Latest messages</Button><Button disabled={busy||!latest||!own||BigInt(own.last_read_seq)>=BigInt(latest.sequence)} onClick={()=>void perform(()=>readConversation(session!,id,latest!.sequence),'Displayed messages marked as read.')}>Mark displayed messages read</Button></div>
   <details className="live-members" open={membersOpen}><summary onClick={e=>{e.preventDefault();setMembersOpen(v=>!v);}}>{query.data.members.length} conversation members</summary><ul>{query.data.members.map(m=><li key={m.id}>{m.name}{m.id===session?.user.id?' (you)':''}<small> · {m.id}</small>
    {role==='coordinator'&&query.data?.conversation.kind==='group'&&query.data.conversation.created_by===session?.user.id&&m.id!==session.user.id&&<Button disabled={busy} onClick={()=>void perform(()=>setConversationMember(session,id,m.id,false),'Member removed. Access revoked.')}>Remove {m.name}</Button>}</li>)}</ul>
    {role==='coordinator'&&query.data.conversation.kind==='group'&&query.data.conversation.created_by===session?.user.id&&<AddMember conversation={id} existing={query.data.members.map(m=>m.id)} disabled={busy} onAdd={user=>perform(()=>setConversationMember(session!,id,user,true),'Member added with access to conversation history.')}/>}
   </details>
  </>}
  <ol className="th__log" aria-label="Messages">{query.data?.records.map(m=><li key={m.id} className={`msg ${m.sender_id===session?.user.id?'msg--mine':''}`}><div className="msg__meta"><span className="msg__sender">{m.sender_name}{m.sender_id===session?.user.id?' (you)':''}</span><time dateTime={m.created_at}>{new Date(m.created_at).toLocaleString()}</time></div><small>Sender ID: {m.sender_id}</small><p className="msg__body">{m.body}</p>{m.sender_id===session?.user.id&&<small>{m.read_count?`Read by ${m.read_count} member${m.read_count===1?'':'s'}`:'Saved · not yet marked read'}</small>}</li>)}{query.data?.records.length===0&&<li className="th__empty">No messages yet. Start the conversation.</li>}</ol>
  <form className="live-message-compose" onSubmit={e=>void send(e)}><Textarea label="Message" value={body} maxLength={4000} required disabled={busy} onChange={e=>setBody(e.target.value)} hint="Up to 4,000 characters. Read status changes when a member marks messages as read."/><Button variant="primary" type="submit" disabled={busy||!body.trim()||!query.data}>{busy?'Saving…':'Send message'}</Button></form>
 </section>;
}

function AddMember({conversation,existing,disabled,onAdd}:{conversation:string;existing:string[];disabled:boolean;onAdd:(user:string)=>Promise<void>}){
 const {membership}=useAuth();const [user,setUser]=useState('');const options=useLogisticsQuery<{id:string;name:string;role:string}[]>('message_recipients',{p_community:membership?.community_id});
 return <div className="stack" data-conversation={conversation}><p>Added members can read the full conversation history.</p>{options.error&&<p role="alert">{options.error}</p>}<Select label="Add approved member" value={user} placeholder={options.loading?'Loading…':'Choose member'} options={(options.data??[]).filter(m=>!existing.includes(m.id)).map(m=>({value:m.id,label:`${m.name} · ${label(m.role)}`}))} onChange={e=>setUser(e.target.value)}/><Button disabled={disabled||!user||existing.includes(user)} onClick={()=>void onAdd(user)}>Add member</Button></div>;
}

function CreateConversation({onCreated}:{onCreated:(id:string)=>void}){
 const {session,membership,role}=useAuth();const [kind,setKind]=useState<'direct'|'group'>('direct');const [title,setTitle]=useState('Private conversation');const [members,setMembers]=useState<string[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const lock=useRef(false);const pending=useRef<{key:string;id:string}|null>(null);
 const options=useLogisticsQuery<{id:string;name:string;role:string}[]>('message_recipients',{p_community:membership?.community_id});
 async function submit(e:React.FormEvent){e.preventDefault();if(!session||!membership?.community_id||lock.current)return;lock.current=true;setBusy(true);setError('');const key=JSON.stringify([kind,title,members]);if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};try{onCreated(await createConversation(session,pending.current.id,membership.community_id,kind,title,members));}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 return <form className="stack" onSubmit={e=>void submit(e)}><p>Direct conversations involve a coordinator. Coordinators can create groups of up to 50 approved community members, including themselves.</p>
  {role==='coordinator'&&<Select label="Conversation type" value={kind} options={[{value:'direct',label:'Private direct conversation'},{value:'group',label:'Authorized group'}]} onChange={e=>{setKind(e.target.value as 'direct'|'group');setMembers([]);}}/>}
  <Input label="Conversation title" value={title} required maxLength={120} onChange={e=>setTitle(e.target.value)}/>
  {options.loading&&<p role="status">Loading authorized recipients…</p>}{options.error&&<p role="alert">{options.error}</p>}
  {kind==='direct'?<Select label="Recipient" value={members[0]??''} required placeholder="Choose recipient" options={(options.data??[]).map(m=>({value:m.id,label:`${m.name} · ${label(m.role)}`}))} onChange={e=>setMembers(e.target.value?[e.target.value]:[])}/>:<fieldset><legend>Group members (required)</legend>{options.data?.map(m=><label className="live-member-choice" key={m.id}><input type="checkbox" checked={members.includes(m.id)} onChange={e=>setMembers(e.target.checked?[...members,m.id]:members.filter(id=>id!==m.id))}/>{m.name} · {label(m.role)}</label>)}</fieldset>}
  {error&&<p role="alert">{error}</p>}<Button type="submit" variant="primary" disabled={busy||!members.length||!title.trim()}>{busy?'Creating…':'Create conversation'}</Button>
 </form>;
}
