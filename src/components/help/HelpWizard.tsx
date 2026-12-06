import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, LocateFixed, Minus, Pencil, Plus, Send } from 'lucide-react';
import { Badge, Button, EmergencyBanner, FileInput, Input, Textarea } from '@/components/ui';
import type { HelpRequest, HelpType, HelpUrgency, SpecialNeed } from '@/data/helpTypes';
import { cn } from '@/lib/cn';
import { toMeta } from '@/lib/files';
import {
  DESCRIPTION_MAX, DESCRIPTION_MIN, DESCRIPTION_REQUIRED, EMPTY_DRAFT, HELP_STEPS, HELP_TYPES, HELP_URGENCIES, PEOPLE_MAX, SIMULATED_GPS, SPECIAL_NEEDS,
  firstInvalidStep, helpTypeMeta, parsePeople, peopleLabel, specialNeedLabel, validateHelpStep, type HelpDraft, type HelpStep,
} from '@/lib/help';
import { UrgencyBadge } from './badges';

type Submit = (r: Omit<HelpRequest, 'id' | 'communityId' | 'createdAt' | 'stage' | 'history' | 'assignedTeam' | 'session'>) => HelpRequest;
interface Props { communityId: string; communityName: string; onSubmit: Submit; onSubmitted: (r: HelpRequest) => void }

const SEND_DELAY_MS = 900;
const GPS_DELAY_MS = 900;
const QUICK_PEOPLE = [1, 2, 3, 4, 5, 10];

