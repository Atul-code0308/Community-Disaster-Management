import {useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {Button,Card,Input,Select,Textarea,Modal,StatusBadge} from '@/components/ui';
import {PageContainer} from '@/layout/PageContainer';
import {useAuth} from '@/layout/AuthContext';
import {usePersistentNotifications} from '@/layout/NotificationContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {ALERT_SEVERITIES,ALERT_STATUSES,acknowledgeAlert,saveAlert,type AlertDraft,type AlertResult,type DatabaseAlert} from '@/lib/alertBackend';
import {label} from '@/lib/incidentBackend';
import './liveAlerts.css';
const options=(values:readonly string[],all?:string)=>[...(all?[{value:'',label:all}]:[]),...values.map(value=>({value,label:label(value)}))];
const time=(value:string|null)=>value?new Date(value).toLocaleString():'No scheduled expiration';
const empty:AlertDraft={title:'',description:'',category:'flood',severity:'high',affected_location:'',latitude:'',longitude:'',issuing_authority:'',expires_at:null,status:'draft'};
export default function LiveAlerts(){
 const {session,membership,role}=useAuth();const connection=usePersistentNotifications();const [params,setParams]=useSearchParams();
 const [page,setPage]=useState(1);const [search,setSearch]=useState('');const [severity,setSeverity]=useState('');const [category,setCategory]=useState('');const [status,setStatus]=useState('');const [location,setLocation]=useState('');
 const [editing,setEditing]=useState<DatabaseAlert|'new'|null>(null);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [busy,setBusy]=useState(false);const locked=useRef(false);
 const community=membership?.community_id;const selected=params.get('alert');
 const query=useLogisticsQuery<AlertResult>('list_emergency_alerts',{p_community:community,p_page:page,p_search:search,p_severity:severity,p_category:category,p_status:status,p_location:location,p_id:selected},connection.revision,!!community);
 async function acknowledge(a:DatabaseAlert){if(!session||locked.current)return;locked.current=true;setBusy(true);setError('');try{await acknowledgeAlert(session,a.id,a.version);setSuccess('Acknowledgement saved for this version.');connection.refresh();}catch(e){setError((e as Error).message);}finally{locked.current=false;setBusy(false);}}
 return <PageContainer title="Alert Center" description="Emergency alerts for your approved community." actions={role==='coordinator'?<Button variant="danger" onClick={()=>{setError('');setEditing('new');}}>Create emergency alert</Button>:undefined}>
 <div className="stack"><p className="alert-count">{query.error?'Backend unavailable':query.data?'Live database':'Connecting to database'} · Realtime: {connection.realtime}. In-app only; no SMS, email, push or emergency dispatch.</p>
 <Card title="Find alerts"><div className="live-alert-grid">
 <Input label="Search alerts" value={search} maxLength={200} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
 <Input label="Affected location" value={location} maxLength={200} onChange={e=>{setLocation(e.target.value);setPage(1);}}/>
 <Select label="Severity" options={options(ALERT_SEVERITIES,'All severities')} value={severity} onChange={e=>{setSeverity(e.target.value);setPage(1);}}/>
 <Input label="Category filter" hint="Exact category, such as flood" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}/>
 <Select label="Status" options={options(ALERT_STATUSES,'All statuses')} value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}/>
 <Button onClick={()=>connection.refresh()}>Refresh alerts</Button></div></Card>
 {selected&&<Button onClick={()=>{setParams({});setPage(1);}}>Show all alerts</Button>}
 {error&&<p role="alert">{error}</p>}{success&&<p role="status">{success}</p>}
 {query.loading&&<p role="status">Loading alerts…</p>}{query.error&&<Card title="Alerts unavailable"><p role="alert">{query.error}</p><Button onClick={connection.refresh}>Try again</Button></Card>}
 {query.data?.records.length===0&&<Card title="No alerts found"><p>No permitted alerts match these filters. A linked alert may be unavailable to your account.</p></Card>}
 {query.data?.records.map(a=><Card key={a.id} className={a.severity==='critical'&&a.effective_status==='published'?'live-alert-critical':''} title={a.title} description={`${a.affected_location} · ${label(a.category)}`}>
 <div className="stack"><div className="live-alert-actions"><StatusBadge status={a.severity==='critical'?'critical':a.severity==='high'?'warning':'info'} label={`${label(a.severity)} · ${label(a.effective_status)}`}/><span>{a.issuing_authority}</span></div>
 <p className="live-alert-text">{a.description}</p><p>Created {time(a.created_at)}<br/>Updated {time(a.updated_at)} · Version {a.version}<br/>Expires: {time(a.expires_at)}</p>
 {a.latitude!==null&&a.latitude!==''&&<p>Coordinates: {a.latitude}, {a.longitude}</p>}
 <div className="live-alert-actions">{a.effective_status==='published'&&<Button disabled={busy||a.acknowledged} onClick={()=>void acknowledge(a)}>{a.acknowledged?'Acknowledged':'Acknowledge this alert'}</Button>}{role==='coordinator'&&<Button onClick={()=>setEditing(a)}>Manage alert</Button>}</div></div></Card>)}
 {query.data&&<div className="live-alert-actions"><Button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page} · {query.data.total} alerts</span><Button disabled={page*20>=query.data.total} onClick={()=>setPage(p=>p+1)}>Next</Button></div>}
 </div>
 {editing&&<AlertEditor key={editing==='new'?'new':`${editing.id}:${editing.version}`} alert={editing==='new'?null:editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);setSuccess('Alert saved to the database. Published changes create in-app notifications.');connection.refresh();}}/>}
 </PageContainer>;
}
function AlertEditor({alert,onClose,onSaved}:{alert:DatabaseAlert|null;onClose:()=>void;onSaved:()=>void}){
 const {session,membership}=useAuth();const [draft,setDraft]=useState<AlertDraft>(alert??empty);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);const id=useRef(alert?.id??crypto.randomUUID());
 const field=(key:keyof AlertDraft,value:string|null)=>setDraft(d=>({...d,[key]:value}));
 const localTime=draft.expires_at?new Date(new Date(draft.expires_at).getTime()-new Date(draft.expires_at).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
 const statuses=alert?.status==='closed'||alert?.status==='expired'?[alert.status]:alert?.status==='published'?['published','closed','expired']:['draft','published'];
 async function submit(e:React.FormEvent){e.preventDefault();if(!session||!membership?.community_id||lock.current)return;lock.current=true;setBusy(true);setError('');try{await saveAlert(session,id.current,membership.community_id,alert?.version??null,draft);onSaved();}catch(e){setError((e as Error).message+' Refresh before retrying if the previous result is uncertain.');}finally{setBusy(false);lock.current=false;}}
 return <Modal open onClose={()=>{if(!busy)onClose();}} title={alert?'Manage emergency alert':'Create emergency alert'} size="lg"><form className="stack" onSubmit={e=>void submit(e)}>
 <Input label="Alert title" required minLength={3} maxLength={160} value={draft.title} onChange={e=>field('title',e.target.value)}/>
 <Textarea label="Description and safety instructions" required minLength={10} maxLength={6000} value={draft.description} onChange={e=>field('description',e.target.value)}/>
 <div className="live-alert-grid"><Input label="Category" required minLength={2} maxLength={80} value={draft.category} onChange={e=>field('category',e.target.value)}/><Select label="Severity" options={options(ALERT_SEVERITIES)} value={draft.severity} onChange={e=>field('severity',e.target.value)}/>
 <Input label="Affected area" required minLength={2} maxLength={300} value={draft.affected_location} onChange={e=>field('affected_location',e.target.value)}/><Input label="Issuing authority" required minLength={2} maxLength={200} value={draft.issuing_authority} onChange={e=>field('issuing_authority',e.target.value)}/>
 <Input label="Latitude (optional)" type="number" step="any" min={-90} max={90} value={draft.latitude??''} onChange={e=>field('latitude',e.target.value)}/><Input label="Longitude (optional)" type="number" step="any" min={-180} max={180} value={draft.longitude??''} onChange={e=>field('longitude',e.target.value)}/>
 <Input label="Expiration (local time, optional)" type="datetime-local" value={localTime} onChange={e=>field('expires_at',e.target.value?new Date(e.target.value).toISOString():null)}/><Select label="Alert status" options={options(statuses)} value={draft.status} onChange={e=>field('status',e.target.value)}/></div>
 <p>Publishing makes this alert visible to approved community members and creates in-app notifications. Acknowledgement means it was read, not that assistance was dispatched.</p>
 {error&&<p role="alert">{error}</p>}<div className="live-alert-actions"><Button type="submit" variant="primary" disabled={busy}>{busy?'Saving…':draft.status==='published'?'Save and publish':'Save alert'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></div>
 </form></Modal>;
}
