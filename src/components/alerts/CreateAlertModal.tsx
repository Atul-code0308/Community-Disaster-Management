import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, Send, WifiOff } from 'lucide-react';
import { Button, EmergencyBanner, FileInput, Input, Modal, Select, Textarea } from '@/components/ui';
import { HAZARD_META } from '@/components/dashboard/meta';
import { ALERT_ENUMS } from './options';
import type { AlertSeverity, AlertSource, CommunityAlert } from '@/data/alertTypes';
import type { HazardCategory } from '@/data/dashboardTypes';
import { EXPIRY_OPTIONS, SEVERITY_META, SOURCE_META } from '@/lib/alerts';
import { toMeta } from '@/lib/files';
import { AlertPreview } from './AlertPreview';

interface Draft {
  title: string; source: AlertSource | ''; category: HazardCategory | ''; severity: AlertSeverity | ''; location: string;
  description: string; resident: string; evac: string; expiry: string; authorised: boolean; files: File[];
}
const EMPTY: Draft = { title: '', source: 'official', category: '', severity: '', location: '', description: '', resident: '', evac: '', expiry: '', authorised: false, files: [] };
type Errors = Partial<Record<keyof Draft, string>>;

const urgent = (s: Draft['severity']) => s === 'critical' || s === 'high';

export function validateDraft(d: Draft): Errors {
  const e: Errors = {};
  if (d.title.trim().length < 5) e.title = 'Enter a title of at least 5 characters.';
  else if (d.title.trim().length > 100) e.title = 'Keep the title under 100 characters.';
  if (!d.source) e.source = 'Choose who this alert is from.';
  if (!d.category) e.category = 'Choose a disaster type.';
  if (!d.severity) e.severity = 'Choose a severity.';
  if (d.location.trim().length < 3) e.location = 'Describe the affected area (street, district or radius).';
  if (d.description.trim().length < 20) e.description = 'Describe what is happening in at least 20 characters.';
  else if (d.description.trim().length > 1000) e.description = 'Keep the description under 1,000 characters.';
  if (d.resident.trim().length < 10) e.resident = 'Tell residents what to do (at least 10 characters).';
  if (urgent(d.severity) && d.evac.trim().length < 5) e.evac = 'Critical and High alerts need evacuation instructions. Write “No evacuation needed” if that applies.';
  if (d.source === 'official' && !d.authorised) e.authorised = 'Confirm you are authorised to publish official alerts.';
  return e;
}

interface Props { open: boolean; onClose: () => void; onPublish: (a: Omit<CommunityAlert, 'id' | 'communityId' | 'issuedAt' | 'status' | 'isNew'>) => CommunityAlert; onPublished: (a: CommunityAlert) => void }

