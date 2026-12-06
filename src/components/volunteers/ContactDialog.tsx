import { useEffect, useRef, useState } from 'react';
import { MessageSquare, PhoneCall } from 'lucide-react';
import { Button, EmergencyBanner, Modal, Select, Textarea } from '@/components/ui';
import { MESSAGE_PRIORITIES, type MessagePriority } from '@/data/commsTypes';
import type { Volunteer } from '@/data/volunteerTypes';
import { PRIORITY_META } from '@/lib/commsCore';
import { STATUS_LABEL } from '@/lib/volunteerCore';
import { VolunteerStatusBadge } from './badges';

interface Props {
  volunteer: Volunteer | null;
  onClose: () => void;
  /** Sends into the volunteer's direct conversation. Returns an error text, or null on success. */
  onSend: (v: Volunteer, priority: MessagePriority, body: string) => string | null;
  onOpenConversation: (v: Volunteer) => void;
}

/** Quick contact: a message into the Communication Center, or a simulated call. Numbers are shown as text; no call is ever placed. */
export function ContactDialog({ volunteer, onClose, onSend, onOpenConversation }: Props) {
  return (
    <Modal open={volunteer !== null} onClose={onClose} size="md" title={volunteer ? `Contact ${volunteer.name}` : 'Contact'}
      description="Messages go to the Communication Center demo. No SMS, call or e-mail is sent.">
      {volunteer && <ContactForm key={volunteer.id} v={volunteer} onClose={onClose} onSend={onSend} onOpenConversation={onOpenConversation} />}
    </Modal>
  );
}

function ContactForm({ v, onClose, onSend, onOpenConversation }: Omit<Props, 'volunteer'> & { v: Volunteer }) {
  const [priority, setPriority] = useState<MessagePriority>('normal');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<{ priority: MessagePriority } | null>(null);
  const [calling, setCalling] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const send = () => {
    const err = onSend(v, priority, body);
    if (err) { setError(err); return; }
    setSent({ priority });
  };
  const call = () => { setCalling(true); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setCalling(false), 4000); };

  if (sent) {
    return (
      <div className="vdlg">
        <EmergencyBanner status="safe" title="Message sent (demo)">
          Sent to {v.name} as {PRIORITY_META[sent.priority].label}. {v.status === 'offline' ? 'They are offline, so it will wait until they are back.' : 'A simulated reply will appear in the conversation in a moment.'}
        </EmergencyBanner>
        <div className="vdlg__foot">
          <Button onClick={onClose}>Done</Button>
          <Button variant="primary" leadingIcon={<MessageSquare size={16} aria-hidden="true" />} onClick={() => { onOpenConversation(v); onClose(); }}>Open conversation</Button>
        </div>
      </div>
    );
  }

  return (
    <form className="vdlg" onSubmit={(e) => { e.preventDefault(); send(); }} noValidate>
      <div className="vdlg__who">
        <VolunteerStatusBadge status={v.status} size="sm" />
        <dl className="vdlg__contact">
          <div><dt>Phone</dt><dd>{v.phone}</dd></div>
          <div><dt>E-mail</dt><dd>{v.email}</dd></div>
        </dl>
      </div>
      {v.status === 'offline' && <EmergencyBanner status="warning" title={`${v.name} is ${STATUS_LABEL.offline.toLowerCase()}`}>Messages are kept and shown when they are back online (simulated).</EmergencyBanner>}
      <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as MessagePriority)}
        options={MESSAGE_PRIORITIES.map((p) => ({ value: p, label: `${PRIORITY_META[p].label} — ${PRIORITY_META[p].hint}` }))} />
      <Textarea label="Message" required rows={4} maxLength={1000} value={body} onChange={(e) => { setBody(e.target.value); setError(undefined); }} error={error} placeholder={`Message to ${v.name.split(' ')[0]}…`} />
      {calling && <p className="vdlg__call" role="status">Calling {v.name} at {v.phone} (simulated). No call is placed.</p>}
      <div className="vdlg__foot">
        <Button leadingIcon={<PhoneCall size={16} aria-hidden="true" />} onClick={call}>Simulate call</Button>
        <Button type="submit" variant="primary" leadingIcon={<MessageSquare size={16} aria-hidden="true" />}>Send message</Button>
      </div>
    </form>
  );
}
