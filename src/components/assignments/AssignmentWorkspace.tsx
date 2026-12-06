import {Link} from 'react-router-dom';
import {useOperationalRevision} from '@/lib/operationalUpdates';
import {useEffect,useRef,useState} from 'react';
import {Button,Card,EmergencyBanner,Input,LoadingState,Modal,Select,StatusBadge,Textarea} from '@/components/ui';
import {EmergencyContactPanel} from '@/components/account/EmergencyContactPanel';
import {useAuth} from '@/layout/AuthContext';
import {PageContainer} from '@/layout/PageContainer';
import {incidentRpc,label,type ResponsePage,type ResponseRecord} from '@/lib/incidentBackend';
import {actionLabel,listAssignments,responderRoster,saveResponderProfile,taskActions,updateAssignment,type Assignment,type AssignmentPage,type ResponderProfile,type ResponderRoster,type TaskStatus} from '@/lib/assignmentsBackend';
import '@/styles/assignments.css';

export default function AssignmentWorkspace({dashboard=false,target,onMutation}:{dashboard?:boolean;target?:ResponseRecord;onMutation?:()=>void}){
 const operationalRevision=useOperationalRevision();
 const {session,membership,role}=useAuth();const community=membership?.community_id;const coordinator=role==='coordinator';
 const [data,setData]=useState<AssignmentPage>();const [roster,setRoster]=useState<ResponderRoster>();const [error,setError]=useState('');const [loading,setLoading]=useState(true);
 const [page,setPage]=useState(0);const [filter,setFilter]=useState('active');const [revision,setRevision]=useState(0);const [loaded,setLoaded]=useState('');const [saved,setSaved]=useState('');
 const key=`${operationalRevision}:${session?.access_token}:${session?.user.id}:${community}:${page}:${filter}:${revision}:${target?.id}`;
 const refresh=()=>setRevision(v=>v+1);const onSaved=()=>{setSaved('Changes saved to the database.');refresh();onMutation?.();};
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setData(undefined);setRoster(undefined);
  if(!session||!community){setError('An approved community membership is required.');setLoading(false);return;}
  void Promise.all([listAssignments(session,community,page,filter,target?.id,controller.signal),responderRoster(session,community,controller.signal)])
  .then(([tasks,people])=>{if(!controller.signal.aborted){setData(tasks);setRoster(people);setLoaded(key);}})
  .catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[key,session,community,page,filter,target?.id]);
 const visible=loaded===key?data:undefined;const people=loaded===key?roster:undefined;
 const title=dashboard?(role==='rescue_team'?'Rescue team Dashboard':role==='team_member'?'Team Member Dashboard':'Volunteer Dashboard'):'Assignments';
 const content=<div className="stack">
 <p role="status">{loading?'Loading protected records…':error?'Backend unavailable':'Live database'} · Assignment acceptance records an application action, not emergency dispatch.</p>
 {saved&&<p role="status">{saved}</p>}
 <div className="assignment-toolbar"><Select label="Show assignments" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}} options={[{value:'active',label:'Current assignments'},{value:'history',label:'Assignment history'},{value:'all',label:'All assignments'}]}/><Button disabled={loading} onClick={refresh}>Refresh assignments</Button></div>
 {error&&<EmergencyBanner status="high" title="Assignments unavailable">{error}</EmergencyBanner>}
 {loading&&<LoadingState label="Loading assignments and responder profiles…"/>}
 {visible&&<p><strong>{visible.completed_count}</strong> completed activities in this community.</p>}
 {coordinator&&people&&<CreateAssignment roster={people} target={target} onSaved={onSaved}/>}
 {visible&&visible.records.length===0&&<Card title={filter==='history'?'No assignment history yet':'No assignments to show'} description="Only your authorized community and responder records are shown. Refresh after a coordinator creates an offer."/>}
 <div className="assignment-grid">{visible?.records.map(task=><AssignmentCard key={`${task.id}:${task.version}`} task={task} coordinator={coordinator} onSaved={onSaved}/>)}</div>
 {visible&&<nav className="assignment-toolbar" aria-label="Assignment pages"><Button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page+1} · {visible.total} assignments</span><Button disabled={(page+1)*10>=visible.total} onClick={()=>setPage(p=>p+1)}>Next</Button></nav>}
 {!coordinator&&<Link className="btn btn--primary" to="/messages">Contact coordinator</Link>}
 {dashboard&&(role==='rescue_team'||role==='volunteer')&&<EmergencyContactPanel/>}
 {people&&!target&&<details open={coordinator} className="assignment-profiles"><summary>Profile and availability</summary><section aria-label="Responder profiles" className="assignment-grid">
 {people.teams.map(p=><ProfileCard key={`t-${p.id}`} profile={p} team coordinator={coordinator} onSaved={onSaved}/>)}
 {people.volunteers.map(p=><ProfileCard key={`v-${p.id}`} profile={p} coordinator={coordinator} onSaved={onSaved}/>)}
 {people.teams.length+people.volunteers.length===0&&<Card title="No responder profile available" description="A coordinator must link your approved membership to the appropriate team. No demonstration profile is shown."/>}
 </section></details>}

 </div>;
 return target?content:<PageContainer title={title} description="Current tasks first, with location, instructions and actions for your verified community.">{content}</PageContainer>;
}

