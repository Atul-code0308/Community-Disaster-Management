import {incidentDemoMode} from '@/lib/incidentBackend';
import LiveCommandCenter from '@/components/dashboard/LiveCommandCenter';
import AssignmentWorkspace from '@/components/assignments/AssignmentWorkspace';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActiveAlertsPanel } from '@/components/dashboard/ActiveAlertsPanel';
import { ActivityTimeline } from '@/components/dashboard/ActivityTimeline';
import { CreateAlertModal } from '@/components/alerts/CreateAlertModal';
import { DashboardStats } from '@/components/dashboard/DashboardStats';
import { DispatchDialog } from '@/components/dashboard/DispatchDialog';
import { HelpRequestsPanel } from '@/components/dashboard/HelpRequestsPanel';
import { IncidentsPanel } from '@/components/dashboard/IncidentsPanel';
import { MapPanel } from '@/components/dashboard/MapPanel';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { RequestDialog } from '@/components/dashboard/RequestDialog';
import { ResourcesPanel } from '@/components/dashboard/ResourcesPanel';
import { ResponseOverview } from '@/components/dashboard/ResponseOverview';
import { ResponseStatsPanel } from '@/components/dashboard/ResponseStatsPanel';
import { SheltersPanel } from '@/components/dashboard/SheltersPanel';
import { StatusHeader } from '@/components/dashboard/StatusHeader';
import { TeamsPanel } from '@/components/dashboard/TeamsPanel';
import { UnassignedRequestsPanel } from '@/components/dashboard/UnassignedRequestsPanel';
import { VerificationDialog } from '@/components/dashboard/VerificationDialog';
import { VerificationPanel } from '@/components/dashboard/VerificationPanel';
import { VolunteersPanel } from '@/components/dashboard/VolunteersPanel';
import { EmergencyBanner } from '@/components/ui';
import { EmergencyOverview } from '@/components/emergency/EmergencyOverview';
import { TeamMemberDashboard } from '@/components/teammember/TeamMemberDashboard';
import { useRole } from '@/layout/RoleContext';
import type { ApplicationDecision, VerificationApplication } from '@/data/coordinatorTypes';
import type { HelpRequest } from '@/data/helpTypes';
import { useCoordinator } from '@/hooks/useCoordinator';
import { useNow } from '@/hooks/useNow';
import { useEmergencyMode } from '@/layout/EmergencyModeContext';
import { PageContainer } from '@/layout/PageContainer';
import { ROLE_LABEL } from '@/lib/coordinator';
import { requestLabel } from '@/lib/help';

/**
 * Coordinator Dashboard.
 * DOM order = mobile priority (alerts → incidents → help requests → teams → shelters → ...). On wide containers `.ops-grid`
 * places the panels with grid areas (see dashboard.css). Every number and list comes from the same stores as the other pages.
 */
/**
 * The route picks the dashboard by role. A team member always gets the Team Member Dashboard (emergency mode only changes how it looks:
 * the coordinator's Emergency overview carries coordinator controls). A coordinator gets the Emergency overview while emergency mode is on,
 * and the standard dashboard otherwise.
 */
export default function DashboardPage() {
  const { active } = useEmergencyMode();
  const { role } = useRole();
  if(!incidentDemoMode)return role==='team_member'?<AssignmentWorkspace dashboard/>:<LiveCommandCenter/>;
  if (role === 'team_member') return <TeamMemberDashboard />;
  return active ? <EmergencyOverview /> : <StandardDashboard />;
}

type DispatchState = { incidentId?: string; team?: string } | null;

