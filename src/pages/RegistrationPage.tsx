import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, FileLock2, ShieldCheck } from 'lucide-react';
import { getRegistrationOptions, submitRegistration, type RegistrationOptions, type RegistrationRole } from '@/lib/registration';
import { AuthError, supabaseConfig } from '@/lib/supabaseAuth';

const roles: { value: Exclude<RegistrationRole,'coordinator'>; label: string; description: string }[] = [
  { value: 'coordinator_team', label: 'Coordinator team', description: 'Support coordination with responsibilities granted after review.' },
  { value: 'rescue_team', label: 'Rescue team', description: 'Register an organized response team with capabilities and verification documents.' },
  { value: 'volunteer', label: 'Volunteer', description: 'Offer skills and availability to an approved local organization.' },
  { value: 'shelter_manager', label: 'Shelter manager', description: 'Request access to an approved shelter.' },
  { value: 'resource_provider', label: 'Resource provider', description: 'Register with an approved provider organization.' },
  { value: 'team_member', label: 'Field team member', description: 'Join a response team accepting members.' },
];
const responsibilityLabels = ['Review applications','Manage alerts','Assign teams','Coordinate resources','Manage shelters'];
const responsibilityKeys = ['review_applications','manage_alerts','assign_teams','coordinate_resources','manage_shelters'];
const availabilityValues = ['Weekdays','Evenings','Weekends','On call','Any time'];
const allowedDocumentTypes = new Set(['application/pdf','image/jpeg','image/png']);
const maxDocumentBytes = 10 * 1024 * 1024;
const maxDocumentCount = 5;
const digitsOnly = (value: string) => value.replace(/\D/g, '');

