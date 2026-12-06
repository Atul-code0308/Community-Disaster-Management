import {useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {Button,Card,Select,Textarea} from '@/components/ui';
import {PageContainer} from '@/layout/PageContainer';
import {useAuth} from '@/layout/AuthContext';
import {usePersistentNotifications,NotificationProvider} from '@/layout/NotificationContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {markNotification,notificationHref,sendMessage,type NotificationResult,type OperationalMessage} from '@/lib/alertBackend';
import {incidentDemoMode,label} from '@/lib/incidentBackend';
import '@/components/alerts/liveAlerts.css';
export default function NotificationsPage(){return <PageContainer title="Notification center" description="Private in-app updates for your account."><NotificationCenter/></PageContainer>;}
export function ApplicantNotifications(){return <NotificationProvider><NotificationCenter applicant/></NotificationProvider>;}
export function NotificationCenter({applicant=false}:{applicant?:boolean}){
 const {session,membership}=useAuth();const connection=usePersistentNotifications();const [params]=useSearchParams();const [page,setPage]=useState(1);const [category,setCategory]=useState(applicant?'registration':'');const [unread,setUnread]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);
 const query=useLogisticsQuery<NotificationResult>('list_notifications',{p_page:page,p_category:category,p_unread:unread},connection.revision,!incidentDemoMode);
 const message=useLogisticsQuery<OperationalMessage|null>('get_operational_message',{p_id:params.get('message')},connection.revision,!!params.get('message')&&!applicant&&!incidentDemoMode);
 async function mark(id:string,read:boolean){if(!session||lock.current)return;lock.current=true;setBusy(true);setError('');try{await markNotification(session,id,read);setSuccess(read?'Marked as read.':'Marked as unread.');connection.refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);lock.current=false;}}
 if(incidentDemoMode)return <Card title="Demonstration mode"><p>The navigation bell shows demonstration updates. Persistent notifications require backend mode.</p></Card>;
 return <div className="stack"><p>{query.error?'Backend unavailable':query.data?'Live database':'Loading database notifications'} · Realtime: {connection.realtime}. External delivery is not configured by this interface.</p>
 {query.data&&<p role="status">{query.data.unread} unread notifications</p>}
 <div className="live-alert-grid"><Select label="Notification category" value={category} options={[{value:'',label:'All categories'},...(applicant?['registration']:['assignment','incident','help_request','alert','resource','shelter','message','registration']).map(value=>({value,label:label(value)}))]} onChange={e=>{setCategory(e.target.value);setPage(1);}}/>
 <Select label="Read status" value={unread?'unread':'all'} options={[{value:'all',label:'All notifications'},{value:'unread',label:'Unread only'}]} onChange={e=>{setUnread(e.target.value==='unread');setPage(1);}}/><Button onClick={connection.refresh}>Refresh notifications</Button></div>
 {error&&<p role="alert">{error}</p>}{success&&<p role="status">{success}</p>}{query.loading&&<p role="status">Loading notifications…</p>}{query.error&&<p role="alert">{query.error}</p>}
 {params.get('message')&&!applicant&&<Card title="Private operational message">{message.loading?<p>Loading message…</p>:message.error?<p role="alert">{message.error}</p>:message.data?<><p className="live-alert-text">{message.data.body}</p><p>{message.data.sender_id===session?.user.id?'Sent by you':'Received'} · {new Date(message.data.created_at).toLocaleString()}</p></>:<p>Message unavailable or access no longer permitted.</p>}</Card>}
 {query.data?.records.length===0&&<Card title="No notifications"><p>No updates match your filters.</p></Card>}
 {query.data?.records.map(n=><Card key={n.id} className={!n.read_at?'notification-unread':''} title={n.title} description={`${label(n.category)} · ${new Date(n.created_at).toLocaleString()}`}><div className="stack"><p>{n.read_at?'Read':'Unread'} · {n.body}</p><div className="live-alert-actions">{n.href==='/notifications'?<p>Use your existing private help-request tracking link for details.</p>:<Link className="btn" to={notificationHref(n.href)}>Open related {n.category==='help_request'?'updates':label(n.category).toLowerCase()}</Link>}<Button disabled={busy} onClick={()=>void mark(n.id,!n.read_at)}>Mark as {n.read_at?'unread':'read'}</Button></div></div></Card>)}
 {query.data&&<div className="live-alert-actions"><Button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page} · {query.data.total} notifications</span><Button disabled={page*20>=query.data.total} onClick={()=>setPage(p=>p+1)}>Next</Button></div>}
 {!applicant&&membership?.community_id&&<MessageComposer onSent={()=>{setSuccess('Message saved. An in-app notification was created for the recipient.');connection.refresh();}}/>}
 </div>;
}
function MessageComposer({onSent}:{onSent:()=>void}){
 const {session,membership}=useAuth();const recipients=useLogisticsQuery<{id:string;name:string;role:string}[]>('message_recipients',{p_community:membership?.community_id});const [recipient,setRecipient]=useState('');const [body,setBody]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);const pending=useRef<{key:string;id:string}|null>(null);
 async function submit(e:React.FormEvent){e.preventDefault();if(!session||!membership?.community_id||lock.current)return;lock.current=true;setBusy(true);setError('');const key=JSON.stringify([recipient,body]);if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};try{await sendMessage(session,pending.current.id,membership.community_id,recipient,body);setBody('');pending.current=null;onSent();}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 return <Card title="Contact your coordination team" description="Private database messages involving a coordinator. Messages are also available in your conversation history."><form className="stack" onSubmit={e=>void submit(e)}>
 {recipients.error&&<p role="alert">{recipients.error}</p>}<Select label="Recipient" required placeholder={recipients.loading?'Loading recipients…':'Choose recipient'} value={recipient} options={(recipients.data??[]).map(r=>({value:r.id,label:`${r.name} · ${label(r.role)}`}))} onChange={e=>setRecipient(e.target.value)}/><Textarea label="Message" required maxLength={4000} value={body} onChange={e=>setBody(e.target.value)}/>{error&&<p role="alert">{error}</p>}<Button type="submit" disabled={busy||!recipient||!body.trim()}>{busy?'Sending…':'Send in-app message'}</Button></form></Card>;
}
