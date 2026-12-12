import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Button,Card,EmergencyBanner,LoadingState,StatCard,StatusBadge} from '@/components/ui';
import {LiveApplicationVerifications} from '@/components/dashboard/LiveApplicationVerifications';
import {ExternalAlertsPanel} from '@/components/dashboard/ExternalAlertsPanel';
import {PageContainer} from '@/layout/PageContainer';
import {useAuth} from '@/layout/AuthContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {percent,type OperationalAnalytics} from '@/lib/analyticsBackend';
import {label} from '@/lib/incidentBackend';
import '@/components/analytics/liveAnalytics.css';
export default function LiveCommandCenter(){
 const {membership}=useAuth();const [revision,setRevision]=useState(0);const query=useLogisticsQuery<OperationalAnalytics>('operational_analytics',{p_community:membership?.community_id},revision,!!membership?.community_id);const data=query.data;const c=data?.command;const m=data?.metrics;
 return <PageContainer title="Coordinator Dashboard" description="Command center for your approved community. Application actions do not confirm emergency dispatch." actions={<><Button onClick={()=>setRevision(v=>v+1)}>Refresh command center</Button><Link className="btn" to="/analytics">Open analytics</Link></>}><div className="stack">
 {query.loading&&<LoadingState label="Loading command center…"/>}{query.error&&<EmergencyBanner status="high" title="Command center unavailable">{query.error} No sample statistics are shown.</EmergencyBanner>}
 {data&&c&&m&&<><p className="data-source">Live database · {data.community} · Updated <time dateTime={data.generated_at}>{new Date(data.generated_at).toLocaleString()}</time></p>
 <section aria-label="Critical alerts" className="stack"><h2>1. Critical alerts · {c.critical_alert_count}</h2>{!c.critical_alert_count&&<Card title="No current critical alerts" description="No published, unexpired critical alert is recorded in this community."/>}{c.critical_alerts.map(a=><EmergencyBanner key={a.id} status="critical" title={a.title}><p>{a.affected_location} · {new Date(a.updated_at).toLocaleString()}</p><Link className="btn" to={`/alerts?alert=${a.id}`}>Read alert</Link></EmergencyBanner>)}{c.critical_alert_count>5&&<Link to="/alerts">View all critical alerts</Link>}</section>
 <section aria-label="Active incidents" className="stack"><h2>2. Active incidents · {c.active_incident_count}</h2><div className="command-records">{c.incidents.map(i=><Card key={i.id} title={i.title} description={i.reference_number}><div className="stack"><p>Priority: <StatusBadge status={i.priority==='medium'?'warning':i.priority==='low'?'info':i.priority==='critical'?'critical':'high'}/> · {label(i.workflow_status)}</p><time dateTime={i.updated_at}>{new Date(i.updated_at).toLocaleString()}</time><Link className="btn" to={`/response-matrix?incident=${i.id}`}>Review incident</Link></div></Card>)}</div>{!c.active_incident_count&&<Card title="No active incidents" description="New authorized reports will appear here."/>}{c.active_incident_count>6&&<Link to="/response-matrix">View all active incidents</Link>}</section>
 <div className="analytics-live-stats"><StatCard label="3. Pending help requests" value={c.pending_help} context="Received or verified; awaiting a team" to="/response-matrix"/><StatCard label="4. Unassigned incidents" value={c.unassigned_incidents} context="Active incidents without an offered, accepted or in-progress task" to="/response-matrix"/><StatCard label="5. Rescue team availability" value={`${m.teams_available} / ${m.teams_approved}`} context="Eligible now / approved teams" to="/assignments"/><StatCard label="6. Shelter spaces available" value={(m.shelter_capacity??0)-(m.shelter_occupied??0)} context={`${m.shelter_occupied} occupied of ${m.shelter_capacity} approved open/limited spaces`} to="/shelters"/></div>
 <Card title="Shelter capacity"><progress aria-label="Approved shelter occupancy" max={Math.max(1,m.shelter_capacity??0)} value={m.shelter_occupied??0}/><p>{percent(m.shelter_occupied??0,m.shelter_capacity??0)}% occupied · {m.shelter_capacity===0?'No approved intake capacity recorded':(m.shelter_occupied??0)>=(m.shelter_capacity??0)?'At capacity':'Spaces recorded as available'}</p></Card>
 <Card title={`7. Resource shortages and availability concerns · ${c.stock_concerns}`}><div className="stack">{!c.stock_concerns&&<p>No low-stock, expired or unavailable inventory items are recorded.</p>}{c.shortages.map(r=><p key={r.id}><strong>{r.name}</strong> · {r.quantity} {r.unit} remaining · {label(r.availability)}{r.expires_on?` · Expires ${r.expires_on}`:''}</p>)}<Link className="btn" to="/resources">Review inventory and allocations</Link></div></Card>
 <Card title="8. Recent operational activity"><ol className="command-activity">{c.activity.map(a=><li key={a.id}><Link to={a.href}>{label(a.summary)}</Link><span>{a.actor} · <time dateTime={a.created_at}>{new Date(a.created_at).toLocaleString()}</time></span></li>)}</ol>{!c.activity.length&&<p>No operational history has been recorded.</p>}</Card>
 </>}
 <ExternalAlertsPanel/>
 <LiveApplicationVerifications/>
 </div></PageContainer>;
}