function ProfileCard({profile,team=false,coordinator,onSaved}:{profile:ResponderProfile;team?:boolean;coordinator:boolean;onSaved:()=>void}){
 const {session,membership}=useAuth();const [skills,setSkills]=useState(profile.skills.join(', '));const [area,setArea]=useState(profile.service_area);const [availability,setAvailability]=useState(profile.availability);const [busy,setBusy]=useState(false);const lock=useRef(false);const [error,setError]=useState('');
 async function save(verification?:string){if(lock.current||!session||!membership?.community_id)return;lock.current=true;setBusy(true);setError('');try{
  if(verification)await incidentRpc(session,'review_rescue_team',{p_team:profile.id,p_status:verification});else await saveResponderProfile(session,membership.community_id,team?profile.id:null,skills,area,availability);
  onSaved();
 }catch(e){setError(e instanceof Error?e.message:'Profile update failed.');}finally{setBusy(false);lock.current=false;}}
 return <Card title={profile.name} description={`${team?'Rescue team':'Volunteer'} · ${label(profile.verification_status)} · ${profile.active_tasks?`${profile.active_tasks} active task(s)` : label(profile.availability)}`}>
 <div className="stack">{team&&<><p>Leader: {profile.leader_name||profile.leader_id||'Not assigned'}</p><details><summary>Team members ({profile.members?.length||0})</summary><ul>{profile.members?.map(m=><li key={m.id}>{m.name}</li>)}</ul></details></>}
 {profile.can_edit?<><Input label={team?'Specializations (comma separated)':'Skills (comma separated)'} value={skills} onChange={e=>setSkills(e.target.value)}/><Input label={team?'Operating area':'Service area'} maxLength={500} value={area} onChange={e=>setArea(e.target.value)}/>
 <Select label="Availability" value={availability} onChange={e=>setAvailability(e.target.value as typeof availability)} options={['available','busy','off_duty'].map(value=>({value,label:label(value)}))}/>
 <p>Changing availability does not cancel an existing assignment. An active task prevents new offers.</p><Button disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save profile and availability'}</Button></>:
 <><p>{team?'Specializations':'Skills'}: {profile.skills.join(', ')||'Not provided'}</p><p>{team?'Operating area':'Service area'}: {profile.service_area||'Not provided'}</p>{team&&!coordinator&&<p>Only the active team leader can change this team profile.</p>}</>}
 {team&&coordinator&&<div className="assignment-toolbar"><Button disabled={busy||profile.verification_status==='approved'} onClick={()=>void save('approved')}>Approve team</Button><Button disabled={busy||profile.verification_status==='suspended'} onClick={()=>void save('suspended')}>Suspend team</Button></div>}
 {error&&<p role="alert">{error}</p>}</div>
 </Card>;
}

