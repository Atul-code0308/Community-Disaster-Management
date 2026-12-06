import { useRef, useState, type FormEvent } from 'react';
import { Send, ShieldQuestion, TriangleAlert } from 'lucide-react';
import { Button, EmergencyBanner, FileInput, Input, Select, Textarea } from '@/components/ui';
import type { DamageLevel, IncidentReport, IncidentReportSeverity } from '@/data/alertTypes';
import { toMeta } from '@/lib/files';
import { DAMAGE_OPTIONS, EMAIL_RE, INCIDENT_SEVERITIES, INCIDENT_TYPES, PHONE_RE, teamFor } from '@/lib/incidents';

interface Draft {
  type: string; location: string; severity: IncidentReportSeverity | ''; description: string; people: string;
  medical: boolean; damage: DamageLevel | ''; files: File[]; anonymous: boolean; name: string; phone: string; email: string;
}
const EMPTY: Draft = { type: '', location: '', severity: '', description: '', people: '', medical: false, damage: '', files: [], anonymous: false, name: '', phone: '', email: '' };
type Errors = Partial<Record<keyof Draft | 'contact', string>>;

export function validateIncident(d: Draft): Errors {
  const e: Errors = {};
  if (!d.type) e.type = 'Choose the type of incident.';
  if (d.location.trim().length < 3) e.location = 'Enter where this is happening (address, street or landmark).';
  if (!d.severity) e.severity = 'Choose how severe the situation is.';
  if (d.description.trim().length < 20) e.description = 'Describe what you see in at least 20 characters.';
  else if (d.description.trim().length > 1500) e.description = 'Keep the description under 1,500 characters.';
  const n = d.people.trim();
  if (n === '') e.people = 'Enter the number of people affected (0 if none).';
  else if (!/^\d+$/.test(n) || Number(n) > 100000) e.people = 'Enter a whole number between 0 and 100,000.';
  if (!d.damage) e.damage = 'Choose the level of infrastructure damage (or “None observed”).';
  if (!d.anonymous) {
    if (!d.phone.trim() && !d.email.trim()) e.contact = 'Give a phone or email so responders can reach you, or report anonymously.';
    if (d.phone.trim() && !PHONE_RE.test(d.phone.trim())) e.phone = 'Enter a valid phone number, e.g. +1 555 0100.';
    if (d.email.trim() && !EMAIL_RE.test(d.email.trim())) e.email = 'Enter a valid email address.';
  }
  return e;
}