/** One question per screen. Large touch targets, a sticky Back / Next bar, and a final review before sending. */
export function HelpWizard({ communityId, communityName, onSubmit, onSubmitted }: Props) {
  const [draft, setDraft] = useState<HelpDraft>(EMPTY_DRAFT);
  const [i, setI] = useState(0);
  const [error, setError] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const timers = useRef<number[]>([]);
  const shownStep = useRef(0);
  const titleId = useId();
  const step = HELP_STEPS[i];
  const isReview = step.id === 'review';

  // New screen => announce it (focus the question) and start at the top, like turning a page.
  useEffect(() => {
    if (shownStep.current === i) return;   // first render (or StrictMode's repeat): leave the page where it is
    shownStep.current = i;
    heading.current?.focus({ preventScroll: true });
    // Put the wizard right under the sticky top bar, so the choices fill the screen on a phone.
    const bar = document.querySelector('.topbar')?.getBoundingClientRect().height ?? 0;
    const y = (formRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - bar - 12;
    window.scrollTo({ top: Math.max(0, y) });
  }, [i]);
  useEffect(() => { const t = timers.current; return () => t.forEach((id) => window.clearTimeout(id)); }, []);

  const set = <K extends keyof HelpDraft>(k: K, v: HelpDraft[K]) => { setDraft((p) => ({ ...p, [k]: v })); setError(undefined); };
  const typeMeta = draft.type ? helpTypeMeta(draft.type) : undefined;
  const descRequired = !!draft.type && DESCRIPTION_REQUIRED.includes(draft.type);
  const optional = step.id === 'special' || step.id === 'media' || (step.id === 'description' && !descRequired);
  const skipping = (step.id === 'special' && draft.specialNeeds.length === 0) || (step.id === 'media' && draft.files.length === 0) || (step.id === 'description' && !descRequired && !draft.description.trim());

  const jump = (id: HelpStep) => { setError(undefined); setI(HELP_STEPS.findIndex((s) => s.id === id)); };
  const back = () => { setError(undefined); setFailure(undefined); setI((n) => Math.max(0, n - 1)); };

  const next = () => {
    const e = validateHelpStep(step.id, draft);
    if (e) { setError(e); return; }
    setError(undefined); setI((n) => Math.min(HELP_STEPS.length - 1, n + 1));
  };

  const send = () => {
    setFailure(undefined);
    const bad = firstInvalidStep(draft);
    if (bad) { jump(bad.step); setError(bad.error); return; }
    if (!navigator.onLine) { setFailure('You appear to be offline, so the request was not sent. Your answers are kept. Reconnect and press Send again.'); return; }
    setSending(true);
    timers.current.push(window.setTimeout(() => {
      try {
        const req = onSubmit({
          type: draft.type as HelpType, location: draft.location.trim(), locationFromGps: draft.locationFromGps,
          people: parsePeople(draft.people) ?? 1, urgency: draft.urgency as HelpUrgency, specialNeeds: draft.specialNeeds,
          description: draft.description.trim(), attachments: toMeta(draft.files),
        });
        setSending(false); onSubmitted(req);
      } catch { setSending(false); setFailure('Something went wrong while sending your request. Your answers are kept. Please try again.'); }
    }, SEND_DELAY_MS));
  };

  const onFormSubmit = (ev: FormEvent) => { ev.preventDefault(); if (sending) return; if (isReview) send(); else next(); };

  const useMyLocation = () => {
    setLocating(true); setError(undefined);
    timers.current.push(window.setTimeout(() => {
      setDraft((p) => ({ ...p, location: SIMULATED_GPS[communityId] ?? communityName, locationFromGps: true }));
      setLocating(false);
    }, GPS_DELAY_MS));
  };

  const people = parsePeople(draft.people);
  const setPeople = (n: number) => set('people', String(Math.min(PEOPLE_MAX, Math.max(1, n))));
  const toggleNeed = (n: SpecialNeed) => set('specialNeeds', draft.specialNeeds.includes(n) ? draft.specialNeeds.filter((x) => x !== n) : [...draft.specialNeeds, n]);

  return (
    <form ref={formRef} className="help-wizard" noValidate onSubmit={onFormSubmit} aria-busy={sending} aria-labelledby={titleId}>
      <div className="wiz-progress">
        <p className="wiz-progress__text"><strong>Step {i + 1} of {HELP_STEPS.length}</strong><span> · {step.title}</span></p>
        <ol className="wiz-progress__bar" aria-hidden="true">
          {HELP_STEPS.map((s, n) => <li key={s.id} className={cn(n < i && 'is-done', n === i && 'is-current')} />)}
        </ol>
      </div>

      <div className="wiz-body">
        <h2 id={titleId} ref={heading} tabIndex={-1} className="wiz-question">
          {step.question}
          {optional && <Badge className="wiz-optional">Optional</Badge>}
        </h2>

        {/* Step 1 — help type */}
        {step.id === 'type' && (
          <div className="tile-grid" role="radiogroup" aria-labelledby={titleId}>
            {HELP_TYPES.map((t) => (
              <label key={t.value} className="tile">
                <input type="radio" name="help-type" className="sr-only" value={t.value} checked={draft.type === t.value} onChange={() => set('type', t.value)} />
                <span className="tile__icon"><t.icon size={26} aria-hidden="true" /></span>
                <span className="tile__label">{t.label}</span>
                <span className="tile__hint">{t.hint}</span>
                <span className="tile__check" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>
              </label>
            ))}
          </div>
        )}
        {step.id === 'type' && error && <ErrorLine>{error}</ErrorLine>}

        {/* Step 2 — location */}
        {step.id === 'location' && (
          <div className="stack stack--sm">
            <Button variant="primary" size="lg" fullWidth disabled={locating} leadingIcon={<LocateFixed size={22} aria-hidden="true" />} onClick={useMyLocation}>
              {locating ? 'Finding your location…' : 'Use my current location'}
            </Button>
            <p className="help-or" aria-hidden="true"><span>or type it</span></p>
            <Input label="Address, street or landmark" required className="control--lg" value={draft.location} error={error} autoComplete="street-address"
              placeholder="e.g. 14 Willow Avenue, near the school"
              onChange={(e) => setDraft((p) => ({ ...p, location: e.target.value, locationFromGps: false }))} />
            {draft.locationFromGps && !error && <p className="form-note" role="status"><LocateFixed size={18} aria-hidden="true" /><span>Location detected (simulated for this demo). Edit it if it is not exactly where you are.</span></p>}
          </div>
        )}

        {/* Step 3 — number of people */}
        {step.id === 'people' && (
          <div className="stack stack--sm">
            <div className="people-stepper">
              <button type="button" className="people-stepper__btn" aria-label="One fewer person" disabled={(people ?? 1) <= 1} onClick={() => setPeople((people ?? 1) - 1)}><Minus size={28} aria-hidden="true" /></button>
              <input className="control people-stepper__input" inputMode="numeric" pattern="[0-9]*" aria-label="Number of people who need help" aria-invalid={!!error || undefined}
                value={draft.people} onChange={(e) => set('people', e.target.value.replace(/\D/g, '').slice(0, 5))} />
              <button type="button" className="people-stepper__btn" aria-label="One more person" disabled={(people ?? 0) >= PEOPLE_MAX} onClick={() => setPeople((people ?? 0) + 1)}><Plus size={28} aria-hidden="true" /></button>
            </div>
            <div className="chip-row" role="group" aria-label="Quick choices">
              {QUICK_PEOPLE.map((n) => <button key={n} type="button" className="chip" aria-pressed={people === n} onClick={() => setPeople(n)}>{n}</button>)}
            </div>
            <p className="help-hint">Count everyone who needs help, including you. Best guess is fine.</p>
            {error && <ErrorLine>{error}</ErrorLine>}
          </div>
        )}

        {/* Step 4 — urgency */}
        {step.id === 'urgency' && (
          <div className="stack stack--sm">
            <div className="tile-list" role="radiogroup" aria-labelledby={titleId}>
              {HELP_URGENCIES.map((u) => (
                <label key={u.value} className={cn('tile', 'tile--row', `tile--${u.tone}`)}>
                  <input type="radio" name="help-urgency" className="sr-only" value={u.value} checked={draft.urgency === u.value} onChange={() => set('urgency', u.value)} />
                  <span className="tile__icon"><u.icon size={28} aria-hidden="true" /></span>
                  <span className="tile__text"><span className="tile__label tile__label--xl">{u.label}</span><span className="tile__hint">{u.hint}</span></span>
                  <span className="tile__check" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>
                </label>
              ))}
            </div>
            {draft.urgency === 'critical' && (
              <EmergencyBanner status="critical" title="Call your local emergency number now">
                This demo cannot send real responders. If someone’s life is in danger, call emergency services first, then finish this request.
              </EmergencyBanner>
            )}
            {error && <ErrorLine>{error}</ErrorLine>}
          </div>
        )}

        {/* Step 5 — special requirements */}
        {step.id === 'special' && (
          <div className="stack stack--sm">
            <div className="tile-grid" role="group" aria-labelledby={titleId}>
              {SPECIAL_NEEDS.map((n) => (
                <label key={n.value} className="tile tile--check">
                  <input type="checkbox" className="sr-only" checked={draft.specialNeeds.includes(n.value)} onChange={() => toggleNeed(n.value)} />
                  <span className="tile__icon"><n.icon size={24} aria-hidden="true" /></span>
                  <span className="tile__label">{n.label}</span>
                  <span className="tile__check" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>
                </label>
              ))}
            </div>
            <p className="help-hint">Choose all that apply. If none apply, just press Skip.</p>
          </div>
        )}

        {/* Step 6 — description */}
        {step.id === 'description' && (
          <Textarea label={descRequired ? 'Describe what you need' : 'Anything else we should know?'} required={descRequired} rows={7} className="control--lg" value={draft.description} error={error}
            placeholder={typeMeta?.placeholder ?? 'Tell us what is happening.'} maxLength={DESCRIPTION_MAX + 200}
            hint={`${descRequired ? `At least ${DESCRIPTION_MIN} characters. ` : ''}${draft.description.trim().length}/${DESCRIPTION_MAX}`}
            onChange={(e) => set('description', e.target.value)} />
        )}

        {/* Step 7 — photo / video */}
        {step.id === 'media' && (
          <FileInput label="Photos or videos" large buttonLabel={draft.files.length ? 'Add another photo or video' : 'Add photo or video'} files={draft.files} onChange={(f) => set('files', f)}
            accept="image/*,video/*" acceptLabel="Images or video" test={(f) => /^(image|video)\//.test(f.type)}
            hint="A picture helps responders understand the situation. Files stay in your browser in this demo and are not uploaded." />
        )}

        {/* Step 8 — review & submit */}
        {isReview && (
          <div className="stack stack--sm">
            {failure && <EmergencyBanner status="high" title="Request not sent">{failure}</EmergencyBanner>}
            <ul className="review-list">
              <ReviewRow label="Help type" onEdit={() => jump('type')}>{typeMeta?.label}</ReviewRow>
              <ReviewRow label="Location" onEdit={() => jump('location')}>{draft.location.trim()}</ReviewRow>
              <ReviewRow label="People" onEdit={() => jump('people')}>{peopleLabel(people ?? 1)}</ReviewRow>
              <ReviewRow label="Urgency" onEdit={() => jump('urgency')}>{draft.urgency ? <UrgencyBadge urgency={draft.urgency} size="sm" /> : '—'}</ReviewRow>
              <ReviewRow label="Special requirements" onEdit={() => jump('special')}>{draft.specialNeeds.length ? draft.specialNeeds.map(specialNeedLabel).join(' · ') : 'None'}</ReviewRow>
              <ReviewRow label="Description" onEdit={() => jump('description')}>{draft.description.trim() || 'None'}</ReviewRow>
              <ReviewRow label="Photo / video" onEdit={() => jump('media')}>{draft.files.length ? `${draft.files.length} attached` : 'None'}</ReviewRow>
            </ul>
            <p className="help-hint">Demo only: your request stays in this browser and is not sent to real emergency services.</p>
          </div>
        )}
      </div>

      <div className="help-actions">
        {i > 0 && <Button size="lg" onClick={back} disabled={sending} leadingIcon={<ArrowLeft size={20} aria-hidden="true" />}>Back</Button>}
        {isReview ? (
          <Button type="submit" variant="danger" size="lg" fullWidth disabled={sending} leadingIcon={<Send size={20} aria-hidden="true" />}>{sending ? 'Sending…' : failure ? 'Try again' : 'SEND HELP REQUEST'}</Button>
        ) : (
          <Button type="submit" variant="primary" size="lg" fullWidth trailingIcon={<ArrowRight size={20} aria-hidden="true" />}>{skipping && optional ? 'Skip' : 'Next'}</Button>
        )}
      </div>
    </form>
  );
}

function ErrorLine({ children }: { children: string }) {
  return <p className="help-error" role="alert"><CircleAlert size={18} aria-hidden="true" />{children}</p>;
}

function ReviewRow({ label, onEdit, children }: { label: string; onEdit: () => void; children: ReactNode }) {
  return (
    <li className="review-row">
      <div className="review-row__text"><p className="review-row__label">{label}</p><div className="review-row__value">{children}</div></div>
      <Button size="sm" onClick={onEdit} leadingIcon={<Pencil size={14} aria-hidden="true" />} aria-label={`Change ${label.toLowerCase()}`}>Change</Button>
    </li>
  );
}
