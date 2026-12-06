import { useMemo } from 'react';
import { Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDashboard } from '@/hooks/useDashboard';
import { useMatrix } from '@/hooks/useMatrix';
import { useNow } from '@/hooks/useNow';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { buildConversations, type IncidentRef } from '@/lib/commsCore';
import { useComms } from '@/store/CommsStore';
import { useVolunteers } from '@/store/VolunteerStore';
import { EmergencyMap } from './EmergencyMap';
import { CriticalAlerts, EmergencyComms, EmergencyResources, EmergencyShelters, EmSection, PeopleNeedingHelp, ResponseTeams } from './EmergencySections';

/**
 * Emergency overview (shown at "/" while emergency mode is on). Seven blocks in priority order:
 * 1 Critical alerts, 2 People needing help, 3 Live map, 4 Response teams, 5 Shelters, 6 Resources, 7 Communications.
 * DOM order = priority order = reading order on phones; on wide screens the grid keeps the same order left-to-right, top-to-bottom.
 * All data comes from the same hooks as the Dashboard and the other pages, so nothing here can disagree with them.
 */
export function EmergencyOverview() {
  const { community } = useCommunity();
  const { data, stats } = useDashboard(community.id);
  const { volunteers, teams } = useVolunteers();
  const comms = useComms();
  const { incidents } = useMatrix(community.id);
  const now = useNow();

  const refs = useMemo<IncidentRef[]>(() => incidents.map((i) => ({ id: i.id, type: i.type, location: i.location })), [incidents]);
  const conversations = useMemo(() => buildConversations({ communityId: community.id, state: comms.state, teams, volunteers, incidents: refs }), [community.id, comms.state, teams, volunteers, refs]);
  const openIncidents = data.incidents.filter((i) => i.stage !== 'resolved').length;

  return (
    <PageContainer width="wide" title="Emergency overview" description="The most urgent information first. Each block links to the full page.">
      <div className="em">
        <p className="em-demo" role="note"><Info size={18} aria-hidden="true" /><span><strong>Demo data.</strong> Everything here is simulated. Do not use it for real decisions.</span></p>
        <p className="em-situation">{data.situation}</p>
        <div className="em-grid">
          <div className="em-cell em-cell--1"><CriticalAlerts alerts={data.alerts} now={now} /></div>
          <div className="em-cell em-cell--2"><PeopleNeedingHelp data={data} stats={stats} /></div>
          <div className="em-cell em-cell--3">
            <EmSection n={3} title="Live map" to="/live-map" linkLabel="Full map" summary={`${openIncidents} open incidents · ${stats.openShelters} open shelters`}>
              <EmergencyMap />
            </EmSection>
          </div>
          <div className="em-cell em-cell--4"><ResponseTeams teams={teams} volunteers={volunteers} /></div>
          <div className="em-cell em-cell--5"><EmergencyShelters shelters={data.shelters} stats={stats} /></div>
          <div className="em-cell em-cell--6"><EmergencyResources resources={data.resources} stats={stats} /></div>
          <div className="em-cell em-cell--7"><EmergencyComms communityId={community.id} conversations={conversations} unread={comms.unread} /></div>
        </div>
        <p className="em-foot">Need the usual views? <Link to="/analytics">Analytics</Link>, <Link to="/settings">Settings</Link> and the other pages stay available in the menu. Exit emergency mode to return to the standard dashboard.</p>
      </div>
    </PageContainer>
  );
}
