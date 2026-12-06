import { useState } from 'react';
import { CircleAlert, CircleCheck, Mail, Phone } from 'lucide-react';
import { Button, EmergencyBanner, Modal, Textarea } from '@/components/ui';
import type { ApplicationDecision, VerificationApplication } from '@/data/coordinatorTypes';
import { missingDocuments, ROLE_LABEL } from '@/lib/coordinator';
import { relativeTime } from '@/lib/time';

interface Props {
  application: VerificationApplication | null;
  now: number;
  onClose: () => void;
  onDecide: (id: string, decision: ApplicationDecision, note: string) => void;
}

const NOTE_MAX = 300;

/** One account application: who they are, what they sent, and three outcomes. Rejecting or asking for more needs a reason. */
export function VerificationDialog({ application, now, onClose, onDecide }: Props) {
  return (
    <Modal open={application !== null} onClose={onClose} size="md" title={application ? `Review ${application.name}` : 'Review application'}
      description="Simulated: no email is sent and no real account is changed. Your decision is kept for this browser session.">
      {application && <VerificationBody key={application.id} app={application} now={now} onClose={onClose} onDecide={onDecide} />}
    </Modal>
  );
}

function VerificationBody({ app, now, onClose, onDecide }: Omit<Props, 'application'> & { app: VerificationApplication }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const missing = missingDocuments(app);

  const decide = (decision: ApplicationDecision) => {
    if (decision !== 'approved' && note.trim() === '') {
      setError(decision === 'rejected' ? 'Give a reason for rejecting, so the applicant knows what to fix.' : 'Say what you need from the applicant.');
      return;
    }
    onDecide(app.id, decision, note);
    onClose();
  };

  return (
    <div className="cdlg">
      {app.status === 'more_info' && (
        <EmergencyBanner status="info" title="Waiting for the applicant">{app.decisionNote ?? 'More information was requested.'}</EmergencyBanner>
      )}
      <div className="cdlg__who">
        <span className="chip">{ROLE_LABEL[app.requestedRole]}</span>
        {app.organization && <span className="chip">{app.organization}</span>}
        <span className="cdlg__sub">{app.id} · applied {relativeTime(app.submittedAt, now)}</span>
      </div>
      <dl className="cdlg__facts">
        <div><dt><Mail size={14} aria-hidden="true" /> Email</dt><dd>{app.email}</dd></div>
        <div><dt><Phone size={14} aria-hidden="true" /> Phone</dt><dd>{app.phone}</dd></div>
        <div><dt>Skills</dt><dd>{app.skills.join(', ')}</dd></div>
      </dl>
      <p className="cdlg__text">{app.statement}</p>

      <section aria-label="Documents">
        <h3 className="cdlg__h">Documents</h3>
        <ul className="cdlg__docs">
          {app.documents.map((d) => (
            <li key={d.name} className={d.provided ? 'is-ok' : 'is-missing'}>
              {d.provided ? <CircleCheck size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
              <span>{d.name}</span><strong>{d.provided ? 'Provided' : 'Missing'}</strong>
            </li>
          ))}
        </ul>
        {missing.length > 0 && <p className="cdlg__warn" role="note">Approval needs every document. Ask for: {missing.join(', ')}.</p>}
      </section>

      <Textarea label="Note to the applicant" rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => { setNote(e.target.value); setError(undefined); }}
        hint={`Optional when approving. Required to reject or to ask for more. Up to ${NOTE_MAX} characters.`} error={error} />

      <div className="cdlg__foot">
        <Button variant="danger" onClick={() => decide('rejected')}>Reject</Button>
        <Button onClick={() => decide('more_info')}>Ask for more information</Button>
        <Button variant="primary" onClick={() => decide('approved')} disabled={missing.length > 0} title={missing.length ? 'Missing documents' : undefined}>Approve</Button>
      </div>
    </div>
  );
}
