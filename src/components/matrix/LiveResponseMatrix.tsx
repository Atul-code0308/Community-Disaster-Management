import {useOperationalRevision} from '@/lib/operationalUpdates';
import AssignmentWorkspace from '@/components/assignments/AssignmentWorkspace';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, EmergencyBanner, Input, LoadingState, Modal, Select, StatusBadge, Textarea } from '@/components/ui';
import { useAuth } from '@/layout/AuthContext';
import { HELP_STATES, INCIDENT_STATES, incidentRpc, label, openIncidentDocument, type ResponseOptions, type ResponsePage, type ResponseRecord } from '@/lib/incidentBackend';
import '@/styles/live-response.css';

const severityBadge=(value:string):'critical'|'high'|'warning'|'info'=>value==='medium'?'warning':value==='low'?'info':value==='critical'?'critical':'high';
export function LiveResponseMatrix({mine=false,revision=0}:{mine?:boolean;revision?:number}) {
 const operationalRevision=useOperationalRevision();
 const {session,membership,role}=useAuth(); const community=membership?.community_id;
 const [params,setParams]=useSearchParams();
 const [search,setSearch]=useState('');const [priority,setPriority]=useState('');const [status,setStatus]=useState('');const [kind,setKind]=useState('');const [page,setPage]=useState(0);
 const [data,setData]=useState<ResponsePage>();const [error,setError]=useState('');const [loading,setLoading]=useState(true);const [refresh,setRefresh]=useState(0);
 const [selection,setSelection]=useState<{kind:'incident'|'help';id:string}|null>(params.get('incident')?{kind:'incident',id:params.get('incident')!}:params.get('help')?{kind:'help',id:params.get('help')!}:null);
 const key=`${operationalRevision}:${session?.access_token}:${session?.user.id}:${community}:${mine}:${page}:${search}:${priority}:${status}:${kind}:${revision}:${refresh}`;
 const [loadedKey,setLoadedKey]=useState('');
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setData(undefined);
  if(!session||!community) {setLoading(false);setError('An approved community membership is required.');return;}
  const args=mine?{p_community:community,p_page:page}:{p_community:community,p_page:page,p_search:search,p_priority:priority,p_status:status,p_kind:kind};
  const timer=setTimeout(()=>void incidentRpc<ResponsePage>(session,mine?'my_incidents':'list_response_matrix',args,controller.signal)
   .then(value=>{if(!controller.signal.aborted){setData(value);setLoadedKey(key);}})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);}),150);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[key,session,community,mine,page,search,priority,status,kind]);
 const visible=data&&loadedKey===key?data:undefined;
 function filter(set:(v:string)=>void,value:string){set(value);setPage(0);}
 return <div className="stack">
 <p className="data-source" role="status">{loading?'Connecting to database…':error?'Backend unavailable':'Live database'} · {mine?'Your submitted incidents':'Authorized community records'} · Application coordination does not confirm emergency dispatch.</p>
 {!mine&&<div className="form-grid">
 <Input label="Search reference, category or location" value={search} onChange={e=>filter(setSearch,e.target.value)}/>
 <Select label="Priority" value={priority} onChange={e=>filter(setPriority,e.target.value)} options={[{value:'',label:'All priorities'},...['critical','high','medium','low'].map(value=>({value,label:label(value)}))]}/>
 <Select label="Record type" value={kind} onChange={e=>filter(setKind,e.target.value)} options={[{value:'',label:'Incidents and help requests'},{value:'incident',label:'Incidents'},{value:'help',label:'Help requests'}]}/>
 <Select label="Status" value={status} onChange={e=>filter(setStatus,e.target.value)} options={[{value:'',label:'All statuses'},...[...INCIDENT_STATES,...HELP_STATES].map(value=>({value,label:label(value)}))]}/>
 </div>}
 <Button onClick={()=>setRefresh(v=>v+1)} disabled={loading}>Refresh records</Button>
 {loading&&<LoadingState label="Loading protected records…"/>}
 {error&&<EmergencyBanner status="high" title="Could not load records">{error}</EmergencyBanner>}
 {visible&&visible.records.length===0&&<Card title={mine?'No reports yet':'No matching incidents or help requests'} description="Only records you are authorized to access are shown. Change filters or refresh after a submission."/>}
 <div className="live-response-grid">{visible?.records.map(record=><Card key={`${record.kind}:${record.id}`} title={record.title}>
 <p className="live-reference">{record.reference}</p>
 <p>{label(record.category)} · {record.location}</p>
 <p>Priority: <StatusBadge status={severityBadge(record.priority)}/> · {label(record.status)}</p>
 <dl className="live-facts"><dt>Severity</dt><dd>{label(record.severity)}</dd><dt>Rescue team</dt><dd>{record.team_name||'Unassigned'}</dd>
 <dt>Volunteers</dt><dd>{record.volunteer_ids.length} assigned</dd><dt>Resources</dt><dd>{record.resources.map(r=>`${r.name}: ${r.quantity} ${r.unit}`).join(', ')||'None allocated'}</dd>
 <dt>Shelter</dt><dd>{record.shelter_name||'Not associated'}</dd><dt>Updated</dt><dd><time dateTime={record.updated_at}>{new Date(record.updated_at).toLocaleString()}</time></dd></dl>
 <Button onClick={()=>setSelection({kind:record.kind,id:record.id})}>Quick view</Button>
 </Card>)}</div>
 {visible&&<nav aria-label="Record pages" className="live-pagination"><Button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page+1} · {visible.total} records</span><Button disabled={(page+1)*20>=visible.total} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>}
 {selection&&<ResponseDetail key={`${session?.user.id}:${community}:${selection.kind}:${selection.id}`} selection={selection} editable={!mine&&role==='coordinator'} onClose={()=>{setSelection(null);if(params.has('incident')||params.has('help')){params.delete('incident');params.delete('help');setParams(params,{replace:true});}}} onSaved={()=>setRefresh(v=>v+1)}/>}
 </div>;
}

