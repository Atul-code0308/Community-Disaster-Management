import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/layout/AuthContext';
import { accountRoleLabel, loadAccountSnapshot, saveAccountProfile, type AccountSnapshot } from '@/lib/accountProfile';
import { sendPasswordReset } from '@/lib/supabaseAuth';
import { DASHBOARD_PATH, ROLE_META, isRole } from '@/lib/roles';
import { NOTIFY_OPTIONS, setNotifyPref, setNotifyPrefs } from '@/hooks/useNotifyPrefs';

export default function AccountPage() {
  const { session, role, membership, status, signOut } = useAuth();
  const navigate=useNavigate();
  const [snapshot,setSnapshot]=useState<AccountSnapshot|null>(null);
  const [busy,setBusy]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState(''); const [notice,setNotice]=useState('');
  useEffect(()=>{let live=true;if(!session||!membership){setBusy(false);return;}void loadAccountSnapshot(session,membership).then(data=>{if(live){setSnapshot(data);setNotifyPrefs(data.profile.notification_preferences);}}).catch(e=>{if(live)setError(e instanceof Error?e.message:'Could not load your private account details.');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[session,membership]);
  async function save(event:FormEvent){event.preventDefault();if(!session||!snapshot)return;setSaving(true);setError('');setNotice('');try{await saveAccountProfile(session,snapshot.profile);setNotice('Account details saved securely.');}catch(e){setError(e instanceof Error?e.message:'Could not save account details.');}finally{setSaving(false);}}
  if(!session)return <section className="account-page"><div><h1>Account</h1><Link to="/login">Sign in</Link></div></section>;
  const p=snapshot?.profile;
  return <section className="account-page"><div className="account-card"><header><div><p className="account-eyebrow">Community Alert Matrix</p><h1>Account and profile</h1><p>Private information for the authenticated account {session.user.email}.</p></div><button className="account-signout" onClick={()=>{void signOut().then(()=>navigate('/login',{replace:true}));}}><LogOut size={16}/> Sign out</button></header>
    {busy&&<p role="status">Loading trusted account details…</p>}{error&&<p className="account-message is-error" role="alert">{error}</p>}{notice&&<p className="account-message" role="status">{notice}</p>}
    {snapshot&&p&&<>
      <dl className="account-facts"><div><dt>Approved role</dt><dd>{role&&isRole(role)?ROLE_META[role].label:accountRoleLabel(role??'requester')}</dd></div><div><dt>Account status</dt><dd>{membership?.account_status??status}</dd></div><div><dt>Organization</dt><dd>{snapshot.organization}</dd></div><div><dt>Community</dt><dd>{snapshot.community}</dd></div><div><dt>Team</dt><dd>{snapshot.team}</dd></div></dl>
      <form className="account-form" onSubmit={e=>void save(e)}>
        <h2>Contact details</h2>
        <label>Full name<input value={p.display_name} autoComplete="name" required onChange={e=>setSnapshot({...snapshot,profile:{...p,display_name:e.target.value}})}/></label>
        <label>Phone number<input type="tel" value={p.contact_phone} autoComplete="tel" onChange={e=>setSnapshot({...snapshot,profile:{...p,contact_phone:e.target.value}})}/></label>
        {(role==='rescue_team'||role==='volunteer'||role==='shelter_manager'||role==='resource_provider')&&<section id="emergency-contact" className="account-emergency-fields"><h2>Emergency contact</h2><p>Visible only to this account under profile access policies; share only information needed for emergency response.</p><label>Contact name<input value={p.emergency_contact_name} onChange={e=>setSnapshot({...snapshot,profile:{...p,emergency_contact_name:e.target.value}})}/></label><label>Contact phone<input type="tel" value={p.emergency_contact_phone} onChange={e=>setSnapshot({...snapshot,profile:{...p,emergency_contact_phone:e.target.value}})}/></label></section>}
        <h2>Notification preferences</h2><fieldset className="account-notifications"><legend>Demonstration menu preferences (database operational notifications are mandatory)</legend>{NOTIFY_OPTIONS.map(o=><label key={o.key}><input type="checkbox" checked={p.notification_preferences?.[o.key]??true} onChange={e=>{setNotifyPref(o.key,e.target.checked);setSnapshot({...snapshot,profile:{...p,notification_preferences:{...p.notification_preferences,[o.key]:e.target.checked}}});}}/><span>{o.label}</span></label>)}</fieldset>
        <button className="account-save" type="submit" disabled={saving}>{saving?'Saving…':<><Save size={16}/> Save account details</>}</button>
      </form>
    </>}
    <div className="account-actions"><button type="button" onClick={()=>{setError('');setNotice('');void sendPasswordReset(session.user.email,`${window.location.origin}/auth/callback`).then(()=>setNotice('If the account is eligible, a password reset email has been sent.')).catch(e=>setError(e instanceof Error?e.message:'Could not request a password reset.'));}}><ShieldCheck size={16}/> Send password reset email</button>{role&&isRole(role)&&<Link to={DASHBOARD_PATH[role]}>Return to dashboard</Link>}</div>
  </div></section>;
}
