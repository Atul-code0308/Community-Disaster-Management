import {LocationPicker} from '@/components/map/LocationPicker';
import { useRef, useState, type FormEvent } from 'react';
import { Button, Card, EmergencyBanner, FileInput, Input, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/layout/AuthContext';
import { CATEGORIES, label, submitLiveIncident, uploadIncidentFile, validateLiveIncident, type DocumentRef, type IncidentDraft } from '@/lib/incidentBackend';

const initial=():IncidentDraft=>({title:'',description:'',category:'',severity:'',location:'',reported_at:new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16),latitude:'',longitude:'',people_affected:'0',assistance:'',name:'',phone:'',email:''});
export function LiveIncidentForm({onSubmitted}:{onSubmitted:(id:string,reference:string)=>void}) {
 const {session,membership}=useAuth();
 const [draft,setDraft]=useState(initial); const [files,setFiles]=useState<File[]>([]);
 const [errors,setErrors]=useState<ReturnType<typeof validateLiveIncident>>({});
 const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
 const lock=useRef(false); const id=useRef(crypto.randomUUID()); const uploaded=useRef(new Map<File,DocumentRef>());
 const [attempted,setAttempted]=useState(false);
 const set=(key:keyof IncidentDraft,value:string)=>setDraft(d=>({...d,[key]:value}));
 async function submit(event:FormEvent) {
  event.preventDefault(); if(lock.current || !session || !membership?.community_id) return;
  const invalid=validateLiveIncident(draft); setErrors(invalid); if(Object.keys(invalid).length) return;
  lock.current=true;setBusy(true);setError('');
  try {
   const documents:DocumentRef[]=[];
   for(const [index,file] of files.entries()) {
    let document=uploaded.current.get(file);
    if(!document) {document=await uploadIncidentFile(session,id.current,file,index);uploaded.current.set(file,document);}
    documents.push(document);
   }
   setAttempted(true);
   const saved=await submitLiveIncident(session,membership.community_id,id.current,draft,documents);
   onSubmitted(saved.id,saved.reference_number);
  } catch(e) {setError(e instanceof Error?e.message:'Submission failed. Retry with the same report.');}
  finally {lock.current=false;setBusy(false);}
 }
 const field=(key:keyof IncidentDraft,title:string,required=false,type='text')=><Input key={key} label={title} required={required} type={type} value={draft[key]} error={errors[key]} onChange={e=>set(key,e.target.value)}/>;
 return <Card title="Report an incident" description="Fields marked * are required. Contact information and documents are restricted to authorized users.">
 <form className="report-form" onSubmit={submit} noValidate aria-busy={busy}>
 {error&&<EmergencyBanner status="high" title="Report not confirmed">{error} Retry preserves the submission identifier. Check Your reports before starting a different report.</EmergencyBanner>}
 <fieldset disabled={busy||attempted} style={{border:0,padding:0,minWidth:0}}>
 <div className="form-grid">
 {field('title','Incident title',true)}
 <Select label="Category" required value={draft.category} error={errors.category} placeholder="Choose category" options={CATEGORIES.map(value=>({value,label:label(value)}))} onChange={e=>set('category',e.target.value)}/>
 <Select label="Severity" required value={draft.severity} error={errors.severity} placeholder="Choose severity" options={['critical','high','medium','low'].map(value=>({value,label:label(value)}))} onChange={e=>set('severity',e.target.value)}/>
 {field('location','Location / address',true)}{field('reported_at','Reported date and time',true,'datetime-local')}
 {field('people_affected','People affected (0 if unknown)',true,'number')}{field('latitude','Latitude (optional)',false,'number')}{field('longitude','Longitude (optional)',false,'number')}
 </div>
 <LocationPicker latitude={draft.latitude} longitude={draft.longitude} disabled={busy||attempted} onChoose={(p,address)=>setDraft(d=>({...d,latitude:String(p.lat),longitude:String(p.lng),location:address??d.location}))}/>
 <Textarea label="Detailed description" required value={draft.description} error={errors.description} onChange={e=>set('description',e.target.value)}/>
 <Textarea label="Assistance required" value={draft.assistance} error={errors.assistance} onChange={e=>set('assistance',e.target.value)}/>
 <div className="form-grid">{field('name','Reporter name')}{field('phone','Reporter phone',false,'tel')}{field('email','Reporter email',false,'email')}</div>
 <FileInput label="Supporting files" files={files} onChange={setFiles} accept="image/jpeg,image/png,application/pdf" acceptLabel="JPEG, PNG or PDF" test={f=>['image/jpeg','image/png','application/pdf'].includes(f.type)} hint="Up to 5 files, 10 MB each. Stored privately in Supabase."/>
 </fieldset>
 <Button type="submit" disabled={busy||!membership?.community_id}>{busy?'Saving report…':attempted?'Retry same submission':'Submit incident'}</Button>
 </form></Card>;
}