type Submit = (r: Omit<IncidentReport, 'id' | 'communityId' | 'reportedAt' | 'stage' | 'history'>) => IncidentReport;
export function IncidentForm({ onSubmit, onSubmitted }: { onSubmit: Submit; onSubmitted: (r: IncidentReport) => void }) {
  const [d, setD] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((p) => ({ ...p, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined, ...(k === 'phone' || k === 'email' || k === 'anonymous' ? { contact: undefined } : {}) }));
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setFailure(undefined);
    const errs = validateIncident(d);
    setErrors(errs);
    if (Object.keys(errs).length) { requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus()); return; }
    if (!navigator.onLine) { setFailure('You appear to be offline, so the report was not sent. Your answers are kept — reconnect and press Submit again.'); return; }
    setSending(true);
    timer.current = window.setTimeout(() => {
      try {
        const t = INCIDENT_TYPES.find((x) => x.value === d.type)!;
        const report = onSubmit({
          incidentType: d.type, category: t.category, location: d.location.trim(), severity: d.severity as IncidentReportSeverity, description: d.description.trim(),
          peopleAffected: Number(d.people), medicalNeeded: d.medical, infrastructureDamage: d.damage as DamageLevel, attachments: toMeta(d.files),
          anonymous: d.anonymous, assignedTeam: teamFor(d.type),
          contact: d.anonymous ? undefined : { name: d.name.trim() || undefined, phone: d.phone.trim() || undefined, email: d.email.trim() || undefined },
        });
        setSending(false); onSubmitted(report);
      } catch { setSending(false); setFailure('Something went wrong while sending your report. Your answers are kept; please try again.'); }
    }, 1000);
  };

  const list = Object.values(errors).filter(Boolean) as string[];
  return (
    <form ref={form} className="report-form" noValidate onSubmit={submit} aria-busy={sending}>
      {failure && <EmergencyBanner status="high" title="Report not sent">{failure}</EmergencyBanner>}
      {list.length > 0 && <div className="form-summary" role="alert"><strong>Please fix {list.length} {list.length === 1 ? 'problem' : 'problems'}:</strong><ul>{list.map((m) => <li key={m}>{m}</li>)}</ul></div>}

      <section className="report-section" aria-labelledby="rs-what">
        <h3 id="rs-what">What happened</h3>
        <div className="form-grid">
          <Select label="Incident type" required value={d.type} error={errors.type} placeholder="Choose…" onChange={(e) => set('type', e.target.value)} options={INCIDENT_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
          <Input label="Location" required value={d.location} error={errors.location} onChange={(e) => set('location', e.target.value)} placeholder="Street, landmark or nearest address" autoComplete="street-address" />
        </div>
        <fieldset className="radio-group" aria-describedby={errors.severity ? 'sev-error' : undefined}>
          <legend>Severity <span className="field__req" aria-hidden="true">*</span></legend>
          <div className="choice-row">
            {INCIDENT_SEVERITIES.map((s, i) => (
              <label key={s.value} className="choice">
                <input type="radio" name="severity" value={s.value} checked={d.severity === s.value} data-invalid={i === 0 && errors.severity ? 'true' : undefined} onChange={() => set('severity', s.value)} />
                <span>{s.label.split(' – ')[0]}<span className="choice__hint" style={{ display: 'block', textAlign: 'left', marginLeft: 0 }}>{s.hint}</span></span>
              </label>
            ))}
          </div>
          {errors.severity && <p id="sev-error" className="field__error" role="alert">{errors.severity}</p>}
        </fieldset>
        <Textarea label="Description" required value={d.description} error={errors.description} onChange={(e) => set('description', e.target.value)} hint={`What you see, what is at risk, anything responders should know. ${d.description.trim().length}/1500`} />
      </section>

      <section className="report-section" aria-labelledby="rs-impact">
        <h3 id="rs-impact">Impact</h3>
        <div className="form-grid">
          <Input label="Number of people affected" required type="number" inputMode="numeric" min={0} max={100000} step={1} value={d.people} error={errors.people} onChange={(e) => set('people', e.target.value)} hint="Best estimate. Enter 0 if no one is affected." />
          <Select label="Infrastructure damage" required value={d.damage} error={errors.damage} placeholder="Choose…" onChange={(e) => set('damage', e.target.value as DamageLevel)} options={DAMAGE_OPTIONS} />
        </div>
        <div className="field">
          <label className="check"><input type="checkbox" checked={d.medical} onChange={(e) => set('medical', e.target.checked)} /><span>Medical assistance required<span className="check__hint">Someone is injured, ill or needs urgent care.</span></span></label>
        </div>
        {d.medical && (
          <div className="form-note" role="note"><TriangleAlert size={18} aria-hidden="true" /><span>This demo does <strong>not</strong> contact ambulances or emergency services. If someone’s life is in danger, call your local emergency number now.</span></div>
        )}
        <FileInput label="Photos / videos" files={d.files} onChange={(f) => set('files', f)} accept="image/*,video/*" acceptLabel="Images or video" test={(f) => /^(image|video)\//.test(f.type)} />
      </section>

      <section className="report-section" aria-labelledby="rs-contact">
        <h3 id="rs-contact">Contact</h3>
        <div className="field">
          <label className="check"><input type="checkbox" checked={d.anonymous} onChange={(e) => set('anonymous', e.target.checked)} /><span>Report anonymously<span className="check__hint">Your name and contact details will not be stored. You will not get follow-up questions or updates.</span></span></label>
        </div>
        {d.anonymous ? (
          <div className="form-note"><ShieldQuestion size={18} aria-hidden="true" /><span>Anonymous report: contact fields are hidden. Keep your Incident ID after submitting to check progress.</span></div>
        ) : (
          <>
            <div className="form-grid">
              <Input label="Name (optional)" value={d.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
              <Input label="Phone" type="tel" value={d.phone} error={errors.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" placeholder="+1 555 0100" />
              <Input label="Email" type="email" value={d.email} error={errors.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
            </div>
            {errors.contact && <p className="field__error" role="alert" data-invalid="true" tabIndex={-1}>{errors.contact}</p>}
          </>
        )}
      </section>

      <div className="report-actions">
        <Button type="submit" variant="danger" size="lg" disabled={sending} leadingIcon={<Send size={18} aria-hidden="true" />}>{sending ? 'Sending report…' : failure ? 'Retry submit' : 'Submit incident report'}</Button>
        <Button onClick={() => { setD(EMPTY); setErrors({}); setFailure(undefined); }} disabled={sending} size="lg">Clear form</Button>
      </div>
    </form>
  );
}