export function AssignmentCard({task,coordinator,onSaved}:{task:Assignment;coordinator:boolean;onSaved:()=>void}){
 const [confirm,setConfirm]=useState<TaskStatus|null>(null);const {session}=useAuth();const [note,setNote]=useState('');const [instructions,setInstructions]=useState(task.instructions);const [priority,setPriority]=useState(task.priority);const [busy,setBusy]=useState(false);const lock=useRef(false);const [error,setError]=useState('');
 const active=['offered','accepted','in_progress'].includes(task.status);const progress=['offered','accepted','in_progress','completed'].indexOf(task.status);
 function requestAction(status:TaskStatus){if(['declined','cancelled','completed'].includes(status)){if(note.trim().length<3){setError('Add a short outcome or reason before continuing.');return;}setConfirm(status);}else void act(status);}
 async function act(status:TaskStatus,edit=false){if(lock.current||!session)return;lock.current=true;setBusy(true);setError('');try{
  await updateAssignment(session,task,status,note,edit?priority:undefined,edit?instructions:undefined);onSaved();
 }catch(e){setError(e instanceof Error?e.message:'Task update failed.');}finally{lock.current=false;setBusy(false);}}
 return <Card title={task.title} description={task.reference}>
 <div className="stack assignment-card"><p>Priority: <StatusBadge status={task.priority==='medium'?'warning':task.priority==='low'?'info':task.priority==='critical'?'critical':'high'}/></p>
 <p><strong>Location:</strong> {task.location||'Not supplied'} {task.latitude!==null?`(${task.latitude}, ${task.longitude})`:''}</p>
 <p><strong>Assigned to:</strong> {task.team_name||task.volunteer_name||task.volunteer_id}</p><p className="assignment-instructions"><strong>Task instructions:</strong> {task.instructions}</p>
 <strong>Status: {label(task.status)}</strong>{progress>=0&&<><progress max={3} value={progress} aria-label="Assignment progress"/><span>{['Awaiting response','Accepted','Work in progress','Completed'][progress]}</span></>}
 <time dateTime={task.updated_at}>Updated {new Date(task.updated_at).toLocaleString()}</time>
 {active&&<><Textarea label="Outcome / reason / progress note" maxLength={2000} value={note} onChange={e=>setNote(e.target.value)} hint="A reason is required to decline, cancel or complete a task."/>
 {coordinator?<><Textarea label="Task instructions" value={instructions} minLength={10} maxLength={4000} onChange={e=>setInstructions(e.target.value)}/><Select label="Task priority" value={priority} options={['critical','high','medium','low'].map(value=>({value,label:label(value)}))} onChange={e=>setPriority(e.target.value)}/>
 <div className="assignment-toolbar"><Button disabled={busy} onClick={()=>void act(task.status,true)}>Save task instructions</Button><Button disabled={busy} onClick={()=>requestAction('cancelled')}>Cancel assignment</Button>{task.status==='in_progress'&&<Button disabled={busy} onClick={()=>requestAction('completed')}>Record completion</Button>}</div></>:
 <div className="assignment-toolbar">{taskActions[task.status].map(status=><Button size="lg" key={status} disabled={busy} onClick={()=>requestAction(status)}>{busy?'Saving…':actionLabel[status]}</Button>)}</div>}</>}
 {task.completion_note&&<p>Latest note: {task.completion_note}</p>}{error&&<p role="alert">{error} Refresh the list before retrying if the record changed.</p>}
 <details><summary>Assignment history ({task.history.length})</summary><ol className="assignment-history">{task.history.map(h=><li key={h.id}><strong>{label(h.status)}</strong> · {new Date(h.created_at).toLocaleString()}<p>{h.note}</p><p>{h.details.instructions}</p><small>Responsible user: {h.actor_id||'System'}</small></li>)}</ol></details>
 <Modal open={confirm!==null} onClose={()=>{if(!busy)setConfirm(null);}} title="Confirm assignment update" description="This ends the current assignment and saves your outcome or reason." footer={<><Button disabled={busy} onClick={()=>setConfirm(null)}>Keep editing</Button><Button disabled={busy} variant="primary" onClick={()=>{if(confirm)void act(confirm).then(()=>setConfirm(null));}}>{busy?'Saving…':'Confirm update'}</Button></>}><p>{confirm&&label(confirm)} · {task.reference}</p><p>{note}</p></Modal>
 </div></Card>;
}

