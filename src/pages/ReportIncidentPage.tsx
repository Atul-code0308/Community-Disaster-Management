import { useAuth } from '@/layout/AuthContext';
import { incidentDemoMode } from '@/lib/incidentBackend';
import { LiveIncidentForm } from '@/components/incidents/LiveIncidentForm';
import { LiveResponseMatrix } from '@/components/matrix/LiveResponseMatrix';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, EmergencyBanner } from '@/components/ui';
import { IncidentConfirmation } from '@/components/incidents/IncidentConfirmation';
import { IncidentForm } from '@/components/incidents/IncidentForm';
import { MATRIX_STATUSES } from '@/data/matrixTypes';
import { useMatrix } from '@/hooks/useMatrix';
import { teamFor, typeLabel } from '@/lib/incidents';
import { needsTeam, statusRank, TIMELINE_LABEL } from '@/lib/matrixCore';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { useResponseStore } from '@/store/ResponseStore';

function DemoReportIncidentPage() {
  const { community } = useCommunity();
  const { reports, submitReport, assignTeam, moveIncident } = useResponseStore();
  const { incidents } = useMatrix(community.id);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = reports.find((r) => r.id === activeId) ?? null;
  const incidentById = (id: string) => incidents.find((i) => i.id === id);
  const activeIncident = active ? incidentById(active.id) : undefined;

  // Demo: one step forward in the same workflow the Response Matrix uses. A team is assigned first when the next step needs one.
  // Kept behind a ref so the demo timer in IncidentConfirmation is not restarted by unrelated re-renders.
  const advanceNow = useRef<() => void>(() => {});
  advanceNow.current = () => {
    if (!active || !activeIncident) return;
    const next = MATRIX_STATUSES[statusRank(activeIncident.status) + 1];
    if (!next) return;
    if (needsTeam(next) && !activeIncident.team) assignTeam(active.id, active.assignedTeam ?? teamFor(active.incidentType));
    moveIncident(active.id, activeIncident.status, next);
  };
  const advance = useCallback(() => advanceNow.current(), []);
  useEffect(() => { setActiveId(null); }, [community.id]);

  return (
    <PageContainer title="Report Incident" description={`Report a hazard or emergency in ${community.name}.`}>
      <div className={reports.length > 0 ? 'report-layout report-layout--with-side' : 'report-layout'}>
        <div className="stack">
          {active && activeIncident ? (
            <IncidentConfirmation report={active} incident={activeIncident} onAdvance={advance} onNew={() => setActiveId(null)} />
          ) : (
            <>
              <EmergencyBanner status="high" title="Not connected to emergency services">
                This is a demo. Reports stay in this browser session. If anyone is in immediate danger, call your local emergency number.
              </EmergencyBanner>
              <Card title="Report an incident" description="Fields marked * are required.">
                <IncidentForm onSubmit={submitReport} onSubmitted={(r) => { setActiveId(r.id); window.scrollTo({ top: 0 }); }} />
              </Card>
            </>
          )}
        </div>
        {reports.length > 0 && (
          <Card title="Your reports this session" description="Select one to track it" flush>
            <ul className="my-reports">
              {reports.map((r) => {
                const inc = incidentById(r.id);
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => { setActiveId(r.id); window.scrollTo({ top: 0 }); }} aria-current={r.id === activeId || undefined}>
                      <span className="my-reports__id">{r.id}</span>
                      <span>{typeLabel(r.incidentType)}</span>
                      <span className="my-reports__meta">{inc ? TIMELINE_LABEL[inc.status] : 'Reported'} · {r.location}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}

export default function ReportIncidentPage() {
 const {session,membership}=useAuth();
 const [saved,setSaved]=useState(''); const [revision,setRevision]=useState(0);
 if(incidentDemoMode) return <DemoReportIncidentPage/>;
 return <PageContainer title="Report Incident" description="Persisted incident reporting for your approved account community. Header community and search remain demonstration data.">
 <div className="stack">
 <EmergencyBanner status="high" title="Application submission only">This does not contact emergency services or confirm dispatch. For immediate danger, call your local emergency number.</EmergencyBanner>
 {saved?<Card title="Incident saved" description={saved}><Button onClick={()=>setSaved('')}>Report another incident</Button></Card>:
 <LiveIncidentForm key={`${session?.user.id}:${membership?.community_id}`} onSubmitted={(_,reference)=>{setSaved(reference);setRevision(v=>v+1);}}/>}
 <h2>Your reports</h2><LiveResponseMatrix mine revision={revision}/>
 </div></PageContainer>;
}