function ResponseDetail({selection,editable,onClose,onSaved}:{selection:{kind:'incident'|'help';id:string};editable:boolean;onClose:()=>void;onSaved:()=>void}) {
 const {session,membership}=useAuth();const [record,setRecord]=useState<ResponseRecord>();const [options,setOptions]=useState<ResponseOptions>();const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [success,setSuccess]=useState('');
 const lock=useRef(false); const [state,setState]=useState('');const [priority,setPriority]=useState('');const [team,setTeam]=useState('');const [volunteers,setVolunteers]=useState<string[]>([]);const [shelter,setShelter]=useState('');const [note,setNote]=useState('');const [resource,setResource]=useState('');const [quantity,setQuantity]=useState('0');const [version,setVersion]=useState(0);
 useEffect(()=>{
  if(!session)return;const controller=new AbortController();setError('');setRecord(undefined);
  void Promise.all([incidentRpc<ResponseRecord>(session,'get_response_detail',{p_kind:selection.kind,p_id:selection.id},controller.signal),editable?incidentRpc<ResponseOptions>(session,'response_options',{p_community:membership?.community_id},controller.signal):Promise.resolve(undefined)])
  .then(([value,choices])=>{if(controller.signal.aborted)return;setRecord(value);setOptions(choices);setState(value.status);setPriority(value.priority);setTeam(value.team_id||'');setVolunteers(value.volunteer_ids);setShelter(value.shelter_id||'');setResource('');setQuantity('0');setNote('');})
  .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return ()=>controller.abort();
 },[session,membership?.community_id,selection.id,selection.kind,editable,version]);
 async function save(){
  if(lock.current||!session||!record)return;lock.current=true;setBusy(true);setError('');setSuccess('');
  try{
   if(resource&&(!/^\d+$/.test(quantity)||!Number.isSafeInteger(Number(quantity))))throw new Error('Enter a nonnegative whole resource quantity.');
   await incidentRpc(session,'manage_response',{p_kind:record.kind,p_id:record.id,p_expected:record.updated_at,p_status:state,p_priority:priority,p_team:team||null,p_volunteers:volunteers,p_shelter:shelter||null,p_note:note,p_resource:resource||null,p_quantity:Number(quantity)});
   setSuccess('Changes saved to the database. No real-world dispatch is confirmed.');onSaved();setVersion(v=>v+1);
  }catch(e){setError(e instanceof Error?e.message:'Save failed.');}finally{lock.current=false;setBusy(false);}
 }
 const states:readonly string[]=record?.kind==='help'?HELP_STATES:INCIDENT_STATES;
 const allowed=record?states.slice(states.indexOf(record.status),states.indexOf(record.status)+2):[];
 const choices=(values:{id:string;name:string}[],empty:string)=>[{value:'',label:empty},...values.map(v=>({value:v.id,label:v.name}))];
 return <Modal open onClose={()=>{if(!busy)onClose();}} title="Response details" size="lg">
 {error&&<EmergencyBanner status="high" title="Action unavailable">{error}<Button onClick={()=>setVersion(v=>v+1)} disabled={busy}>Reload details</Button></EmergencyBanner>}
 {success&&<p role="status">{success}</p>}
 {!record&&!error&&<LoadingState label="Loading details…"/>}
 {record&&<div className="stack"><h3>{record.title}</h3><p className="live-reference">{record.reference}</p><p>{record.description}</p>
 <p>{record.location}{record.latitude!==null?` (${record.latitude}, ${record.longitude})`:''}</p>
 <p>{record.people_affected} people affected · {record.assistance||'No additional assistance details'}</p>
 <p>Reported: {new Date(record.reported_at).toLocaleString()} · Updated: {new Date(record.updated_at).toLocaleString()}</p>
 <p>Reporter: {[record.contact?.name,record.contact?.phone,record.contact?.email].filter(Boolean).join(' · ')||'Not provided'}</p>
 {record.documents?.map(document=><Button key={document.path} onClick={()=>{if(session)void openIncidentDocument(session,document).then(url=>{const a=window.document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.click();}).catch(e=>setError(e.message));}}>Open {document.name}</Button>)}
 {editable&&options&&<fieldset disabled={busy} className="live-editor"><legend>Coordinator review and assignment</legend><div className="form-grid">
 <Select label="Workflow status" value={state} options={allowed.map(value=>({value,label:label(value)}))} onChange={e=>setState(e.target.value)}/>
 <Select label="Operational priority" value={priority} options={['critical','high','medium','low'].map(value=>({value,label:label(value)}))} onChange={e=>setPriority(e.target.value)}/>
 <p>Rescue team: {record.team_name||'Unassigned'}. Manage offers in Responder assignments below.</p>
 <Select label="Associated shelter" value={shelter} options={choices(options.shelters,'No shelter')} onChange={e=>setShelter(e.target.value)}/>
 </div><p>{volunteers.length} volunteer assignment(s). Use the responder task controls below to offer or cancel assignments.</p>
 <div className="form-grid"><Select label="Resource to allocate or revise" value={resource} options={choices(options.resources.map(r=>({...r,name:`${r.name} (${r.quantity} ${r.unit} available)`})),'Keep allocations unchanged')} onChange={e=>{setResource(e.target.value);setQuantity(String(record.resources.find(r=>r.id===e.target.value)?.quantity||0));}}/>
 <Input label="Total allocated quantity (0 releases allocation)" type="number" min={0} step={1} value={quantity} disabled={!resource} onChange={e=>setQuantity(e.target.value)}/></div>
 <Textarea label="Coordination note (visible to authorized reporter/responders)" value={note} maxLength={2000} onChange={e=>setNote(e.target.value)}/>
 <Button onClick={()=>void save()} disabled={busy}>{busy?'Saving…':'Save coordination update'}</Button></fieldset>}
 {editable&&<section><h3>Responder assignments</h3><AssignmentWorkspace target={record} onMutation={()=>{onSaved();setVersion(v=>v+1);setSuccess('Assignment changes saved to the database.');}}/></section>}
 <section><h3>Status and coordination history</h3><ol className="live-history">{record.history?.map(event=><li key={event.id}><strong>{label(event.status)}</strong><p>{event.note}</p><time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time><small> · {event.actor_id?`User ${event.actor_id}`:'System / imported'}</small></li>)}</ol></section>
 </div>}</Modal>;
}
