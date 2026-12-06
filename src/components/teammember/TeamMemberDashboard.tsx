import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import { ActivityTimeline } from '@/components/dashboard/ActivityTimeline';
import { goToPanel } from '@/components/dashboard/PanelState';
import { EmergencyBanner, EmptyState } from '@/components/ui';
import { useTeamMember, type ActionResult } from '@/hooks/useTeamMember';
import { useNow } from '@/hooks/useNow';
import { PageContainer } from '@/layout/PageContainer';
import { DATA_SOURCE } from '@/lib/dataSource';
import type { Task } from '@/lib/teamMember';
import { RelevantAlertsPanel } from './AlertsPanel';
import { AttentionPanel } from './AttentionPanel';
import { DataBanner } from './DataSource';
import { AlertDialog, EscalateDialog, IncidentDialog, RequestDialog } from './Dialogs';
import { EscalationsPanel } from './EscalationsPanel';
import { MyIncidentsPanel } from './IncidentsPanel';
import { MemberHeader } from './MemberHeader';
import { QuickNav } from './QuickNav';
import { MyRequestsPanel } from './RequestsPanel';
import { TeamChatPanel } from './TeamChatPanel';
import { TeamResourcesPanel } from './TeamPanel';

/**
 * Team Member Dashboard (route "/", shown instead of the Coordinator Dashboard when the role is "team member").
 * It shows only what is assigned to the member's team and offers only the actions a team member may take: post updates, move their own
 * incident or request forward one step, chat with their team and escalate. Everything else is a coordinator decision.
 *
 * Navigation lives in the URL so every view can be linked and the Back button works:
 *   ?incident=INC-2418  ?request=10472  ?alert=ALR-118  ?escalate=1[&for=INC-2418]
 * An id that is not assigned to this member (a stale link, or someone else's incident) opens nothing and shows a notice instead.
 */
export function TeamMemberDashboard() {
  const view = useTeamMember();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const [notice, setNotice] = useState<{ tone: 'safe' | 'warning'; text: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((tone: 'safe' | 'warning', text: string) => {
    setNotice({ tone, text }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setNotice(null), 7000);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onResult = useCallback((r: ActionResult) => say(r.ok ? 'safe' : 'warning', r.ok ? r.message : r.error), [say]);

  const communityId = view.community.id;
  // A different community is a different dashboard: close anything that was open for the old one.
  // (Not on first render: that would wipe a deep link such as ?incident=INC-2418.)
  const shownCommunity = useRef(communityId);
  useEffect(() => {
    if (shownCommunity.current === communityId) return;
    shownCommunity.current = communityId;
    setParams({}, { replace: true }); setNotice(null);
  }, [communityId, setParams]);

  const incidentParam = params.get('incident'); const requestParam = params.get('request'); const alertParam = params.get('alert');
  const escalating = params.get('escalate') === '1'; const escalateFor = params.get('for') ?? undefined;

  const incident = useMemo(() => view.incidents.find((i) => i.id === incidentParam) ?? null, [view.incidents, incidentParam]);
  const request = useMemo(() => view.requests.find((r) => String(r.id) === requestParam) ?? null, [view.requests, requestParam]);
  const alert = useMemo(() => view.alerts.find((a) => a.alert.id === alertParam) ?? null, [view.alerts, alertParam]);
  const missing = !view.loading && ((incidentParam && !incident && `Incident ${incidentParam}`) || (requestParam && !request && `Help request ${requestParam}`) || (alertParam && !alert && `Alert ${alertParam}`) || null);

  const open = (key: string, value: string) => setParams({ [key]: value });
  const close = () => setParams({});
  const tasks = useMemo(() => view.tasksFor(now), [view, now]);

  const onTask = (t: Task) => {
    switch (t.target.type) {
      case 'incident': return open('incident', t.target.id);
      case 'request': return open('request', t.target.id);
      case 'alert': return open('alert', t.target.id);
      case 'chat': return goToPanel('tm-chat');
      case 'status': return onResult(view.changeStatus('start_duty'));
    }
  };

  if (!view.ctx) {
    return (
      <PageContainer width="wide" title="Team Member Dashboard" description="What is assigned to your team, what needs attention and how to reach the coordinator.">
        <div className="ops tm" data-source={DATA_SOURCE}><DataBanner />
          <EmptyState level={2} icon={<Users size={28} />} title={view.hasTeams ? 'No team is linked to this account' : 'No response teams in this community'}
            description={view.hasTeams ? 'This signed-in account is not linked to a response team. Ask your coordinator to assign the account; no other team member’s assignments are shown.' : 'Team members appear here once the coordinator has created a response team.'} /></div>
      </PageContainer>
    );
  }

  const { data } = view;
  return (
    <PageContainer width="wide" title="Team Member Dashboard" description="Only what is assigned to your team. Post updates, talk to your team and escalate to the coordinator when you need a decision.">
      <div className="ops tm" data-source={DATA_SOURCE}>
        <DataBanner />
        {notice && <EmergencyBanner status={notice.tone} title={notice.tone === 'safe' ? 'Done' : 'Not done'} onDismiss={() => setNotice(null)}>{notice.text}</EmergencyBanner>}
        {missing && (
          <EmergencyBanner status="warning" title="Not available to you" onDismiss={close}>
            {missing} is not assigned to your team, or it is no longer open. You can only open items assigned to you. <Link to="?escalate=1">Escalate to the coordinator</Link> if you think this is a mistake.
          </EmergencyBanner>
        )}

        <MemberHeader view={view} mode={data.mode} situation={data.situation} now={now} onStatus={(a) => onResult(view.changeStatus(a))} />
        <QuickNav incidents={view.incidents.length} requests={view.requests.length} alerts={view.alerts.length} unread={view.unreadChat.length}
          disabled={view.loading} onEscalate={() => open('escalate', '1')} />

        <div className="tm-grid">
          <div className="tm-area tm-area--attention"><AttentionPanel tasks={tasks} now={now} loading={view.loading} onOpen={onTask} /></div>
          <div className="tm-area tm-area--incidents"><MyIncidentsPanel incidents={view.incidents} shelter={view.shelter} teamName={view.ctx.team?.name} now={now} loading={view.loading} /></div>
          <div className="tm-area tm-area--requests"><MyRequestsPanel requests={view.requests} now={now} loading={view.loading} onAdvance={(r) => onResult(view.advanceRequest(r))} /></div>
          <div className="tm-area tm-area--alerts"><RelevantAlertsPanel alerts={view.alerts} total={data.alerts.length} now={now} loading={view.loading} /></div>
          <div className="tm-area tm-area--chat"><TeamChatPanel view={view} now={now} loading={view.loading} onResult={onResult} /></div>
          <div className="tm-area tm-area--team"><TeamResourcesPanel view={view} loading={view.loading} /></div>
          <div className="tm-area tm-area--activity">
            <ActivityTimeline activity={view.activity} now={now} loading={view.loading} />
            <EscalationsPanel items={view.myEscalations} now={now} />
          </div>
        </div>
      </div>

      <IncidentDialog incident={incident} view={view} now={now} onClose={close} onResult={onResult} onEscalate={(id) => setParams({ escalate: '1', for: id })} />
      <RequestDialog request={request} now={now} onClose={close} onAdvance={(r) => onResult(view.advanceRequest(r))} />
      <AlertDialog item={alert} now={now} onClose={close} />
      <EscalateDialog open={escalating} incidentId={escalateFor} view={view} onClose={close} onResult={onResult} />
    </PageContainer>
  );
}
