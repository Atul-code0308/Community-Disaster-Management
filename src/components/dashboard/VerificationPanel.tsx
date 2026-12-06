import { CircleCheck, CircleAlert, Clock, ClipboardCheck } from 'lucide-react';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import type { VerificationApplication } from '@/data/coordinatorTypes';
import { missingDocuments, ROLE_LABEL } from '@/lib/coordinator';
import { durationSince } from '@/lib/time';
import { PanelBody } from './PanelState';

interface Props {
  applications: VerificationApplication[];
  now: number;
  loading?: boolean;
  onReview: (a: VerificationApplication) => void;
  onApprove: (a: VerificationApplication) => void;
}

/** Accounts waiting for a verification decision. Complete applications can be approved from the row; the rest are reviewed first. */
export function VerificationPanel({ applications, now, loading, onReview, onApprove }: Props) {
  const waiting = applications.filter((a) => a.status === 'pending').length;
  return (
    <Card id="panel-verification" tabIndex={-1} className="panel-focus" title="Pending account verifications" flush
      description={loading ? undefined : applications.length ? `${waiting} waiting for you${applications.length > waiting ? ` · ${applications.length - waiting} waiting for the applicant` : ''}` : undefined}>
      <PanelBody loading={loading} rows={2} label="Loading applications…">
        {applications.length === 0 ? (
          <EmptyState icon={<ClipboardCheck size={26} />} title="No applications waiting" description="New volunteer, team lead and staff applications appear here for review." />
        ) : (
          <ul className="ver-list">
            {applications.map((a) => {
              const missing = missingDocuments(a);
              const complete = missing.length === 0;
              return (
                <li key={a.id} className="ver-item">
                  <div className="ver-item__main">
                    <p className="ver-item__name">{a.name}</p>
                    <p className="ver-item__sub">
                      <span className="chip">{ROLE_LABEL[a.requestedRole]}</span>
                      {a.organization && <span>{a.organization}</span>}
                      <span><Clock size={14} aria-hidden="true" /> <span className="sr-only">Waiting </span>{durationSince(a.submittedAt, now)}</span>
                    </p>
                    <p className={complete ? 'ver-item__docs' : 'ver-item__docs is-missing'}>
                      {complete ? <CircleCheck size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
                      {complete ? `All ${a.documents.length} documents provided` : `Missing: ${missing.join(', ')}`}
                    </p>
                  </div>
                  <div className="ver-item__side">
                    {a.status === 'more_info' && <Badge tone="info" className="badge--sm">Waiting for applicant</Badge>}
                    <div className="row-actions">
                      <Button size="sm" onClick={() => onReview(a)} aria-label={`Review ${a.name}'s application`}>Review</Button>
                      {complete && a.status === 'pending' && <Button size="sm" variant="primary" onClick={() => onApprove(a)} aria-label={`Approve ${a.name}`}>Approve</Button>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PanelBody>
    </Card>
  );
}