function StandardDashboard() {
  const c = useCoordinator();
  const { community, data, stats, lastUpdated, refreshing, refresh, loading } = c;
  const now = useNow();

  const [dispatch, setDispatch] = useState<DispatchState>(null);
  const [requestId, setRequestId] = useState<number | null>(null);
  const [appId, setAppId] = useState<string | null>(null);
  const [creatingAlert, setCreatingAlert] = useState(false);

  // One status message for whatever was just done, read out politely and cleared after a few seconds.
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((msg: string) => {
    setNotice(msg); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setNotice(null), 7000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // A different community is a different dashboard: close anything that was open for the old one.
  useEffect(() => { setDispatch(null); setRequestId(null); setAppId(null); setNotice(null); }, [community.id]);

  const request = useMemo(() => c.unassigned.find((r) => r.id === requestId) ?? null, [c.unassigned, requestId]);
  const application = useMemo(() => c.applications.find((a) => a.id === appId) ?? null, [c.applications, appId]);
  const incidentsWithoutTeam = useMemo(() => c.incidents.filter((i) => i.status !== 'resolved' && !i.team).length, [c.incidents]);
  const urgentUnassigned = c.unassigned.filter((r) => r.urgency === 'critical' || r.urgency === 'high').length;
  const openIncidents = data.incidents.filter((i) => i.stage !== 'resolved').length;
  // Free teams first: those are the ones a coordinator wants to pick.
  const requestTeamNames = useMemo(() => {
    const free = new Set(c.teamBoard.filter((r) => r.availability === 'available').map((r) => r.team.name));
    return [...new Set([...c.teamBoard.map((r) => r.team.name), ...c.teamNames])].sort((a, b) => Number(!free.has(a)) - Number(!free.has(b)) || a.localeCompare(b, undefined, { numeric: true }));
  }, [c.teamBoard, c.teamNames]);

  const decide = (a: VerificationApplication, decision: ApplicationDecision, note: string) => {
    c.decideApplication(a.id, decision, note);
    const who = `${a.name} (${ROLE_LABEL[a.requestedRole].toLowerCase()})`;
    say(decision === 'approved' ? `${who} approved.` : decision === 'rejected' ? `${who} rejected.` : `Asked ${a.name} for more information.`);
  };
  const assignRequest = (r: HelpRequest, team: string) => { c.assignRequest(r, team); say(`${team} assigned to ${requestLabel(r)}.`); };

  return (
    <PageContainer
      width="wide"
      title="Coordinator Dashboard"
      description="What needs a decision now, who can be sent, and where things stand. Cards open the full page."
    >
      <div className="ops">
        <EmergencyBanner status="info" title="Demo data">
          Everything on this dashboard is simulated for demonstration. No real emergency information is shown; do not use it for real decisions.
        </EmergencyBanner>

        {notice && <EmergencyBanner status="safe" title="Done" onDismiss={() => setNotice(null)}>{notice}</EmergencyBanner>}

        <StatusHeader mode={data.mode} situation={data.situation} communityName={community.name} region={community.region}
          lastUpdated={lastUpdated} now={now} refreshing={refreshing} onRefresh={refresh} />

        <QuickActions unassignedRequests={c.unassigned.length} pendingVerifications={c.applications.filter((a) => a.status === 'pending').length}
          incidentsWithoutTeam={incidentsWithoutTeam} disabled={loading}
          onCreateAlert={() => setCreatingAlert(true)} onAssign={() => setDispatch({})} />

        <DashboardStats stats={stats} teams={c.teamCounts} unassigned={{ count: c.unassigned.length, urgent: urgentUnassigned }}
          pendingVerifications={c.applications.length} loading={loading} />

        <div className="ops-grid">
          <div className="ops-area ops-area--response"><ResponseOverview stats={stats} loading={loading} /></div>
          <div className="ops-area ops-area--alerts"><ActiveAlertsPanel alerts={data.alerts} now={now} loading={loading} onCreate={() => setCreatingAlert(true)} /></div>
          <div className="ops-area ops-area--incidents">
            <IncidentsPanel incidents={c.incidents} now={now} loading={loading} onAssign={(id) => setDispatch({ incidentId: id })}
              onVerify={(i) => { c.verifyIncident(i); say(`${i.id} marked as verified.`); }} />
          </div>
          <div className="ops-area ops-area--requests">
            <UnassignedRequestsPanel requests={c.unassigned} now={now} loading={loading} onOpen={(r) => setRequestId(r.id)} onVerify={(r) => { c.verifyRequest(r); say(`${requestLabel(r)} marked as verified.`); }} />
          </div>
          <div className="ops-area ops-area--teams"><TeamsPanel board={c.teamBoard} loading={loading} onDeploy={(team) => setDispatch({ team })} /></div>
          <div className="ops-area ops-area--shelters"><SheltersPanel shelters={data.shelters} loading={loading} /></div>
          <div className="ops-area ops-area--resources"><ResourcesPanel resources={data.resources} loading={loading} /></div>
          <div className="ops-area ops-area--volunteers"><VolunteersPanel volunteers={c.volunteers} loading={loading} /></div>
          <div className="ops-area ops-area--verify">
            <VerificationPanel applications={c.applications} now={now} loading={loading} onReview={(a) => setAppId(a.id)} onApprove={(a) => decide(a, 'approved', '')} />
          </div>
          <div className="ops-area ops-area--map"><MapPanel openIncidents={openIncidents} openShelters={stats.openShelters} loading={loading} /></div>
          <div className="ops-area ops-area--stats"><ResponseStatsPanel stats={c.responseStats} loading={loading} /></div>
          <div className="ops-area ops-area--help"><HelpRequestsPanel groups={data.helpRequests} loading={loading} /></div>
          <div className="ops-area ops-area--activity"><ActivityTimeline activity={c.activity} now={now} loading={loading} /></div>
        </div>
      </div>

      <DispatchDialog open={dispatch !== null} onClose={() => setDispatch(null)} incidentId={dispatch?.incidentId} team={dispatch?.team}
        incidents={c.incidents} board={c.teamBoard} teamNames={c.teamNames}
        onAssign={(incident, team) => { c.assignIncidentTeam(incident, team); say(`${team} assigned to ${incident.id}.`); }} />
      <RequestDialog request={request} now={now} teamNames={requestTeamNames} onClose={() => setRequestId(null)}
        onVerify={(r) => { c.verifyRequest(r); say(`${requestLabel(r)} marked as verified.`); }} onAssign={assignRequest} />
      <VerificationDialog application={application} now={now} onClose={() => setAppId(null)} onDecide={(id, decision, note) => { const a = c.applications.find((x) => x.id === id); if (a) decide(a, decision, note); }} />
      <CreateAlertModal open={creatingAlert} onClose={() => setCreatingAlert(false)} onPublish={c.publishAlert}
        onPublished={(a) => say(`Alert “${a.title}” (${a.id}) is live${a.source === 'official' ? ' in the Alert Center and on this dashboard' : ' in the Alert Center'}.`)} />
    </PageContainer>
  );
}
