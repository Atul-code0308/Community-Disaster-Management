import { OctagonAlert } from 'lucide-react';
import type { Message } from '@/data/commsTypes';
import { cn } from '@/lib/cn';
import { AUDIENCE_LABEL, stamp } from '@/lib/commsCore';
import { AttachmentChip, LocationCard, PriorityBadge } from './parts';

/** One message. EMERGENCY gets a red banner header, a heavy border and larger text so it cannot be mistaken for routine chatter. */
export function MessageBubble({ m, now }: { m: Message; now: number }) {
  if (m.system) return <li className="msg msg--system"><p>{m.body}</p></li>;
  const mine = m.sender.id === 'me';
  return (
    <li className={cn('msg', `msg--${m.priority}`, mine && 'msg--mine')} data-priority={m.priority} data-testid="message">
      {m.priority === 'emergency' && <p className="msg__alert"><OctagonAlert size={18} aria-hidden="true" />Emergency message</p>}
      <div className="msg__meta">
        <span className="msg__sender">{mine ? 'You' : m.sender.name}</span>
        <span className="msg__role">{m.sender.role}</span>
        <PriorityBadge priority={m.priority} size="sm" />
        <time className="msg__time" dateTime={m.at.toISOString()} title={m.at.toLocaleString()}>{stamp(m.at, now)}</time>
      </div>
      {m.body && <p className="msg__body">{m.body}</p>}
      {m.location && <LocationCard loc={m.location} />}
      {m.attachments.length > 0 && <ul className="msg__files" aria-label="Attachments">{m.attachments.map((a) => <li key={a.name}><AttachmentChip a={a} /></li>)}</ul>}
      {m.audience && <p className="msg__aud">Broadcast to {AUDIENCE_LABEL[m.audience].toLowerCase()} · {m.recipients ?? 0} recipient{m.recipients === 1 ? '' : 's'} (simulated)</p>}
    </li>
  );
}
