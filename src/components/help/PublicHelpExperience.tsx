import {LocationPicker} from '@/components/map/LocationPicker';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Copy, LifeBuoy, LocateFixed, MapPin, Phone, Search, ShieldAlert, Upload } from 'lucide-react';
import { EmergencyBanner } from '@/components/ui';
import { EmergencyContactPanel } from '@/components/account/EmergencyContactPanel';
import { PageContainer } from '@/layout/PageContainer';
import { HELP_TYPES, HELP_URGENCIES } from '@/lib/help';
import { getPublicHelpScopes, newTrackingSecret, submitPublicHelp, trackPublicHelp, validatePublicHelp, type PublicHelpDraft, type PublicHelpReceipt, type PublicHelpScope, type PublicHelpTracking } from '@/lib/publicHelp';
import { supabaseConfig } from '@/lib/supabaseAuth';

const EMPTY:PublicHelpDraft={organizationId:'',communityId:'',name:'',phone:'',location:'',latitude:'',longitude:'',type:'',description:'',people:'1',urgency:'',injuries:'',specialAssistance:''};
const humanStatus=(status:string)=>status==='submitted'?'Submitted':status==='verified'?'Under review':status==='team_assigned'?'Team assigned':status==='on_the_way'?'Help on the way':status==='provided'?'Assistance provided':status;

