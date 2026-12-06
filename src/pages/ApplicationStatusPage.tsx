import {ApplicantNotifications} from './NotificationsPage';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/layout/AuthContext';
import { APPLICATION_STEPS, getApplicationHistory, getMyApplications, statusLabel, type AccountApplication, type ApplicationHistory } from '@/lib/registration';

const dateLabel=(date:string)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(date));
const stepIndex=(status:AccountApplication['status'])=>status==='submitted'?0:status==='under_review'||status==='more_information_required'?1:2;

export default function ApplicationStatusPage() {
  const {session}=useAuth();
  const [applications,setApplications]=useState<AccountApplication[]>([]);
  const [history,setHistory]=useState<Record<string,ApplicationHistory[]>>({});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const load=useCallback(async()=>{
    if(!session)return;
    setLoading(true);setError('');
    try{
      const rows=await getMyApplications(session);
      const historyEntries=await Promise.all(rows.map(async row=>[row.id,await getApplicationHistory(session,row.id)] as const));
      setApplications(rows);setHistory(Object.fromEntries(historyEntries));
    }catch(e){setError(e instanceof Error?e.message:'Could not load your application status.');}
    finally{setLoading(false);}
  },[session]);
  useEffect(()=>{void load();},[load]);

  return <main className="registration-page"><section className="registration-card status-card">
    <header className="registration-heading"><div className="registration-logo"><ShieldCheck size={22}/></div><div><p className="registration-brand">Community Alert Matrix</p><p className="registration-subtitle">Private applicant status</p></div><Link to="/login" className="registration-signin">Sign in</Link></header>
    <ApplicantNotifications/><h1>Your applications</h1><p className="registration-lead">Only applications associated with your authenticated account are shown here.</p>
    {loading&&<p role="status" className="registration-loading">Loading your status…</p>}
    {error&&<div className="auth-message auth-message--error" role="alert">{error}<button type="button" className="auth-link" onClick={()=>void load()}>Try again</button></div>}
    {!loading&&!error&&applications.length===0&&<div className="registration-empty"><h2>No applications found</h2><p>Submit an account application, then verify your email and return here after signing in.</p><Link to="/register" className="registration-primary">Apply for an account</Link></div>}
    {!loading&&applications.map((application)=>{
      const current=stepIndex(application.status);
      return <article className="status-application" key={application.id}>
        <div className="status-application__top"><div><h2>{application.requested_role.replaceAll('_',' ')}</h2><p>{application.organization_name??'Organization'} · Submitted {dateLabel(application.created_at)}</p></div><span className={'application-status-badge is-'+application.status}>{statusLabel(application.status)}</span></div>
        <ol className="application-progress" aria-label={'Application progress: '+statusLabel(application.status)}>{APPLICATION_STEPS.filter(s=>s.status!=='more_information_required'&&s.status!=='rejected').map((step,index)=><li key={step.status} className={index<current?'is-complete':index===current?'is-current':''}><span>{index<current?<CheckCircle2 size={15}/>:index+1}</span><strong>{step.label}</strong></li>)}</ol>
        <p className="registration-next"><Clock3 size={17}/>{application.status==='more_information_required'?'Please respond to the coordinator’s request.':application.status==='rejected'?'The review is closed. Contact the organization if you need clarification.':application.status==='approved'?'Approved. Sign out and sign in again to refresh your account access.':application.status==='under_review'?'A coordinator is reviewing your application and supporting documents.':'Verify your email, then wait for a coordinator to begin review.'}</p>
        {application.decision_note&&<div className="status-decision-note"><strong>Coordinator note</strong><p>{application.decision_note}</p></div>}
        {!!history[application.id]?.length&&<details className="status-history"><summary>Application history</summary><ol>{history[application.id].map(item=><li key={item.id}><strong>{statusLabel(item.status)}</strong><time>{dateLabel(item.created_at)}</time>{item.note&&<p>{item.note}</p>}{item.assigned_responsibilities.length>0&&<p>Assigned responsibilities: {item.assigned_responsibilities.join(', ').replaceAll('_',' ')}</p>}</li>)}</ol></details>}
      </article>;
    })}
    <button type="button" className="registration-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/>Refresh application status</button>
  </section></main>;
}
