import { useRef, useState } from 'react';
import { MapPin, Paperclip, Send, X } from 'lucide-react';
import { Button } from '@/components/ui';
import type { BroadcastAudience, MessagePriority, SharedLocation } from '@/data/commsTypes';
import { BROADCAST_AUDIENCES } from '@/data/commsTypes';
import { AUDIENCE_LABEL, MAX_BODY, PRIORITY_META, type Draft } from '@/lib/commsCore';
import type { Place } from '@/lib/commsPlaces';
import { formatBytes, MAX_FILES, MAX_FILE_BYTES, toMeta, validateFiles } from '@/lib/files';
import type { SendResult } from '@/store/CommsStore';
import { LocationDialog } from './LocationDialog';
import { AttachmentChip, LocationCard } from './parts';
import { PriorityPicker } from './PriorityPicker';

export const COMMS_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv';
export const COMMS_ACCEPT_LABEL = 'Images, PDF, Word, Excel, text or CSV';
export const isAllowedFile = (f: File) => f.type.startsWith('image/') || /\.(pdf|docx?|xlsx?|txt|csv)$/i.test(f.name);

interface Props {
  /** Who will receive it, e.g. "8 volunteers". */
  recipients: string;
  places: Place[];
  /** Broadcast conversations choose an audience here. */
  audience?: { value: BroadcastAudience; counts: Record<BroadcastAudience, number>; onChange: (a: BroadcastAudience) => void };
  onSend: (draft: Draft) => SendResult;
  onSent?: () => void;
}

export function Composer({ recipients, places, audience, onSend, onSent }: Props) {
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<MessagePriority>('normal');
  const [files, setFiles] = useState<File[]>([]);
  const [location, setLocation] = useState<SharedLocation | undefined>();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [picking, setPicking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const draft = (): Draft => ({ body, priority, attachments: toMeta(files), location });
  const doSend = () => {
    const res = onSend(draft());
    if (!res.ok) { setError(res.error); setConfirming(false); return; }
    setBody(''); setFiles([]); setLocation(undefined); setError(undefined); setConfirming(false); setPriority('normal');
    onSent?.();
  };
  const trySend = () => {
    if (priority === 'emergency') {
      if (!body.trim() && files.length === 0 && !location) { setError('Write a message, attach a file or share a location.'); return; }
      setError(undefined); setConfirming(true); return;
    }
    doSend();
  };
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const res = validateFiles(files, Array.from(list), isAllowedFile, COMMS_ACCEPT_LABEL);
    setFiles(res.files); setError(res.error);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <>
    <form className={`cmp cmp--${priority}`} onSubmit={(e) => { e.preventDefault(); trySend(); }} aria-label="Write a message" noValidate>
      <div className="cmp__row">
        <PriorityPicker name="composer-priority" value={priority} onChange={(p) => { setPriority(p); setConfirming(false); }} />
        {audience && (
          <label className="cmp__aud">
            <span>To</span>
            <select className="control control--select" value={audience.value} onChange={(e) => audience.onChange(e.target.value as BroadcastAudience)} aria-label="Broadcast audience">
              {BROADCAST_AUDIENCES.map((a) => <option key={a} value={a}>{AUDIENCE_LABEL[a]} ({audience.counts[a]})</option>)}
            </select>
          </label>
        )}
      </div>

      <label className="sr-only" htmlFor="composer-body">Message</label>
      <textarea id="composer-body" className="control control--area cmp__text" rows={2} maxLength={MAX_BODY + 200} value={body} placeholder={`Message ${recipients}…`}
        onChange={(e) => { setBody(e.target.value); setError(undefined); setConfirming(false); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); trySend(); } }} />

      {(files.length > 0 || location) && (
        <div className="cmp__attached">
          {location && (
            <div className="cmp__loc"><LocationCard loc={location} /><button type="button" className="icon-btn" onClick={() => setLocation(undefined)} aria-label="Remove shared location"><X size={16} aria-hidden="true" /></button></div>
          )}
          {files.length > 0 && <ul className="msg__files" aria-label="Files to send">{files.map((f) => <li key={`${f.name}-${f.size}`}><AttachmentChip a={toMeta([f])[0]} onRemove={() => { setFiles(files.filter((x) => x !== f)); setError(undefined); }} /></li>)}</ul>}
        </div>
      )}
      {error && <p className="field__error" role="alert">{error}</p>}

      {confirming ? (
        <div className="cmp__confirm" role="alertdialog" aria-label="Confirm emergency message">
          <p><strong>Send as EMERGENCY?</strong> This interrupts {recipients}. Use it only for risk to life or safety.</p>
          <div className="cmp__confirmbtns"><Button onClick={() => setConfirming(false)}>Cancel</Button><Button variant="danger" onClick={doSend}>Send EMERGENCY message</Button></div>
        </div>
      ) : (
        <div className="cmp__row cmp__row--tools">
          <input ref={fileRef} type="file" multiple accept={COMMS_ACCEPT} className="sr-only" aria-label="Attach files" onChange={(e) => addFiles(e.target.files)} />
          <Button size="sm" leadingIcon={<Paperclip size={16} aria-hidden="true" />} onClick={() => fileRef.current?.click()} disabled={files.length >= MAX_FILES}>Attach</Button>
          <Button size="sm" leadingIcon={<MapPin size={16} aria-hidden="true" />} onClick={() => setPicking(true)}>Share location</Button>
          <span className="cmp__hint">{PRIORITY_META[priority].label} · to {recipients} · files up to {formatBytes(MAX_FILE_BYTES)}, not uploaded in this demo</span>
          <Button type="submit" variant={priority === 'emergency' ? 'danger' : 'primary'} leadingIcon={<Send size={16} aria-hidden="true" />}>Send</Button>
        </div>
      )}
    </form>
    {/* Outside the <form>: the dialog has its own form and forms cannot nest. */}
    <LocationDialog open={picking} places={places} onClose={() => setPicking(false)} onPick={setLocation} />
    </>
  );
}