export default function RegistrationPage() {
  const [options,setOptions]=useState<RegistrationOptions|null>(null);
  const [loadingOptions,setLoadingOptions]=useState(true);
  const [role,setRole]=useState<Exclude<RegistrationRole,'coordinator'>>('volunteer');
  const [step,setStep]=useState(1);
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [name,setName]=useState(''); const [phone,setPhone]=useState('');
  const [scopeKey,setScopeKey]=useState(''); const [shelterId,setShelterId]=useState(''); const [teamId,setTeamId]=useState('');
  const [skills,setSkills]=useState(''); const [availability,setAvailability]=useState(''); const [serviceArea,setServiceArea]=useState('');
  const [teamName,setTeamName]=useState(''); const [capabilities,setCapabilities]=useState(''); const [operatingArea,setOperatingArea]=useState('');
  const [responsibilities,setResponsibilities]=useState<string[]>([]); const [responsibilityText,setResponsibilityText]=useState('');
  const [resourceTypes,setResourceTypes]=useState(''); const [notes,setNotes]=useState('');
  const [documents,setDocuments]=useState<File[]>([]);
  const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const [submitted,setSubmitted]=useState<{id:string;message:string}|null>(null);

  useEffect(()=>{let live=true;void getRegistrationOptions().then((value)=>{if(live)setOptions(value);})
    .catch((e:unknown)=>{if(live)setError(e instanceof Error?e.message:'Could not load organizations accepting applications.');})
    .finally(()=>{if(live)setLoadingOptions(false);});return()=>{live=false;};},[]);

  const scopes=options?.scopes??[];
  const selectedScope=useMemo(()=>scopes.find(s=>s.organization_id+':'+s.community_id===scopeKey),[scopes,scopeKey]);
  const selectedTeam=options?.teams.find(t=>t.id===teamId);
  const selectedShelter=options?.shelters.find(s=>s.id===shelterId);
  const effectiveScope=role==='team_member'&&selectedTeam
    ?scopes.find(s=>s.organization_id===selectedTeam.organization_id&&s.community_id===selectedTeam.community_id)
    :role==='shelter_manager'&&selectedShelter
      ?scopes.find(s=>s.organization_id===selectedShelter.organization_id&&s.community_id===selectedShelter.community_id)
      :selectedScope;
  const scopeValid=role==='shelter_manager'?!!selectedShelter:role==='team_member'?!!selectedTeam:!!selectedScope;
  const documentsValid=role!=='rescue_team'||(documents.length>0&&documents.length<=maxDocumentCount&&documents.every(file=>file.size>0&&file.size<=maxDocumentBytes&&allowedDocumentTypes.has(file.type)));
  const detailsValid=role==='volunteer'?!!skills.trim()&&!!availability&&!!serviceArea.trim()
    :role==='rescue_team'?!!teamName.trim()&&!!capabilities.trim()&&!!operatingArea.trim()&&documentsValid
      :role==='coordinator_team'?responsibilities.length>0&&!!responsibilityText.trim()
        :role==='resource_provider'?!!resourceTypes.trim():role==='team_member'?!!notes.trim():true;

  const toggleResponsibility=(key:string)=>setResponsibilities(v=>v.includes(key)?v.filter(x=>x!==key):[...v,key]);
  function handleDocumentChange(fileList: FileList | null) {
    const selected = Array.from(fileList ?? []);
    if (selected.length > maxDocumentCount || selected.some(file => file.size <= 0 || file.size > maxDocumentBytes || !allowedDocumentTypes.has(file.type))) {
      setDocuments([]);
      setError('Upload between 1 and 5 non-empty PDF, JPEG, or PNG verification files (each 10 MB or smaller).');
      return;
    }
    setError('');
    setDocuments(selected);
  }
  function next() {
    setError('');
    const phoneDigits=digitsOnly(phone);
    if(step===1&&(!/^\S+@\S+\.\S+$/.test(email.trim())||password.length<10||!name.trim()||phoneDigits.length<7||phoneDigits.length>15)){
      setError('Enter a valid email, a password of at least 10 characters, your name and a 7-15 digit contact number.');return;
    }
    if(step===2&&!documentsValid){
      setError('Upload between 1 and 5 PDF, JPEG, or PNG verification files (each 10 MB or smaller).');return;
    }
    if(step===2&&(!scopeValid||!detailsValid)){setError('Complete the required organization, role and document details.');return;}
    setStep(v=>Math.min(v+1,3));
  }
  async function submit(event:FormEvent) {
    event.preventDefault();setBusy(true);setError('');
    try {
      const form=new FormData();
      form.set('email',email.trim());form.set('password',password);form.set('requested_role',role);
      form.set('contact_name',name.trim());form.set('phone',phone.trim());
      if(effectiveScope){form.set('organization_id',effectiveScope.organization_id);form.set('community_id',effectiveScope.community_id);}
      if(role==='shelter_manager'&&selectedShelter)form.set('shelter_id',selectedShelter.id);
      if(role==='team_member'&&selectedTeam)form.set('team_id',selectedTeam.id);
      const details:Record<string,unknown>={};
      if(role==='volunteer')Object.assign(details,{skills:skills.split(',').map(x=>x.trim()).filter(Boolean),availability,service_area:serviceArea.trim()});
      if(role==='rescue_team')Object.assign(details,{team_name:teamName.trim(),capabilities:capabilities.split(',').map(x=>x.trim()).filter(Boolean),operating_area:operatingArea.trim()});
      if(role==='coordinator_team')Object.assign(details,{responsibilities,responsibilities_text:responsibilityText.trim()});
      if(role==='resource_provider')Object.assign(details,{resource_types:resourceTypes.split(',').map(x=>x.trim()).filter(Boolean),notes:notes.trim()});
      if(role==='team_member')details.notes=notes.trim();
      form.set('details',JSON.stringify(details));documents.forEach(file=>form.append('documents',file));
      const result=await submitRegistration(form);setSubmitted({id:result.application_id,message:result.message});
    } catch(e) {
      setError(e instanceof AuthError&&e.code==='duplicate_or_invalid_email'
        ?'This email may already have an account. Try signing in or resetting its password.'
        :e instanceof Error?e.message:'We could not submit this application. Check the form and try again.');
    } finally {setBusy(false);}
  }

  if(submitted)return <main className="registration-page"><section className="registration-card registration-success">
    <div className="registration-success__icon"><CheckCircle2 size={30}/></div><h1>Application submitted</h1><p>{submitted.message}</p>
    <p className="registration-ref">Application reference · {submitted.id.slice(0,8).toUpperCase()}</p>
    <ol className="application-progress" aria-label="Application status"><li className="is-current"><span>1</span><strong>Submitted</strong></li><li><span>2</span><strong>Under review</strong></li><li><span>3</span><strong>Decision</strong></li></ol>
    <p className="registration-next"><ShieldCheck size={18}/>Sign in to track your application status. A coordinator reviews applications; access begins only after approval.</p>
    <Link className="registration-primary" to="/login">Return to sign in</Link>
  </section></main>;

  return <main className="registration-page"><section className="registration-card" aria-labelledby="registration-title">
    <header className="registration-heading"><div className="registration-logo"><AlertTriangle size={22}/></div><div><p className="registration-brand">Community Alert Matrix</p><p className="registration-subtitle">Secure account application</p></div><Link to="/login" className="registration-signin">Sign in</Link></header>
    <h1 id="registration-title">Apply for an account</h1><p className="registration-lead">Choose an operational account type. A verified coordinator must approve your application before access is granted.</p>
    <ol className="registration-steps" aria-label="Registration progress">{['Account and role','Role details','Review and submit'].map((label,i)=><li key={label} className={step===i+1?'is-current':step>i+1?'is-complete':''} aria-current={step===i+1?'step':undefined}><span>{step>i+1?<CheckCircle2 size={15}/>:i+1}</span><small>{label}</small></li>)}</ol>
    <div className="registration-coordinator-note"><ShieldCheck size={18}/><span><strong>Coordinator accounts are not publicly registered.</strong> Ask an organization administrator to provision or invite a coordinator account.</span></div>
    {!supabaseConfig.configured&&<div className="auth-message auth-message--warning" role="status">Registration is unavailable until Supabase is configured.</div>}
    {loadingOptions&&<p className="registration-loading" role="status">Loading approved organizations and open registration scopes…</p>}
    {error&&<div className="auth-message auth-message--error" role="alert">{error}</div>}
    <form onSubmit={e=>{e.preventDefault();if(step<3)next();else void submit(e);}}>
      {step===1&&<div className="registration-fields">
        <label className="registration-label" htmlFor="account-type">Account type</label><select id="account-type" className="registration-input" value={role} onChange={e=>{setRole(e.target.value as Exclude<RegistrationRole,'coordinator'>);setScopeKey('');setShelterId('');setTeamId('');}}>{roles.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select><p className="registration-hint">{roles.find(r=>r.value===role)?.description}</p>
        <label className="registration-label" htmlFor="reg-name">Full name / team leader name</label><input id="reg-name" className="registration-input" autoComplete="name" required value={name} onChange={e=>setName(e.target.value)}/>
        <label className="registration-label" htmlFor="reg-email">Email address</label><input id="reg-email" className="registration-input" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/>
        <label className="registration-label" htmlFor="reg-phone">Contact phone</label><input id="reg-phone" className="registration-input" type="tel" autoComplete="tel" required value={phone} onChange={e=>setPhone(e.target.value)}/>
        <label className="registration-label" htmlFor="reg-password">Password</label><input id="reg-password" className="registration-input" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={e=>setPassword(e.target.value)}/><p className="registration-hint">Use at least 10 characters. Sign in after submitting to track approval.</p>
      </div>}
      {step===2&&<div className="registration-fields">
        {role==='shelter_manager'?<><label className="registration-label" htmlFor="reg-shelter">Approved shelter</label><select id="reg-shelter" className="registration-input" required value={shelterId} onChange={e=>setShelterId(e.target.value)}><option value="">Choose an unassigned shelter</option>{options?.shelters.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><p className="registration-hint">Only approved shelters without a manager are listed.</p>{options&&options.shelters.length===0&&<div className="auth-message auth-message--warning" role="status">No unassigned shelters are currently accepting manager applications. Existing approved shelters already have an assigned manager.</div>}</>
          :role==='team_member'?<><label className="registration-label" htmlFor="reg-team">Response team</label><select id="reg-team" className="registration-input" required value={teamId} onChange={e=>setTeamId(e.target.value)}><option value="">Choose a team accepting members</option>{options?.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>{options&&options.teams.length===0&&<div className="auth-message auth-message--warning" role="status">No response teams are currently accepting new members.</div>}<label className="registration-label" htmlFor="reg-team-notes">Experience and responsibilities</label><textarea id="reg-team-notes" className="registration-input registration-textarea" required value={notes} onChange={e=>setNotes(e.target.value)}/></>
            :<><label className="registration-label" htmlFor="reg-scope">Approved organization and community</label><select id="reg-scope" className="registration-input" required value={scopeKey} onChange={e=>setScopeKey(e.target.value)}><option value="">Choose an open organization/community</option>{scopes.map(s=><option key={s.organization_id+':'+s.community_id} value={s.organization_id+':'+s.community_id}>{s.organization_name} · {s.community_name}</option>)}</select>{options&&scopes.length===0&&<div className="auth-message auth-message--warning" role="status">No approved organizations or communities are currently open for applications.</div>}</>}
        {role==='volunteer'&&<><label className="registration-label" htmlFor="reg-skills">Skills</label><input id="reg-skills" className="registration-input" placeholder="First aid, translation, logistics" required value={skills} onChange={e=>setSkills(e.target.value)}/><label className="registration-label" htmlFor="reg-availability">Availability</label><select id="reg-availability" className="registration-input" required value={availability} onChange={e=>setAvailability(e.target.value)}><option value="">Select availability</option>{availabilityValues.map(v=><option key={v}>{v}</option>)}</select><label className="registration-label" htmlFor="reg-service-area">Service area</label><input id="reg-service-area" className="registration-input" required value={serviceArea} onChange={e=>setServiceArea(e.target.value)}/></>}
        {role==='rescue_team'&&<><label className="registration-label" htmlFor="reg-team-name">Rescue team name</label><input id="reg-team-name" className="registration-input" required value={teamName} onChange={e=>setTeamName(e.target.value)}/><label className="registration-label" htmlFor="reg-capabilities">Capabilities</label><input id="reg-capabilities" className="registration-input" placeholder="Swiftwater, urban search, medical" required value={capabilities} onChange={e=>setCapabilities(e.target.value)}/><label className="registration-label" htmlFor="reg-operating-area">Operating area</label><input id="reg-operating-area" className="registration-input" required value={operatingArea} onChange={e=>setOperatingArea(e.target.value)}/><label className="registration-label" htmlFor="reg-docs">Verification documents</label><input id="reg-docs" className="registration-input registration-file" type="file" multiple accept="application/pdf,image/jpeg,image/png" required onChange={e=>handleDocumentChange(e.target.files)}/><p className="registration-hint"><FileLock2 size={14}/> Private files · PDF, JPEG or PNG · up to five files, 10 MB each.</p></>}
        {role==='coordinator_team'&&<><fieldset className="registration-checks"><legend>Responsibilities requested</legend>{responsibilityLabels.map((label,i)=><label key={label}><input type="checkbox" checked={responsibilities.includes(responsibilityKeys[i])} onChange={()=>toggleResponsibility(responsibilityKeys[i])}/>{label}</label>)}</fieldset><label className="registration-label" htmlFor="reg-responsibilities">Describe responsibilities</label><textarea id="reg-responsibilities" className="registration-input registration-textarea" required value={responsibilityText} onChange={e=>setResponsibilityText(e.target.value)}/></>}
        {role==='resource_provider'&&<><label className="registration-label" htmlFor="reg-resources">Resource categories</label><input id="reg-resources" className="registration-input" placeholder="Water, medical supplies, transport" required value={resourceTypes} onChange={e=>setResourceTypes(e.target.value)}/><label className="registration-label" htmlFor="reg-provider-notes">Provider details</label><textarea id="reg-provider-notes" className="registration-input registration-textarea" value={notes} onChange={e=>setNotes(e.target.value)}/></>}
        {role==='team_member'&&<p className="registration-hint">Team membership and access are granted only after coordinator approval.</p>}
      </div>}
      {step===3&&<div className="registration-review"><h2>Review your application</h2><dl><div><dt>Account type</dt><dd>{roles.find(r=>r.value===role)?.label}</dd></div><div><dt>Applicant</dt><dd>{name} · {email}</dd></div><div><dt>Contact</dt><dd>{phone}</dd></div><div><dt>Organization / community</dt><dd>{effectiveScope?effectiveScope.organization_name+' · '+effectiveScope.community_name:selectedShelter?.name??selectedTeam?.name}</dd></div><div><dt>Documents</dt><dd>{documents.length?documents.map(f=>f.name).join(', '):'No documents required for this account type'}</dd></div></dl><p>Your application and files are sent to the private review queue. Submission does not grant a role or operational access.</p></div>}
      <div className="registration-actions">{step>1&&<button type="button" className="registration-secondary" onClick={()=>{setError('');setStep(n=>n-1);}}><ArrowLeft size={16}/>Back</button>}{step<3?<button type="submit" className="registration-primary" disabled={!supabaseConfig.configured||loadingOptions||!options}>Continue<ArrowRight size={17}/></button>:<button type="submit" className="registration-primary" disabled={busy||!supabaseConfig.configured}>{busy?'Submitting securely…':'Submit application'}</button>}</div>
    </form>
    <p className="registration-footer">Emergency help does not require an account. <Link to="/request-help">Request Emergency Help</Link></p>
  </section><p className="registration-legal">Applications are reviewed by authorized coordinators. Do not upload unrelated sensitive information.</p></main>;
}