function CreateAssignment({roster,target,onSaved}:{roster:ResponderRoster;target?:ResponseRecord;onSaved:()=>void}){
 const {session,membership}=useAuth();const [targets,setTargets]=useState<ResponsePage>();const [query,setQuery]=useState('');const [page,setPage]=useState(0);const [selected,setSelected]=useState(target?`${target.kind}:${target.id}`:'');const [responder,setResponder]=useState('');const [instructions,setInstructions]=useState('');const [priority,setPriority]=useState('high');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [attempted,setAttempted]=useState(false);const id=useRef(crypto.randomUUID());const lock=useRef(false);
 useEffect(()=>{if(target||!session||!membership?.community_id)return;const controller=new AbortController();setTargets(undefined);const timer=setTimeout(()=>void incidentRpc<ResponsePage>(session,'list_response_matrix',{p_community:membership.community_id,p_page:page,p_search:query},controller.signal).then(value=>{if(!controller.signal.aborted)setTargets(value);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}),200);return()=>{clearTimeout(timer);controller.abort();};},[query,page,target,session,membership?.community_id]);
 async function create(){if(lock.current||!session)return;setError('');setSuccess('');if(!selected||!responder||instructions.trim().length<10||instructions.length>4000){setError('Choose an operation, an eligible responder and instructions of 10–4,000 characters.');return;}
  lock.current=true;setBusy(true);setAttempted(true);const [kind,targetId]=selected.split(':');const [type,responderId]=responder.split(':');
  try{await incidentRpc(session,'create_assignment',{p_id:id.current,p_kind:kind,p_target:targetId,p_team:type==='team'?responderId:null,p_volunteer:type==='volunteer'?responderId:null,p_priority:priority,p_instructions:instructions});setSuccess('Assignment offered. Acceptance is pending.');setAttempted(false);setResponder('');setInstructions('');id.current=crypto.randomUUID();onSaved();}
  catch(e){const message=e instanceof Error?e.message:'Offer not confirmed. Retry with the same identifier.';setError(message);if(/values or workflow transition are invalid|not authorized|expired/.test(message))setAttempted(false);}finally{setBusy(false);lock.current=false;}
 }
 return <Card title="Create an assignment" description="Offers are available only to approved, available responders without another active task. Instructions do not constitute dispatch confirmation."><div className="stack">
 {success&&<p role="status">{success}</p>}{error&&<p role="alert">{error}</p>}
 <fieldset disabled={busy||attempted} className="assignment-editor">
 {!target&&<><Input label="Find incident or help request" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);setSelected('');}}/>
 <Select label="Linked incident or help request" value={selected} placeholder="Select an operation" options={(targets?.records||[]).filter(r=>!['closed','resolved','provided'].includes(r.status)).map(r=>({value:`${r.kind}:${r.id}`,label:`${r.reference} — ${r.title}`}))} onChange={e=>setSelected(e.target.value)}/>
 <div className="assignment-toolbar"><Button disabled={page===0} onClick={()=>{setPage(p=>p-1);setSelected('');}}>Previous operations</Button><span>Page {page+1}</span><Button disabled={!targets||(page+1)*20>=targets.total} onClick={()=>{setPage(p=>p+1);setSelected('');}}>Next operations</Button></div></>}
 <Select label="Eligible team or volunteer" value={responder} placeholder="Choose responder" options={[...roster.teams.filter(p=>p.eligible).map(p=>({value:`team:${p.id}`,label:`Rescue team: ${p.name}`})),...roster.volunteers.filter(p=>p.eligible).map(p=>({value:`volunteer:${p.id}`,label:`Volunteer: ${p.name}`}))]} onChange={e=>setResponder(e.target.value)}/>
 <Select label="Assignment priority" value={priority} options={['critical','high','medium','low'].map(value=>({value,label:label(value)}))} onChange={e=>setPriority(e.target.value)}/>
 <Textarea label="Assignment instructions" minLength={10} maxLength={4000} value={instructions} onChange={e=>setInstructions(e.target.value)}/></fieldset>
 <Button disabled={busy} onClick={()=>void create()}>{busy?'Creating offer…':attempted?'Retry same assignment':'Offer assignment'}</Button>
 {attempted&&!busy&&<p>Check the assignment list before starting a different offer. Retrying uses the same submission identifier.</p>}
 </div></Card>;
}