export function CreateAlertModal({ open, onClose, onPublish, onPublished }: Props) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<'edit' | 'preview'>('edit');
  const [publishing, setPublishing] = useState(false);
  const [failure, setFailure] = useState<string>();
  const body = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => { if (open) { setDraft(EMPTY); setErrors({}); setStep('edit'); setFailure(undefined); setPublishing(false); } }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { body.current?.closest('.modal__body')?.scrollTo({ top: 0 }); }, [step]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setDraft((d) => ({ ...d, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };
  const expiresAt = draft.expiry ? new Date(Date.now() + Number(draft.expiry) * 3_600_000) : undefined;
  const view = () => ({
    title: draft.title.trim(), category: draft.category as HazardCategory, severity: draft.severity as AlertSeverity, source: draft.source as AlertSource,
    location: draft.location.trim(), description: draft.description.trim(), residentInstructions: draft.resident.trim() || undefined,
    evacuationInstructions: draft.evac.trim() || undefined, expiresAt, attachments: toMeta(draft.files),
  });

  const review = (ev: FormEvent) => {
    ev.preventDefault();
    const errs = validateDraft(draft);
    setErrors(errs);
    if (Object.keys(errs).length) { requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus()); return; }
    setStep('preview');
  };

  const publish = () => {
    setFailure(undefined);
    if (!navigator.onLine) { setFailure('You appear to be offline, so the alert was not published. Your draft is kept. Reconnect and try again.'); return; }
    setPublishing(true);
    timer.current = window.setTimeout(() => {
      try {
        const alert = onPublish(view());
        setPublishing(false); onPublished(alert); onClose();
      } catch {
        setPublishing(false); setFailure('Something went wrong while publishing. Your draft is kept; please try again.');
      }
    }, 900);
  };

  const errorList = Object.values(errors).filter(Boolean) as string[];
  const preview = step === 'preview';

  return (
    <Modal open={open} onClose={() => { if (!publishing) onClose(); }} size="lg"
      title={preview ? 'Preview before publishing' : 'Create emergency alert'}
      description={preview ? 'This is how the alert will appear to residents. Nothing is published until you confirm.' : 'Demo only — alerts stay in this browser session and are not sent to residents or emergency services.'}
      footer={preview ? (
        <>
          <Button leadingIcon={<ArrowLeft size={18} aria-hidden="true" />} onClick={() => setStep('edit')} disabled={publishing}>Back to edit</Button>
          <Button variant="danger" leadingIcon={<Send size={18} aria-hidden="true" />} onClick={publish} disabled={publishing} aria-busy={publishing}>{publishing ? 'Publishing…' : failure ? 'Retry publish' : 'Publish alert'}</Button>
        </>
      ) : (
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="create-alert-form" leadingIcon={<Eye size={18} aria-hidden="true" />}>Preview alert</Button>
        </>
      )}
    >
      <div ref={body}>
        {failure && <div className="form-banner"><EmergencyBanner status="high" title="Alert not published">{failure}{!navigator.onLine && <WifiOff size={14} aria-hidden="true" style={{ marginLeft: 6, verticalAlign: '-2px' }} />}</EmergencyBanner></div>}
        {preview ? <AlertPreview alert={view()} /> : (
          <form id="create-alert-form" className="stack" noValidate onSubmit={review}>
            {errorList.length > 0 && (
              <div className="form-summary" role="alert"><strong>Please fix {errorList.length} {errorList.length === 1 ? 'problem' : 'problems'} before previewing:</strong><ul>{errorList.map((m) => <li key={m}>{m}</li>)}</ul></div>
            )}
            <Select label="Alert type" required value={draft.source} error={errors.source} onChange={(e) => set('source', e.target.value as AlertSource)}
              hint={draft.source ? SOURCE_META[draft.source].note : undefined}
              options={ALERT_ENUMS.sources} placeholder="Choose…" />
            <Input label="Title" required maxLength={120} value={draft.title} error={errors.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Flash Flood Warning" />
            <div className="form-grid">
              <Select label="Disaster type" required value={draft.category} error={errors.category} onChange={(e) => set('category', e.target.value as HazardCategory)} placeholder="Choose…"
                options={Object.entries(HAZARD_META).map(([value, m]) => ({ value, label: m.label }))} />
              <Select label="Severity" required value={draft.severity} error={errors.severity} onChange={(e) => set('severity', e.target.value as AlertSeverity)} placeholder="Choose…"
                options={Object.entries(SEVERITY_META).map(([value, m]) => ({ value, label: m.label }))} />
            </div>
            <Input label="Affected area" required value={draft.location} error={errors.location} onChange={(e) => set('location', e.target.value)} placeholder="e.g. Eastbank & Canal Road corridor" hint="Streets, district or radius the alert applies to." />
            <Textarea label="Description" required value={draft.description} error={errors.description} onChange={(e) => set('description', e.target.value)} hint={`${draft.description.trim().length}/1000 characters`} />
            <Textarea label="Resident instructions" required rows={3} value={draft.resident} error={errors.resident} onChange={(e) => set('resident', e.target.value)} hint="What should people do right now?" />
            <Textarea label={`Evacuation instructions${urgent(draft.severity) ? '' : ' (optional)'}`} required={urgent(draft.severity)} rows={3} value={draft.evac} error={errors.evac} onChange={(e) => set('evac', e.target.value)} hint="Routes, shelters and assembly points." />
            <Select label="Expiration" value={draft.expiry} onChange={(e) => set('expiry', e.target.value)} options={EXPIRY_OPTIONS} hint="After this time the alert is marked Expired automatically." />
            <FileInput label="Attachments" files={draft.files} onChange={(f) => set('files', f)} accept="image/*,video/*,application/pdf" acceptLabel="Images, video or PDF"
              test={(f) => /^(image|video)\//.test(f.type) || f.type === 'application/pdf'} />
            {draft.source === 'official' && (
              <div className="field">
                <label className="check"><input type="checkbox" checked={draft.authorised} data-invalid={errors.authorised ? 'true' : undefined} aria-invalid={!!errors.authorised || undefined} aria-describedby={errors.authorised ? 'authorised-error' : undefined} onChange={(e) => set('authorised', e.target.checked)} />
                  <span>I am authorised to publish official alerts for this community (demo).</span></label>
                {errors.authorised && <p id="authorised-error" className="field__error" role="alert">{errors.authorised}</p>}
              </div>
            )}
          </form>
        )}
      </div>
    </Modal>
  );
}
