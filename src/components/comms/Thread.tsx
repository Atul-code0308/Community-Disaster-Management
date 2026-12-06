import { Fragment, useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';
import type { BroadcastAudience, Message } from '@/data/commsTypes';
import { KIND_LABEL, type ConversationView, type Draft } from '@/lib/commsCore';
import type { Place } from '@/lib/commsPlaces';
import type { SendResult } from '@/store/CommsStore';
import { Composer } from './Composer';
import { MessageBubble } from './MessageBubble';
import { KIND_ICON } from './parts';

interface Props {
  conv: ConversationView;
  messages: Message[];
  /** Id of the first message that was unread when the conversation was opened. */
  newFromId?: string;
  now: number;
  recipients: string;
  places: Place[];
  narrow: boolean;
  link?: { to: string; label: string };
  audience?: { value: BroadcastAudience; counts: Record<BroadcastAudience, number>; onChange: (a: BroadcastAudience) => void };
  onBack: () => void;
  onSend: (draft: Draft) => SendResult;
}

export function Thread({ conv, messages, newFromId, now, recipients, places, narrow, link, audience, onBack, onSend }: Props) {
  const log = useRef<HTMLUListElement>(null);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [conv.id, messages.length]);
  const Icon = KIND_ICON[conv.kind];
  return (
    <section className="th" aria-label={`Conversation: ${conv.title}`}>
      <header className="th__head">
        {narrow && <Button size="sm" variant="ghost" leadingIcon={<ArrowLeft size={16} aria-hidden="true" />} onClick={onBack}>Conversations</Button>}
        <span className="th__icon" aria-hidden="true"><Icon size={20} /></span>
        <div className="th__title"><h2>{conv.title}</h2><p>{KIND_LABEL[conv.kind]} · {conv.subtitle}</p></div>
        {link && <Link className="btn btn--secondary btn--sm" to={link.to}>{link.label}</Link>}
      </header>
      <ul className="th__log" ref={log} role="log" aria-live="polite" aria-label="Messages" tabIndex={0}>
        {messages.length === 0 && <li className="th__empty">No messages yet. Write the first one below.</li>}
        {messages.map((m) => (
          <Fragment key={m.id}>
            {m.id === newFromId && <li className="th__new" aria-label="New messages start here"><span>New messages</span></li>}
            <MessageBubble m={m} now={now} />
          </Fragment>
        ))}
      </ul>
      <Composer key={conv.id} recipients={recipients} places={places} audience={audience} onSend={onSend} />
    </section>
  );
}
