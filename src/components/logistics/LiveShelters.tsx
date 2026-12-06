import {LocationPicker} from '@/components/map/LocationPicker';
import {useRef,useState} from 'react';
import {Button,Card,EmergencyBanner,Input,LoadingState,Modal,Select,StatusBadge,Textarea} from '@/components/ui';
import {OccupancyBar} from '@/components/shelters/OccupancyBar';
import {EmergencyContactPanel} from '@/components/account/EmergencyContactPanel';
import {PageContainer} from '@/layout/PageContainer';
import {useAuth} from '@/layout/AuthContext';
import {label} from '@/lib/incidentBackend';
import {saveShelter,validateShelter,type Page,type ShelterDraft,type ShelterRecord} from '@/lib/logisticsBackend';
import {useLogisticsQuery} from './useLogisticsQuery';
import {Pager} from './LiveResources';
import '@/styles/logistics.css';

export function LiveShelters({dashboard=false}:{dashboard?:boolean}){
 const {membership,session}=useAuth();const [query,setQuery]=useState('');const [status,setStatus]=useState('');const [page,setPage]=useState(0);const [rev,setRev]=useState(0);const [editing,setEditing]=useState<ShelterRecord|null>(null);const [message,setMessage]=useState('');
 const result=useLogisticsQuery<Page<ShelterRecord>>('list_shelters',{p_community:membership?.community_id,p_page:page,p_search:query,p_status:status},rev);
 return <PageContainer title={dashboard?'Shelter manager Dashboard':'Shelter management'} description="Real shelter records for your verified community. Use filters to search your authorized records."><div className="stack">
 <p role="status">{result.loading?'Loading protected shelter records…':result.error?'Backend unavailable':'Live database'} · Available spaces are recorded capacity, not a reservation or placement guarantee.</p>{message&&<p role="status">{message}</p>}
 <div className="form-grid"><Input label="Search shelter or address" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/><Select label="Operating status" value={status} options={[{value:'',label:'All statuses'},...['open','limited','standby','closed'].map(value=>({value,label:label(value)}))]} onChange={e=>{setStatus(e.target.value);setPage(0);}}/></div>
 <Button onClick={()=>setRev(v=>v+1)}>Refresh shelters</Button>{result.loading&&<LoadingState label="Loading shelters…"/>}{result.error&&<EmergencyBanner status="high" title="Shelter data unavailable">{result.error}</EmergencyBanner>}
 {result.data?.records.length===0&&<Card title="No matching authorized shelters" description="Managers see only shelters assigned to their account. Ask a coordinator to verify your assignment. No demonstration shelter is substituted."/>}
 <div className="logistics-grid">{result.data?.records.map(s=>{const full=s.occupancy>=s.capacity;const near=s.capacity>0&&s.occupancy/s.capacity>=.85;return <Card key={s.id} title={s.name} description={s.address}><div className="stack">
 <p><StatusBadge status={!s.is_approved||['closed','standby'].includes(s.status)?'inactive':full?'critical':near?'warning':'safe'}/> {label(s.status)} · {s.is_approved?'Approved':'Awaiting approval'}{full?' · At capacity':near?' · Near capacity':''}</p>
 <OccupancyBar shelter={{...s,open:['open','limited'].includes(s.status),features:s.facilities}} large/>
 <p><strong>{s.available_spaces} available spaces</strong> · {s.occupancy} occupied / {s.capacity} approved capacity</p>
 <p>Facilities: {s.facilities.join(', ')||'Not provided'}</p><p>Accessibility: {s.accessibility||'Not provided'}</p><p>Contact: {[s.contact_person,s.contact_phone].filter(Boolean).join(' · ')||'Not provided'}</p>
 {s.latitude!==null&&<p>Coordinates: {s.latitude}, {s.longitude}</p>}<time dateTime={s.updated_at}>Updated {new Date(s.updated_at).toLocaleString()}</time>
 <Button onClick={()=>setEditing(s)}>{s.can_edit?'Update shelter / view history':'View shelter history'}</Button></div></Card>;})}</div>
 {result.data&&<Pager page={page} total={result.data.total} onPage={setPage}/>}
 {editing&&<ShelterEditor key={`${session?.user.id}:${editing.id}`} shelter={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);setRev(v=>v+1);setMessage('Shelter updates saved to the database.');}}/>}
 {dashboard&&<EmergencyContactPanel/>}</div></PageContainer>;
}
function ShelterEditor({shelter:s,onClose,onSaved}:{shelter:ShelterRecord;onClose:()=>void;onSaved:()=>void}){
 const {session,role}=useAuth();const coordinator=role==='coordinator';const [draft,setDraft]=useState<ShelterDraft>({name:s.name,address:s.address,latitude:s.latitude===null?'':String(s.latitude),longitude:s.longitude===null?'':String(s.longitude),contact_person:s.contact_person,contact_phone:s.contact_phone,capacity:String(s.capacity),occupancy:String(s.occupancy),facilities:s.facilities.join(', '),accessibility:s.accessibility,status:s.status});
 const [errors,setErrors]=useState<ReturnType<typeof validateShelter>>({});const [error,setError]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);const [page,setPage]=useState(0);
 const history=useLogisticsQuery<{records:{id:string;capacity:number;occupancy:number;status:string;actor_id:string|null;created_at:string}[];more:boolean}>('shelter_events',{p_id:s.id,p_page:page});
 const set=(key:keyof ShelterDraft,value:string)=>setDraft(d=>({...d,[key]:value}));
 async function save(){if(!session||lock.current)return;const invalid=validateShelter(draft,s.capacity,coordinator);setErrors(invalid);if(Object.keys(invalid).length)return;lock.current=true;setBusy(true);setError('');try{await saveShelter(session,s,draft,coordinator);onSaved();}catch(e){setError(e instanceof Error?e.message:'Shelter update failed.');}finally{lock.current=false;setBusy(false);}}
 const field=(key:keyof ShelterDraft,title:string,type='text',disabled=false)=><Input label={title} type={type} disabled={disabled} required={['name','address','occupancy','capacity'].includes(key)} value={draft[key]} error={errors[key]} onChange={e=>set(key,e.target.value)}/>;
 return <Modal open title="Shelter details and capacity" onClose={()=>{if(!busy)onClose();}} size="lg"><div className="stack">{error&&<p role="alert">{error} Close and refresh shelters before retrying a stale update.</p>}
 <fieldset className="logistics-editor" disabled={busy||!s.can_edit}><div className="form-grid">{field('name','Shelter name')}{field('address','Address')}{field('latitude','Latitude','number')}{field('longitude','Longitude','number')}{field('contact_person','Contact person')}{field('contact_phone','Contact phone','tel')}{field('capacity','Approved capacity','number',!coordinator)}{field('occupancy','Occupied spaces','number')}
 <Select label="Shelter operating status" value={draft.status} error={errors.status} options={['open','limited','standby','closed'].map(value=>({value,label:label(value)}))} onChange={e=>set('status',e.target.value)}/>{field('facilities','Facilities (comma separated)')}</div>
 <LocationPicker latitude={draft.latitude} longitude={draft.longitude} disabled={busy||!s.can_edit} onChoose={(p,address)=>setDraft(d=>({...d,latitude:String(p.lat),longitude:String(p.lng),address:address??d.address}))}/>
 <Textarea label="Accessibility information" maxLength={1000} value={draft.accessibility} onChange={e=>set('accessibility',e.target.value)}/></fieldset>
 <p>Only coordinators can change approved capacity. Occupancy cannot exceed capacity. Closing or standby requires zero occupants.</p>
 {s.can_edit&&<Button disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save shelter'}</Button>}
 <h3>Capacity and occupancy history</h3>{history.loading&&<LoadingState label="Loading shelter history…"/>}{history.error&&<p role="alert">{history.error}</p>}{history.data?.records.length===0&&<p>No updates recorded on this page.</p>}
 <ol>{history.data?.records.map(h=><li key={h.id}>{new Date(h.created_at).toLocaleString()} · {h.occupancy}/{h.capacity} occupied · {label(h.status)}<p>Responsible user: {h.actor_id||'System'}</p></li>)}</ol>
 <div className="logistics-actions"><Button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous history</Button><Button disabled={!history.data?.more} onClick={()=>setPage(p=>p+1)}>Next history</Button></div>
 </div></Modal>;
}
