import { useState } from 'react';
import { Button, FileInput, Modal, Select, Textarea } from '@/components/ui';
import type { BroadcastAudience, MessagePriority, SharedLocation } from '@/data/commsTypes';
import { BROADCAST_AUDIENCES } from '@/data/commsTypes';
import { AUDIENCE_LABEL, MAX_BODY } from '@/lib/commsCore';
import type { Place } from '@/lib/commsPlaces';
import { toMeta } from '@/lib/files';
import type { SendResult } from '@/store/CommsStore';
import { COMMS_ACCEPT, COMMS_ACCEPT_LABEL, isAllowedFile } from './Composer';
import { PriorityPicker } from './PriorityPicker';

interface Props {
  open: boolean;
  places: Place[];
  counts: Record<BroadcastAudience, number>;
  onClose: () => void;
  onSend: (draft: { body: string; priority: MessagePriority; attachments: ReturnType<typeof toMeta>; location?: SharedLocation }, audience: BroadcastAudience) => SendResult;
}

export function BroadcastDialog({ open, places, counts, onClose, onSend }: Props) {
  return (
    <Modal open={open} onClose={onClose} size="md" title="New broadcast" description="One message to a group of volunteers. Simulated: nobody is actually notified.">
      {open && <Form places={places} counts={counts} onClose={onClose} onSend={onSend} />}
    </Modal>
  );
}

function Form({ places, counts, onClose, onSend }: Omit<Props, 'open'>) {
  const [audience, setAudience] = useState<BroadcastAudience>('all');
  const [priority, setPriority] = useState<MessagePriority>('important');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [placeKey, setPlaceKey] = useState('');
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string>();
  const n = counts[audience];
  const emergency = priority === 'emergency';

  const submit = () => {
    if (emergency && !ack) { setError('Tick the box to confirm this is an emergency.'); return; }
    const res = onSend({ body, priority, attachments: toMeta(files), location: places.find((p) => p.key === placeKey)?.location }, audience);
    if (!res.ok) { setError(res.error); return; }
    onClose();
  };

  return (
    <form className="vdlg" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <Select label="Send to" value={audience} onChange={(e) => { setAudience(e.target.value as BroadcastAudience); setError(undefined); }}
        options={BROADCAST_AUDIENCES.map((a) => ({ value: a, label: `${AUDIENCE_LABEL[a]} (${counts[a]})` }))} />
      <PriorityPicker name="broadcast-priority" legend="Broadcast priority" value={priority} onChange={(p) => { setPriority(p); setAck(false); setError(undefined); }} />
      <Textarea label="Message" required rows={4} maxLength={MAX_BODY + 200} value={body} onChange={(e) => { setBody(e.target.value); setError(undefined); }} placeholder="What do volunteers need to know or do?" />
      <FileInput label="Attachments (optional)" files={files} onChange={setFiles} accept={COMMS_ACCEPT} test={isAllowedFile} acceptLabel={COMMS_ACCEPT_LABEL} />
      <Select label="Include a location (optional)" value={placeKey} onChange={(e) => setPlaceKey(e.target.value)} placeholder="No location" options={places.map((p) => ({ value: p.key, label: p.option }))} />
      {emergency && (
        <label className="check"><input type="checkbox" checked={ack} onChange={(e) => { setAck(e.target.checked); setError(undefined); }} /><span>Send as EMERGENCY to {n} {n === 1 ? 'person' : 'people'}. I confirm there is a risk to life or safety.</span></label>
      )}
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="vdlg__foot"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant={emergency ? 'danger' : 'primary'}>{emergency ? 'Send EMERGENCY broadcast' : 'Send broadcast'}</Button></div>
    </form>
  );
}