export function PublicHelpExperience(){
  const [scopes,setScopes]=useState<PublicHelpScope[]>([]);const [loadingScopes,setLoadingScopes]=useState(true);const [scopeError,setScopeError]=useState('');
  const [draft,setDraft]=useState(EMPTY);const [errors,setErrors]=useState<Partial<Record<keyof PublicHelpDraft,string>>>({});
  const [photos,setPhotos]=useState<File[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [receipt,setReceipt]=useState<PublicHelpReceipt|null>(null);const [trackingSecret,setTrackingSecret]=useState('');const idempotency=useRef(crypto.randomUUID());
  const [trackingOpen,setTrackingOpen]=useState(false);const [trackingRef,setTrackingRef]=useState('');const [trackingInput,setTrackingInput]=useState('');
  const [trackingBusy,setTrackingBusy]=useState(false);const [trackingError,setTrackingError]=useState('');const [tracking,setTracking]=useState<PublicHelpTracking|null>(null);
  const [locating,setLocating]=useState(false);const [copied,setCopied]=useState(false);
  useEffect(()=>{let live=true;void getPublicHelpScopes().then(rows=>{if(live){setScopes(rows);setScopeError(rows.length?'':'No communities are accepting public emergency requests right now. Call emergency services if someone is in immediate danger.');}})
    .catch(e=>{if(live)setScopeError(e instanceof Error?e.message:'Public request service is unavailable.');}).finally(()=>{if(live)setLoadingScopes(false);});return()=>{live=false;};},[]);
  const update=<K extends keyof PublicHelpDraft>(key:K,value:PublicHelpDraft[K])=>{setDraft(prev=>({...prev,[key]:value}));setErrors(prev=>({...prev,[key]:undefined}));setError('');};
  function locate(){
    if(!navigator.geolocation){setError('Location access is not available in this browser. Enter an address or nearby landmark.');return;}
    setLocating(true);setError('');navigator.geolocation.getCurrentPosition(position=>{
      update('location','Current GPS location');update('latitude',String(position.coords.latitude));update('longitude',String(position.coords.longitude));setLocating(false);
    },()=>{setError('We could not access your location. Enter an address or nearby landmark instead.');setLocating(false);},{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
  }
  function onPhotos(files:FileList|null){
    const selected=Array.from(files??[]).filter(f=>f.size>0);
    if(selected.length>3||selected.some(f=>f.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))){setError('Attach up to three JPEG, PNG or WebP photos, each 5 MB or less.');return;}
    setPhotos(selected);setError('');
  }
  async function submit(event:FormEvent){
    event.preventDefault();if(busy)return;
    const validation=validatePublicHelp(draft);setErrors(validation);
    if(Object.keys(validation).length)return;
    if(!navigator.onLine){setError('You appear to be offline. The request was not submitted. Reconnect and try again.');return;}
    setBusy(true);setError('');const secret=trackingSecret||newTrackingSecret();setTrackingSecret(secret);
    const form=new FormData();form.set('idempotency_key',idempotency.current);form.set('tracking_secret',secret);
    form.set('organization_id',draft.organizationId);form.set('community_id',draft.communityId);form.set('requester_name',draft.name.trim());form.set('phone',draft.phone.trim());
    form.set('precise_location',draft.location.trim());form.set('latitude',draft.latitude);form.set('longitude',draft.longitude);form.set('request_type',draft.type);
    form.set('description',draft.description.trim());form.set('people_affected',draft.people);form.set('urgency',draft.urgency);form.set('injury_information',draft.injuries.trim());form.set('special_assistance',draft.specialAssistance.trim());
    photos.forEach(photo=>form.append('photos',photo));
    try{const result=await submitPublicHelp(form);setReceipt(result);setTrackingSecret(secret);window.scrollTo({top:0,behavior:'smooth'});}
    catch(e){setError(e instanceof Error?e.message:'We could not submit the request. If someone is in immediate danger, call your local emergency number.');}
    finally{setBusy(false);}
  }
  async function checkTracking(event:FormEvent){
    event.preventDefault();setTrackingError('');setTracking(null);setTrackingBusy(true);
    try{setTracking(await trackPublicHelp(trackingRef.trim().toUpperCase(),trackingInput.trim()));}
    catch(e){setTrackingError(e instanceof Error?e.message:'We could not verify that reference and secret.');}
    finally{setTrackingBusy(false);}
  }
  const communityChanged=(id:string)=>{const selected=scopes.find(s=>s.community_id===id);update('communityId',id);update('organizationId',selected?.organization_id??'');};

  return <PageContainer title="Request Emergency Help" description="Send a private request without creating an account.">
    <div className="public-help-form-page">
      <div className="public-help-heading"><div className="public-help-symbol"><LifeBuoy size={25}/></div><div><p className="public-help-eyebrow">Community Alert Matrix</p><h1>{receipt?'Request submitted':'Emergency help request'}</h1><p>No account or password is needed.</p></div></div>
      <EmergencyBanner status="critical" title="In immediate danger? Call your local emergency number first.">This application does not contact emergency services automatically or guarantee a response. Your request is sent to the selected community’s authorized coordinators.</EmergencyBanner>
      <EmergencyContactPanel residentMode/>
      {!supabaseConfig.configured&&<p className="public-help-error" role="alert">Public request service is not configured. Call your local emergency number for urgent help.</p>}
      {scopeError&&<p className="public-help-error" role="alert">{scopeError}</p>}
      {receipt? <section className="public-help-receipt" aria-labelledby="help-receipt-title">
        <CheckCircle2 size={35} aria-hidden="true"/><p className="public-help-eyebrow">Status · {humanStatus(receipt.status)}</p><h2 id="help-receipt-title">Your request was received</h2>
        <p>Submitted {new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(receipt.submitted_at))}. Keep both codes below. The tracking secret is shown only here; anyone with both codes may check this request.</p>
        <dl className="public-help-code"><div><dt>Public reference</dt><dd>{receipt.reference}</dd></div><div><dt>Private tracking secret</dt><dd><code>{trackingSecret}</code></dd></div></dl>
        <button type="button" className="public-help-button secondary" onClick={()=>{void navigator.clipboard?.writeText(`${receipt.reference}\n${trackingSecret}`).then(()=>setCopied(true));}}><Copy size={17}/>{copied?'Copied':'Copy reference and secret'}</button>
        <p className="public-help-private">No exact location, phone number, or situation details are shown on this confirmation page or in public tracking results.</p>
        <button type="button" className="public-help-button" onClick={()=>{setReceipt(null);setTrackingSecret('');setDraft(EMPTY);setPhotos([]);setErrors({});idempotency.current=crypto.randomUUID();setCopied(false);}}>Submit another help request</button>
      </section> : <form className="public-help-form" onSubmit={e=>void submit(e)} noValidate aria-busy={busy}>
        <p className="public-help-required"><span aria-hidden="true">*</span> Required</p>
        <div className="public-help-grid">
          <label className="public-help-field"><span>Your name <b>*</b></span><input autoComplete="name" required maxLength={120} value={draft.name} onChange={e=>update('name',e.target.value)} aria-invalid={!!errors.name}/>{errors.name&&<small role="alert">{errors.name}</small>}</label>
          <label className="public-help-field"><span>Phone number <b>*</b></span><span className="public-help-input-icon"><Phone size={17}/><input type="tel" autoComplete="tel" required maxLength={40} inputMode="tel" placeholder="+1 555 010 1234" value={draft.phone} onChange={e=>update('phone',e.target.value)} aria-invalid={!!errors.phone}/></span>{errors.phone&&<small role="alert">{errors.phone}</small>}</label>
          <label className="public-help-field"><span>Community where help is needed <b>*</b></span><select required value={draft.communityId} disabled={loadingScopes||!scopes.length} onChange={e=>communityChanged(e.target.value)} aria-invalid={!!errors.communityId}><option value="">{loadingScopes?'Loading communities…':'Choose a community'}</option>{scopes.map(s=><option key={s.community_id} value={s.community_id}>{s.community_name} · {s.organization_name}</option>)}</select>{errors.communityId&&<small role="alert">{errors.communityId}</small>}</label>
          <div className="public-help-field"><label htmlFor="public-help-location" className="public-help-label">Location <b>*</b></label><div className="public-help-location"><input id="public-help-location" required autoComplete="street-address" maxLength={500} placeholder="Address, street or nearby landmark" value={draft.location} onChange={e=>{update('location',e.target.value);update('latitude','');update('longitude','');}} aria-invalid={!!errors.location}/><button type="button" onClick={locate} disabled={locating}>{locating?<span className="public-help-spinner"/>:<LocateFixed size={17}/>}<span>{locating?'Finding…':'Use my location'}</span></button></div>{draft.latitude&&<small role="status">Precise GPS coordinates will be shared only with authorized responders.</small>}{errors.location&&<small role="alert">{errors.location}</small>}</div>
          <label className="public-help-field"><span>Type of help <b>*</b></span><select required value={draft.type} onChange={e=>update('type',e.target.value)} aria-invalid={!!errors.type}><option value="">Choose help type</option>{HELP_TYPES.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select>{errors.type&&<small role="alert">{errors.type}</small>}</label>
          <label className="public-help-field"><span>People affected <b>*</b></span><input required type="number" inputMode="numeric" min="1" max="10000" step="1" value={draft.people} onChange={e=>update('people',e.target.value)} aria-invalid={!!errors.people}/>{errors.people&&<small role="alert">{errors.people}</small>}</label>
          <fieldset className="public-help-choice"><legend>Urgency <b>*</b></legend><div>{HELP_URGENCIES.map(x=><label key={x.value} className={draft.urgency===x.value?'is-selected':''}><input type="radio" name="urgency" value={x.value} checked={draft.urgency===x.value} onChange={()=>update('urgency',x.value)}/><span><strong>{x.label}</strong><small>{x.hint}</small></span></label>)}</div>{errors.urgency&&<small role="alert">{errors.urgency}</small>}</fieldset>
          <label className="public-help-field wide"><span>Describe the situation <b>*</b></span><textarea required rows={4} minLength={10} maxLength={2000} placeholder="What is happening? What help is needed?" value={draft.description} onChange={e=>update('description',e.target.value)} aria-invalid={!!errors.description}/><small>{draft.description.length}/2,000 characters</small>{errors.description&&<small role="alert">{errors.description}</small>}</label>
          <label className="public-help-field"><span>Injury information</span><textarea rows={3} maxLength={1200} placeholder="Include known injuries, illness or urgent medical needs." value={draft.injuries} onChange={e=>update('injuries',e.target.value)}/><small>Optional · avoid unrelated medical details.</small>{errors.injuries&&<small role="alert">{errors.injuries}</small>}</label>
          <label className="public-help-field"><span>Special assistance requirements</span><textarea rows={3} maxLength={1200} placeholder="Mobility, interpreter, children, medication, animals, or other needs." value={draft.specialAssistance} onChange={e=>update('specialAssistance',e.target.value)}/><small>Optional</small>{errors.specialAssistance&&<small role="alert">{errors.specialAssistance}</small>}</label>
          <label className="public-help-field wide"><span>Supporting photographs</span><span className="public-help-photo"><Upload size={18}/><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>onPhotos(e.target.files)}/></span><small>Optional · up to 3 JPEG, PNG or WebP images, 5 MB each. Files are stored privately for authorized response review.</small>{photos.length>0&&<small>{photos.map(f=>f.name).join(', ')}</small>}</label>
        </div>
        {error&&<p className="public-help-error" role="alert">{error}</p>}
        <LocationPicker latitude={draft.latitude} longitude={draft.longitude} disabled={busy} onChoose={(p,address)=>{update('latitude',String(p.lat));update('longitude',String(p.lng));if(address)update('location',address);}}/>
        <button className="public-help-button submit" type="submit" disabled={busy||loadingScopes||!scopes.length||!supabaseConfig.configured}>{busy?'Sending securely…':'Submit emergency request'}</button>
        <p className="public-help-footnote"><ShieldAlert size={16}/> Submission does not dispatch emergency services. Call your local emergency number for immediate danger.</p>
      </form>}
      <section className="public-help-track"><button type="button" className="public-help-track-toggle" aria-expanded={trackingOpen} onClick={()=>setTrackingOpen(v=>!v)}><Search size={18}/><span>Already submitted? Check request status</span><span aria-hidden="true">{trackingOpen?'−':'+'}</span></button>
        {trackingOpen&&<form onSubmit={e=>void checkTracking(e)} className="public-help-track-form"><p>Enter the public reference and private tracking secret. Both are required; the secret protects your request.</p><label className="public-help-field"><span>Public reference</span><input required autoComplete="off" value={trackingRef} onChange={e=>setTrackingRef(e.target.value.toUpperCase())} placeholder="CAM-XXXXXXXXXXXX"/></label><label className="public-help-field"><span>Private tracking secret</span><input required autoComplete="off" value={trackingInput} onChange={e=>setTrackingInput(e.target.value)} /></label><button className="public-help-button secondary" type="submit" disabled={trackingBusy||!supabaseConfig.configured}>{trackingBusy?'Checking securely…':'Check status'}</button>
          {trackingError&&<p className="public-help-error" role="alert">{trackingError}</p>}{tracking&&<div className="public-help-track-result" role="status"><strong>{humanStatus(tracking.status)}</strong><p>{tracking.reference} · {new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(tracking.submitted_at))}</p><p>{tracking.type.replaceAll('_',' ')} · {tracking.urgency.toUpperCase()} · {tracking.people_affected} affected</p><small>Exact location, name, phone, injury information and situation description are not displayed here.</small></div>}
        </form>}
      </section>
      <p className="public-help-safe"><MapPin size={15}/> Exact location and contact details are only available to authorized coordinators and any assigned response team.</p>
    </div>
  </PageContainer>;
}
