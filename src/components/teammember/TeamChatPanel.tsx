import { useState } from 'react';
import { Megaphone, MessageSquare } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Select, Textarea } from '@/components/ui';
import { PriorityBadge } from '@/components/comms/parts';
import { PanelBody } from '@/components/dashboard/PanelState';
import type { MessagePriority } from '@/data/commsTypes';
import { MEMBER_PRIORITIES, type ActionResult, type TeamMemberView } from '@/hooks/useTeamMember';
import { MAX_BODY, PRIORITY_META } from '@/lib/commsCore';
import { clockTime, relativeTime } from '@/lib/time';
import { SourceTag } from './DataSource';

const SHOWN = 5;
interface Props { view: TeamMemberView; now: number; loading?: boolean; onResult: (r: ActionResult) => void }

/** The member's own team chat (last messages + a composer), and the latest broadcast from the coordinator. Other conversations are not shown. */
export function TeamChatPanel({ view, now, loading, onResult }: Props) {
  const [text, setText] = useState('');
  const [priority, setPriority] = useState<MessagePriority>('normal');
  const [error, setError] = useState<string>();
  const { chat, unreadChat, broadcast, ctx } = view;
  const last = chat.slice(-SHOWN);
  const latestBroadcast = broadcast[broadcast.length - 1];

  const send = () => {
    const res = view.sendChat(text, priority);
    if (res.ok) { setText(''); setError(undefined); setPriority('normal'); } else setError(res.error);
    onResult(res);
  };

  return (
    <Card id="tm-chat" tabIndex={-1} className="panel-focus" title="Team communications" actions={<SourceTag />}
      description={loading ? undefined : ctx?.team ? `${ctx.team.name} chat${unreadChat.length ? ` · ${unreadChat.length} unread` : ''}` : undefined}>
      <PanelBody loading={loading} rows={3} label="Loading messages…">
        {!ctx?.team ? (
          <EmptyState icon={<MessageSquare size={26} />} title="No team chat yet" description="Your team chat opens when you are added to a response team." />
        ) : (
          <div className="tm-chat">
            {latestBroadcast && (
              <div className="tm-broadcast" role="note" aria-label="Latest broadcast from the coordinator">
                <p className="tm-broadcast__head"><Megaphone size={16} aria-hidden="true" /> Latest broadcast <PriorityBadge priority={latestBroadcast.priority} size="sm" /><span className="tm-msg__time">{relativeTime(latestBroadcast.at, now)}</span></p>
                <p>{latestBroadcast.body}</p>
              </div>
            )}
            {unreadChat.length > 0 && <div className="tm-chat__unread"><Badge tone="info">{unreadChat.length} unread</Badge><button type="button" className="linkish" onClick={view.markChatRead}>Mark all read</button></div>}
            {last.length === 0 ? <p className="tm-empty">No messages yet. Say hello to your team below.</p> : (
              <ol className="tm-msgs" aria-label="Recent team messages">
                {last.map((m) => (
                  <li key={m.id} className={`tm-msg${m.sender.id === ctx.volunteer.id ? ' tm-msg--own' : ''}${m.priority === 'urgent' || m.priority === 'emergency' ? ' tm-msg--urgent' : ''}`}>
                    <p className="tm-msg__head"><strong>{m.sender.id === ctx.volunteer.id ? 'You' : m.sender.name}</strong>
                      {m.sender.id === 'me' && <span className="chip">Coordinator</span>}
                      {m.priority !== 'normal' && <PriorityBadge priority={m.priority} size="sm" />}
                      <time className="tm-msg__time" dateTime={m.at.toISOString()} title={clockTime(m.at)}>{relativeTime(m.at, now)}</time></p>
                    <p className="tm-msg__body">{m.body}</p>
                  </li>
                ))}
              </ol>
            )}
            <div className="tm-compose">
              <Textarea label="Message your team" rows={2} value={text} maxLength={MAX_BODY} onChange={(e) => { setText(e.target.value); setError(undefined); }} error={error}
                hint={`Only your team and the coordinator see this. ${PRIORITY_META[priority].hint}.`} />
              <div className="tm-compose__row">
                <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as MessagePriority)} options={MEMBER_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label }))} />
                <Button variant="primary" onClick={send} disabled={!text.trim()}>Send to team</Button>
              </div>
            </div>
          </div>
        )}
      </PanelBody>
    </Card>
  );
}
