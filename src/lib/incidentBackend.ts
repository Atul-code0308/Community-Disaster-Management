import { supabaseConfig, type AuthSession } from './supabaseAuth';

export const incidentDemoMode = import.meta.env.VITE_OPERATIONAL_MODE === 'demo';
export const INCIDENT_STATES = ['submitted','under_review','confirmed','assigned','in_progress','resolved','closed'] as const;
export const HELP_STATES = ['received','verified','team_assigned','on_the_way','provided'] as const;
export const label = (value: string) => value.replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
export interface DocumentRef { name: string; path: string }
export interface ResponseRecord {
  id: string; kind: 'incident'|'help'; reference: string; title: string; category: string; severity: string; priority: string;
  status: string; location: string; description: string; people_affected: number; assistance: string; reported_at: string; updated_at: string;
  latitude: number|null; longitude: number|null; team_id: string|null; team_name: string|null; shelter_id: string|null; shelter_name: string|null;
  volunteer_ids: string[]; resources: {id:string;name:string;quantity:number;unit:string}[];
  contact?: {name?:string;phone?:string;email?:string}; documents?: DocumentRef[];
  history?: {id:string;actor_id:string|null;status:string;note:string;created_at:string}[];
}
export interface ResponsePage { records: ResponseRecord[]; total: number }
export interface Option { id:string; name:string }
export interface ResponseOptions { teams:Option[]; volunteers:Option[]; shelters:Option[]; resources:(Option & {quantity:number;unit:string})[] }
export interface IncidentDraft {
 title:string; description:string; category:string; severity:string; location:string; reported_at:string;
 latitude:string; longitude:string; people_affected:string; assistance:string; name:string; phone:string; email:string;
}
export function validateLiveIncident(d: IncidentDraft) {
 const errors:Partial<Record<keyof IncidentDraft,string>>={};
 if(d.title.trim().length<3 || d.title.length>150) errors.title='Enter a title of 3–150 characters.';
 if(d.description.trim().length<20 || d.description.length>5000) errors.description='Describe the incident in 20–5,000 characters.';
 if(!CATEGORIES.includes(d.category)) errors.category='Choose a category.';
 if(!['critical','high','medium','low'].includes(d.severity)) errors.severity='Choose severity.';
 if(d.location.trim().length<3 || d.location.length>500) errors.location='Enter an address or landmark (3–500 characters).';
 if(!Number.isFinite(Date.parse(d.reported_at)) || Date.parse(d.reported_at)>Date.now()+300000) errors.reported_at='Enter a valid time, not in the future.';
 if(!/^\d+$/.test(d.people_affected) || Number(d.people_affected)>100000) errors.people_affected='Enter a whole number from 0 to 100,000.';
 if(d.latitude || d.longitude) {
  if(!d.latitude || !Number.isFinite(Number(d.latitude)) || Math.abs(Number(d.latitude))>90) errors.latitude='Enter latitude between −90 and 90.';
  if(!d.longitude || !Number.isFinite(Number(d.longitude)) || Math.abs(Number(d.longitude))>180) errors.longitude='Enter longitude between −180 and 180.';
 }
 if(d.phone && (!/^[+\d\s().-]{7,30}$/.test(d.phone) || d.phone.replace(/\D/g,'').length<7 || d.phone.replace(/\D/g,'').length>15)) errors.phone='Enter a valid phone number.';
 if(d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.email='Enter a valid email address.';
 if(d.assistance.length>2000) errors.assistance='Use 2,000 characters or fewer.';
 return errors;
}
export const CATEGORIES=['flood','fire','earthquake','landslide','severe_weather','road_accident','building_collapse','medical','other'];

async function backend<T>(session:AuthSession,path:string,init:RequestInit={},signal?:AbortSignal):Promise<T> {
 if(!supabaseConfig.configured) throw new Error('Backend unavailable: Supabase is not configured.');
 if(session.expires_at*1000<=Date.now()) throw new Error('Your session expired. Sign in again.');
 const timeout=AbortSignal.timeout(20000);
 try {
 const res=await fetch(`${supabaseConfig.url}${path}`,{...init,signal:signal?AbortSignal.any([signal,timeout]):timeout,
 headers:{apikey:supabaseConfig.anonKey!,Authorization:`Bearer ${session.access_token}`,...init.headers}});
 const data=await res.json().catch(()=>null);
 if(!res.ok) {
  if(res.status===401 || res.status===403 || data?.code==='42501') throw new Error('You are not authorized. Refresh your account or sign in again.');
  if(data?.code==='40001') throw new Error('This record changed. Close and reopen the details before saving.');
  if(data?.code==='22023' || data?.code==='23514') throw new Error('The values or workflow transition are invalid. Check assignments, quantities and required fields.');
  throw new Error('Backend request failed. Your changes may not have completed; refresh before retrying.');
 }
 return data as T;
 } catch(error) {
  if(error instanceof TypeError || (error instanceof DOMException && error.name==='TimeoutError')) throw new Error('Backend unavailable. Check your connection and retry.');
  throw error;
 }
}
export function incidentRpc<T>(session:AuthSession,name:string,args:Record<string,unknown>,signal?:AbortSignal) {
 return backend<T>(session,`/rest/v1/rpc/${name}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)},signal);
}
export async function uploadIncidentFile(session:AuthSession,id:string,file:File,index:number):Promise<DocumentRef> {
 if(!['image/jpeg','image/png','application/pdf'].includes(file.type) || file.size>10485760) throw new Error('Only JPEG, PNG or PDF files up to 10 MB are supported.');
 // Unique object name avoids accidental overwrite; completed uploads are retained for retries.
 const path=`${session.user.id}/${id}/${index}-${crypto.randomUUID()}`;
 await backend(session,`/storage/v1/object/incident-attachments/${path}`,{method:'POST',headers:{'Content-Type':file.type},body:file});
 return {path,name:file.name};
}
export async function openIncidentDocument(session:AuthSession,document:DocumentRef) {
 const result=await backend<{signedURL:string}>(session,`/storage/v1/object/sign/incident-attachments/${document.path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiresIn:60})});
 return new URL(`${supabaseConfig.url}/storage/v1${result.signedURL}`).href;
}
export async function submitLiveIncident(session:AuthSession,community:string,id:string,draft:IncidentDraft,documents:DocumentRef[]) {
 if(Object.keys(validateLiveIncident(draft)).length) throw new Error('Please correct the highlighted fields.');
 return incidentRpc<{id:string;reference_number:string}>(session,'submit_incident',{p_id:id,p_community:community,p_documents:documents,p_report:{
 ...draft,reported_at:new Date(draft.reported_at).toISOString(),latitude:draft.latitude?Number(draft.latitude):null,longitude:draft.longitude?Number(draft.longitude):null,
 people_affected:Number(draft.people_affected),contact:{name:draft.name,phone:draft.phone,email:draft.email}
 }});
}
