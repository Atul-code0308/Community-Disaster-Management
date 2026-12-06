import { supabaseConfig } from './supabaseAuth';
import type { HelpType, HelpUrgency } from '@/data/helpTypes';

export interface PublicHelpScope { organization_id:string; organization_name:string; community_id:string; community_name:string }
export interface PublicHelpReceipt { reference:string; status:'submitted'|'verified'|'team_assigned'|'on_the_way'|'provided'; submitted_at:string; message:string }
export interface PublicHelpTracking extends Omit<PublicHelpReceipt,'message'> { type:HelpType; urgency:HelpUrgency; people_affected:number }
export interface PublicHelpDraft {
  organizationId:string; communityId:string; name:string; phone:string; location:string; latitude:string; longitude:string;
  type:string; description:string; people:string; urgency:string; injuries:string; specialAssistance:string;
}

export const validatePublicHelp=(draft:PublicHelpDraft)=>{
  const errors:Partial<Record<keyof PublicHelpDraft,string>>={};
  const digits=draft.phone.replace(/\D/g,'');
  if(draft.name.trim().length<2||draft.name.trim().length>120)errors.name='Enter your name (2 to 120 characters).';
  if(!/^\+?[0-9\s().-]{7,25}$/.test(draft.phone.trim())||digits.length<7||digits.length>15)errors.phone='Enter a valid phone number with 7 to 15 digits.';
  if(draft.location.trim().length<3||draft.location.trim().length>500)errors.location='Enter an address, landmark or use your current location.';
  if(!draft.organizationId||!draft.communityId)errors.communityId='Choose the community where help is needed.';
  if(!['medical','rescue','evacuation','food','water','shelter','transportation','missing_person','other'].includes(draft.type))errors.type='Choose the kind of help needed.';
  if(draft.description.trim().length<10||draft.description.trim().length>2000)errors.description='Describe the situation in 10 to 2,000 characters.';
  const people=Number(draft.people);
  if(!/^\d+$/.test(draft.people.trim())||!Number.isInteger(people)||people<1||people>10000)errors.people='Enter a whole number from 1 to 10,000.';
  if(!['critical','high','medium','low'].includes(draft.urgency))errors.urgency='Choose how urgent this is.';
  if(draft.injuries.trim().length>1200)errors.injuries='Keep injury information under 1,200 characters.';
  if(draft.specialAssistance.trim().length>1200)errors.specialAssistance='Keep special assistance details under 1,200 characters.';
  if((draft.latitude==='' )!==(draft.longitude===''))errors.latitude='Location coordinates are incomplete. Try using your current location again.';
  if(draft.latitude!==''&&(!Number.isFinite(Number(draft.latitude))||Number(draft.latitude)<-90||Number(draft.latitude)>90))errors.latitude='Latitude is invalid.';
  if(draft.longitude!==''&&(!Number.isFinite(Number(draft.longitude))||Number(draft.longitude)<-180||Number(draft.longitude)>180))errors.longitude='Longitude is invalid.';
  return errors;
};

export function newTrackingSecret(){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

async function body<T>(response:Response):Promise<T>{
  const value=await response.json().catch(()=>null) as {error?:string}|null;
  if(!response.ok)throw new Error(value?.error??'The request service is unavailable. If there is immediate danger, call your local emergency number.');
  return value as T;
}
export async function getPublicHelpScopes():Promise<PublicHelpScope[]>{
  if(!supabaseConfig.configured)throw new Error('Public help is not configured. Call your local emergency number if there is immediate danger.');
  const response=await fetch(`${supabaseConfig.url}/rest/v1/rpc/list_public_help_scopes`,{method:'POST',headers:{apikey:supabaseConfig.anonKey!,'Content-Type':'application/json'},body:'{}'});
  return body<PublicHelpScope[]>(response);
}
export async function submitPublicHelp(form:FormData):Promise<PublicHelpReceipt>{
  if(!supabaseConfig.configured)throw new Error('Public help is not configured. Call your local emergency number if there is immediate danger.');
  const response=await fetch(`${supabaseConfig.url}/functions/v1/public-help`,{method:'POST',headers:{apikey:supabaseConfig.anonKey!},body:form});
  return body<PublicHelpReceipt>(response);
}
export async function trackPublicHelp(reference:string,trackingSecret:string):Promise<PublicHelpTracking>{
  if(!supabaseConfig.configured)throw new Error('Secure tracking is not configured.');
  const response=await fetch(`${supabaseConfig.url}/functions/v1/public-help`,{method:'POST',headers:{apikey:supabaseConfig.anonKey!,'Content-Type':'application/json'},body:JSON.stringify({reference,tracking_secret:trackingSecret})});
  return body<PublicHelpTracking>(response);
}
