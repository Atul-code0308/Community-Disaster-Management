import { useRef, useState, type KeyboardEvent } from 'react';
import { ClipboardList, LifeBuoy, TriangleAlert } from 'lucide-react';
import { HelpRequestDetail } from '@/components/help/HelpRequestDetail';
import { HelpWizard } from '@/components/help/HelpWizard';
import { MyRequests } from '@/components/help/MyRequests';
import { EmergencyContactPanel } from '@/components/account/EmergencyContactPanel';
import { PublicHelpExperience } from '@/components/help/PublicHelpExperience';
import { cn } from '@/lib/cn';
import { isOpen } from '@/lib/help';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { useResponseStore } from '@/store/ResponseStore';

type View = 'new' | 'mine';

/**
 * REQUEST HELP — a simple, mobile-first assistance flow (simulated; not connected to any emergency service).
 *  New request: 8-step wizard → confirmation with live status.   My requests: previous + current requests, tap for details.
 * Both views stay mounted (hidden) so a half-finished request is not lost when the resident peeks at My requests.
 */
export default function RequestHelpPage({ publicOnly = false }: { publicOnly?: boolean }) {
  const { community } = useCommunity();
  const { helpRequests, submitHelp, advanceHelpRequest } = useResponseStore();
  const [view, setView] = useState<View>('new');
  const [justSentId, setJustSentId] = useState<number | null>(null);   // confirmation shown on "New request"
  const [openId, setOpenId] = useState<number | null>(null);           // detail shown on "My requests"
  const [wizardKey, setWizardKey] = useState(0);                       // bump => fresh, empty wizard
  const tabs = useRef<Record<View, HTMLButtonElement | null>>({ new: null, mine: null });

  if(publicOnly)return <PublicHelpExperience/>;

  const justSent = helpRequests.find((r) => r.id === justSentId) ?? null;
  const opened = helpRequests.find((r) => r.id === openId) ?? null;
  const openCount = helpRequests.filter(isOpen).length;
  const top = () => window.scrollTo({ top: 0 });

  const startNew = () => { setJustSentId(null); setWizardKey((k) => k + 1); setView('new'); top(); };
  const choose = (v: View) => { setView(v); if (v === 'mine') setOpenId(null); top(); };
  const onTabKey = (e: KeyboardEvent, v: View) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); const n: View = v === 'new' ? 'mine' : 'new'; choose(n); tabs.current[n]?.focus();
  };

  return (
    <PageContainer title="Request Help">
      <div className="help-page">
        {publicOnly && <div className="public-help-intro"><LifeBuoy size={23} aria-hidden="true" /><div><strong>Emergency help request</strong><span>No account or password is needed. This demo form does not contact emergency services.</span></div></div>}
        {publicOnly&&<EmergencyContactPanel residentMode/>}
        <p className="help-safety" role="note">
          <TriangleAlert size={20} aria-hidden="true" />
          <span><strong>In immediate danger? Call your local emergency number first.</strong> Demo only: requests for {community.name} are simulated and not sent to real services.</span>
        </p>

        {!publicOnly && <div className="help-tabs" role="tablist" aria-label="Request Help sections">
          <button type="button" role="tab" id="help-tab-new" aria-controls="help-panel-new" aria-selected={view === 'new'} tabIndex={view === 'new' ? 0 : -1}
            ref={(el) => { tabs.current.new = el; }} className={cn('help-tabs__tab', view === 'new' && 'is-active')} onClick={() => choose('new')} onKeyDown={(e) => onTabKey(e, 'new')}>
            <LifeBuoy size={22} aria-hidden="true" />New request
          </button>
          <button type="button" role="tab" id="help-tab-mine" aria-controls="help-panel-mine" aria-selected={view === 'mine'} tabIndex={view === 'mine' ? 0 : -1}
            ref={(el) => { tabs.current.mine = el; }} className={cn('help-tabs__tab', view === 'mine' && 'is-active')} onClick={() => choose('mine')} onKeyDown={(e) => onTabKey(e, 'mine')}>
            <ClipboardList size={22} aria-hidden="true" />My requests
            {helpRequests.length > 0 && <span className="tabs__count" aria-label={`${openCount} open of ${helpRequests.length} requests`}>{openCount > 0 ? openCount : helpRequests.length}</span>}
          </button>
        </div>}

        <div role="tabpanel" id="help-panel-new" aria-labelledby="help-tab-new" hidden={view !== 'new'}>
          {justSent ? (
            <HelpRequestDetail request={justSent} justSubmitted onAdvance={advanceHelpRequest} onNew={startNew} backLabel={publicOnly ? 'Submit another request' : 'View my requests'}
              onBack={() => { if (publicOnly) startNew(); else { setOpenId(justSent.id); setView('mine'); top(); } }} />
          ) : (
            <HelpWizard key={`${wizardKey}-${community.id}`} communityId={community.id} communityName={community.name} onSubmit={submitHelp}
              onSubmitted={(r) => { setJustSentId(r.id); top(); }} />
          )}
        </div>

        {!publicOnly && <div role="tabpanel" id="help-panel-mine" aria-labelledby="help-tab-mine" hidden={view !== 'mine'}>
          {opened ? (
            <HelpRequestDetail request={opened} onAdvance={advanceHelpRequest} onNew={startNew} backLabel="Back to my requests" onBack={() => { setOpenId(null); top(); }} />
          ) : (
            <MyRequests requests={helpRequests} onOpen={(id) => { setOpenId(id); top(); }} onNew={startNew} />
          )}
        </div>}
      </div>
    </PageContainer>
  );
}
