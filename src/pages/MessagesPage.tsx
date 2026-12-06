import {incidentDemoMode} from '@/lib/incidentBackend';
import LiveMessages from '@/components/comms/LiveMessages';
import {useAuth} from '@/layout/AuthContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Megaphone, MessageSquarePlus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button, EmergencyBanner } from '@/components/ui';
import { BroadcastDialog } from '@/components/comms/BroadcastDialog';
import { ConversationList } from '@/components/comms/ConversationList';
import { NewChatDialog } from '@/components/comms/NewChatDialog';
import { Thread } from '@/components/comms/Thread';
import { BROADCAST_AUDIENCES, type BroadcastAudience } from '@/data/commsTypes';
import { useMatrix } from '@/hooks/useMatrix';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import {
  audienceVolunteers, AUDIENCE_LABEL, buildConversations, convId, parseConvId, unreadMessages, type Draft, type IncidentRef, type ListTab,
} from '@/lib/commsCore';
import { placesFor } from '@/lib/commsPlaces';
import { useComms } from '@/store/CommsStore';
import { useVolunteers } from '@/store/VolunteerStore';

/**
 * Emergency Communication Center — team, incident, direct and broadcast conversations with four message priorities,
 * attachments and location sharing. Mock / in-memory: no real SMS, radio or e-mail; a reload resets it.
 * Team chats come from the Volunteers page's teams, incident chats from the Response Matrix's incidents.
 * Deep link: /messages?c=<conversation id>.
 */
function DemoMessagesPage() {
  const { community } = useCommunity();
  const comms = useComms();
  const { volunteers, teams } = useVolunteers();
  const { incidents } = useMatrix(community.id);
  const [params, setParams] = useSearchParams();
  const narrow = useMediaQuery('(max-width: 899px)');
  const now = useNow(30_000);
  const [tab, setTab] = useState<ListTab>('all');
  const [query, setQuery] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [audience, setAudience] = useState<BroadcastAudience>('all');
  const [auto, setAuto] = useState<string | null>(null);
  const [newFrom, setNewFrom] = useState<{ conv: string; id: string } | null>(null);

  const incidentRefs = useMemo<IncidentRef[]>(() => incidents.map((i) => ({ id: i.id, type: i.type, location: i.location })), [incidents]);
  const all = useMemo(() => buildConversations({ communityId: community.id, state: comms.state, teams, volunteers, incidents: incidentRefs }),
    [community.id, comms.state, teams, volunteers, incidentRefs]);
  const places = useMemo(() => placesFor(community.id), [community.id]);
  const counts = useMemo(() => Object.fromEntries(BROADCAST_AUDIENCES.map((a) => [a, audienceVolunteers(a, volunteers, teams).length])) as Record<BroadcastAudience, number>, [volunteers, teams]);

  // Deep link to a conversation that has no messages yet (e.g. a direct chat): create it once the entity is known to exist.
  const requested = params.get('c');
  useEffect(() => {
    if (!requested || all.some((c) => c.id === requested)) return;
    const p = parseConvId(requested);
    const known = p?.kind === 'volunteer' ? volunteers.some((v) => v.id === p.ref) : p?.kind === 'incident' ? incidentRefs.some((i) => i.id === p.ref) : false;
    if (known) comms.open(requested);
  }, [requested, all, volunteers, incidentRefs, comms]);

  // With no conversation chosen, desktop opens the top one once and then keeps it (the list re-sorts as messages are read).
  useEffect(() => { if (!requested && !narrow && !auto && all[0]) setAuto(all[0].id); }, [requested, narrow, auto, all]);
  const activeId = requested && all.some((c) => c.id === requested) ? requested : narrow ? null : (auto && all.some((c) => c.id === auto) ? auto : null);
  const active = all.find((c) => c.id === activeId) ?? null;

  // Opening a conversation marks it read; remember where the unread part started so the thread can show a divider.
  useEffect(() => {
    comms.setActive(activeId);
    if (!activeId) { setNewFrom(null); return; }
    const first = unreadMessages(comms.state, activeId)[0];
    setNewFrom(first ? { conv: activeId, id: first.id } : null);
    comms.markRead(activeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);
  useEffect(() => () => comms.setActive(null), [comms.setActive]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = useCallback((id: string) => { setAuto(id); setParams({ c: id }, { replace: !narrow }); }, [setParams, narrow]);
  const back = () => setParams({});
  const lastCommunity = useRef(community.id);
  useEffect(() => {
    if (lastCommunity.current === community.id) return; // only when the community actually changes
    lastCommunity.current = community.id;
    setTab('all'); setQuery(''); setAuto(null);
  }, [community.id]);

  /* ----- what the open conversation looks like ----- */
  const parsed = active ? parseConvId(active.id) : null;
  const recipients = (() => {
    if (!active || !parsed) return '';
    if (parsed.kind === 'team') { const n = teams.find((t) => t.id === parsed.ref)?.memberIds.length ?? 0; return `${n} volunteers`; }
    if (parsed.kind === 'volunteer') return volunteers.find((v) => v.id === parsed.ref)?.name ?? 'volunteer';
    if (parsed.kind === 'incident') { const n = volunteers.filter((v) => v.assignment?.refId === parsed.ref).length; return n ? `${n} assigned volunteer${n === 1 ? '' : 's'} and coordinators` : 'coordinators'; }
    return `${counts[audience]} ${AUDIENCE_LABEL[audience].toLowerCase()}`;
  })();
  const link = parsed?.kind === 'incident' ? { to: '/response-matrix', label: 'Open Response Matrix' } : parsed?.kind === 'team' || parsed?.kind === 'volunteer' ? { to: '/volunteers', label: 'Open Volunteers' } : undefined;

  const send = (d: Draft) => (parsed?.kind === 'broadcast' ? comms.broadcast(d, audience) : comms.send(active!.id, d));
  const emergencyElsewhere = comms.unread.emergencyCount > 0 && comms.unread.emergencyConv !== activeId;

  return (
    <PageContainer width="wide" title="Messages" description={`Team, incident and volunteer communication for ${community.name}.`}
      actions={<>
        <Button leadingIcon={<MessageSquarePlus size={18} aria-hidden="true" />} onClick={() => setStarting(true)}>New conversation</Button>
        <Button variant="primary" leadingIcon={<Megaphone size={18} aria-hidden="true" />} onClick={() => setBroadcasting(true)}>New broadcast</Button>
      </>}>
      <div className="cc">
        <EmergencyBanner status="info" title="Demo data">Messages are simulated and kept only in this browser session. No SMS, radio, call or e-mail is sent, and attachments are not uploaded.</EmergencyBanner>
        {emergencyElsewhere && (
          <EmergencyBanner status="critical" title={`${comms.unread.emergencyCount} unread EMERGENCY message${comms.unread.emergencyCount === 1 ? '' : 's'}`}
            action={<Button variant="danger" onClick={() => pick(comms.unread.emergencyConv!)}>Open now</Button>}>Read these first.</EmergencyBanner>
        )}
        <div className="cc__panes">
          {(!narrow || !active) && <ConversationList all={all} activeId={activeId} tab={tab} query={query} now={now} onTab={setTab} onQuery={setQuery} onPick={pick} />}
          {(!narrow || active) && (active
            ? <Thread conv={active} messages={comms.state.messages[active.id] ?? []} newFromId={newFrom?.conv === active.id ? newFrom.id : undefined} now={now} recipients={recipients}
                places={places} narrow={narrow} link={link} onBack={back} onSend={send}
                audience={parsed?.kind === 'broadcast' ? { value: audience, counts, onChange: setAudience } : undefined} />
            : <section className="th th--empty"><p>Select a conversation.</p></section>)}
        </div>
      </div>

      <BroadcastDialog open={broadcasting} places={places} counts={counts} onClose={() => setBroadcasting(false)}
        onSend={(d, a) => { const res = comms.broadcast(d, a); if (res.ok) pick(convId.broadcast(community.id)); return res; }} />
      <NewChatDialog open={starting} incidents={incidentRefs} volunteers={volunteers} onClose={() => setStarting(false)} onStart={(id) => { comms.open(id); pick(id); }} />
    </PageContainer>
  );
}

export default function MessagesPage(){const {session,membership}=useAuth();return incidentDemoMode?<DemoMessagesPage/>:<LiveMessages key={`${session?.user.id}:${membership?.community_id}:${session?.access_token}`}/>;}
