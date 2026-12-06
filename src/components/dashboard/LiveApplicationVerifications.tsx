import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, EmergencyBanner, LoadingState, Modal, Select, StatusBadge, Textarea } from '@/components/ui';
import { useAuth } from '@/layout/AuthContext';
import {
  APPLICATION_STATUSES,
  applicationBelongsToScope,
  COORDINATOR_TEAM_RESPONSIBILITIES,
  createVerificationDocumentUrl,
  extractRequestedResponsibilities,
  listCoordinatorApplications,
  loadCoordinatorApplicationDetail,
  reviewAccountApplication,
  type CoordinatorApplication,
  type CoordinatorApplicationDetail,
  type CoordinatorResponsibility,
  type ReviewDecision,
} from '@/lib/coordinatorApplicationsBackend';
import { label } from '@/lib/incidentBackend';
import { invalidateOperationalQueries, useOperationalRevision } from '@/lib/operationalUpdates';
import { statusLabel, type ApplicationStatus } from '@/lib/registration';
import { ROLE_META, isRole } from '@/lib/roles';
import type { Status } from '@/lib/status';
import '@/styles/live-response.css';

const STATUS_BADGE: Record<ApplicationStatus, Status> = {
  submitted: 'warning',
  under_review: 'info',
  more_information_required: 'warning',
  approved: 'safe',
  rejected: 'critical',
};

const OPEN_STATUSES = new Set<ApplicationStatus>(['submitted', 'under_review', 'more_information_required']);

function roleText(requestedRole: CoordinatorApplication['requested_role']) {
  return isRole(requestedRole) ? ROLE_META[requestedRole].label : label(requestedRole);
}

function fileNameFromPath(path: string) {
  const part = path.split('/').pop() ?? path;
  return part.replace(/^[0-9a-f-]{36}-/i, '') || part;
}

function formatDetailValue(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => String(item)).join(', ') || 'None recorded';
  if (value === null || value === undefined || value === '') return 'None recorded';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function decisionSummary(decision: ReviewDecision, contactName: string) {
  if (decision === 'approved') return `Application for ${contactName} approved and membership activated.`;
  if (decision === 'rejected') return `Application for ${contactName} marked rejected.`;
  if (decision === 'more_information_required') return `Requested more information from ${contactName}.`;
  return `Application for ${contactName} marked under review.`;
}

export function LiveApplicationVerifications() {
  const { session, membership, role } = useAuth();
  const updates = useOperationalRevision();
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    key: string;
    applications?: CoordinatorApplication[];
    communityName?: string | null;
    error?: string;
  }>();
  const [selected, setSelected] = useState<CoordinatorApplication | null>(null);
  const [feedback, setFeedback] = useState('');

  const authorized =
    role === 'coordinator' &&
    !!session &&
    !!membership?.verified_at &&
    membership.account_status === 'active' &&
    !!membership.organization_id &&
    !!membership.community_id;

  const queryKey = JSON.stringify([
    session?.user.id,
    session?.access_token,
    membership?.organization_id,
    membership?.community_id,
    membership?.role,
    membership?.account_status,
    statusFilter,
    revision,
    updates,
  ]);

  useEffect(() => {
    if (!authorized || !session) return;
    const controller = new AbortController();
    void listCoordinatorApplications(session, membership, statusFilter, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setState({ key: queryKey, applications: result.applications, communityName: result.communityName });
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            key: queryKey,
            error: err instanceof Error ? err.message : 'Unable to load account applications.',
          });
        }
      });
    return () => {
      controller.abort();
    };
  }, [authorized, queryKey, session, membership, statusFilter]);

  const loading = authorized && state?.key !== queryKey;
  const error = state?.key === queryKey ? state.error : undefined;
  const applications = useMemo(() => {
    const rows = state?.key === queryKey ? state.applications ?? [] : [];
    if (statusFilter) return rows;
    return [...rows].sort((a, b) => Number(OPEN_STATUSES.has(b.status)) - Number(OPEN_STATUSES.has(a.status)));
  }, [state, queryKey, statusFilter]);

  if (role !== 'coordinator' || !membership?.verified_at || membership.account_status !== 'active') {
    return null;
  }

  const communityLabel = (state?.key === queryKey ? state.communityName : null) ?? membership.community_id ?? 'Community';

  const openCount = applications.filter((a) => OPEN_STATUSES.has(a.status)).length;

  return (
    <section aria-label="Account verification applications" className="stack">
      <div className="analytics-live-filters">
        <div>
          <h2>Account verification applications · {openCount} open</h2>
          <p className="data-source">
            Live database · {communityLabel} · Review public role applications and private verification documents.
          </p>
        </div>
        <Select
          label="Application status"
          value={statusFilter}
          options={[
            { value: '', label: 'All statuses' },
            ...APPLICATION_STATUSES.map((value) => ({ value, label: statusLabel(value) })),
          ]}
          onChange={(e) => {
            setStatusFilter(e.target.value as ApplicationStatus | '');
            setSelected(null);
          }}
        />
        <Button onClick={() => setRevision((v) => v + 1)} disabled={loading}>
          Refresh applications
        </Button>
      </div>

      {feedback && (
        <EmergencyBanner status="safe" title="Decision recorded" onDismiss={() => setFeedback('')}>
          {feedback}
        </EmergencyBanner>
      )}
      {loading && <LoadingState label="Loading account verification applications…" />}
      {error && (
        <EmergencyBanner status="high" title="Applications unavailable">
          <div className="stack">
            <p>{error}</p>
            <Button onClick={() => setRevision((v) => v + 1)}>Retry loading applications</Button>
          </div>
        </EmergencyBanner>
      )}
      {!loading && !error && applications.length === 0 && (
        <Card
          title="No matching applications"
          description={
            statusFilter
              ? `No ${statusLabel(statusFilter).toLowerCase()} applications found for this community.`
              : 'No account verification applications have been submitted for this community.'
          }
        />
      )}

      {applications.length > 0 && (
        <div className="command-records">
          {applications.map((app) => (
            <Card key={app.id} title={app.contact_name || 'Applicant'} description={roleText(app.requested_role)}>
              <div className="stack">
                <p>
                  <StatusBadge status={STATUS_BADGE[app.status]} label={statusLabel(app.status)} />{' '}
                  <span>{app.organization_name ?? app.organization_id}</span> · <span>{communityLabel}</span>
                </p>
                <dl className="live-facts">
                  <dt>Requested role</dt>
                  <dd>{app.requested_role}</dd>
                  <dt>Phone</dt>
                  <dd>{app.phone || 'Not provided'}</dd>
                  <dt>Submitted</dt>
                  <dd>
                    <time dateTime={app.created_at}>{new Date(app.created_at).toLocaleString()}</time>
                  </dd>
                </dl>
                {app.decision_note && <p>Latest note: {app.decision_note}</p>}
                <Button onClick={() => setSelected(app)}>Review application</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {selected && session && (
        <ApplicationReviewModal
          key={`${session.user.id}:${selected.id}:${selected.status}:${selected.decided_at ?? ''}`}
          application={selected}
          communityName={communityLabel}
          onClose={() => setSelected(null)}
          onReviewed={(message) => {
            setSelected(null);
            setFeedback(message);
            setRevision((v) => v + 1);
            invalidateOperationalQueries();
          }}
        />
      )}
    </section>
  );
}

interface ReviewModalProps {
  application: CoordinatorApplication;
  communityName: string;
  onClose: () => void;
  onReviewed: (message: string) => void;
}

function ApplicationReviewModal({ application, communityName, onClose, onReviewed }: ReviewModalProps) {
  const { session, membership } = useAuth();
  const [detail, setDetail] = useState<CoordinatorApplicationDetail>();
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState('');
  const [note, setNote] = useState('');
  const [selectedResponsibilities, setSelectedResponsibilities] = useState<CoordinatorResponsibility[]>(() =>
    extractRequestedResponsibilities(application),
  );
  const [actionError, setActionError] = useState('');
  const [docBusyId, setDocBusyId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);

  const requestedResponsibilities = useMemo(() => extractRequestedResponsibilities(application), [application]);
  const requestedSet = useMemo(() => new Set<CoordinatorResponsibility>(requestedResponsibilities), [requestedResponsibilities]);

  useEffect(() => {
    if (!session || !membership) return;
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError('');
    void loadCoordinatorApplicationDetail(session, membership, application, communityName, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) {
          setDetail(loaded);
          setDetailLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setDetailError(err instanceof Error ? err.message : 'Could not load application details.');
          setDetailLoading(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [application, communityName, membership, session]);

  const isSelfApplication = !!session && application.applicant_id === session.user.id;
  const isCoordinatorRequest = application.requested_role === 'coordinator';
  const outOfScope = !membership || !applicationBelongsToScope(application, membership);
  const isClosed = application.status === 'approved' || application.status === 'rejected';
  const reviewBlocked = isSelfApplication || isCoordinatorRequest || outOfScope || isClosed;

  const detailEntries = useMemo(() => {
    const entries = Object.entries(application.application_details ?? {});
    if (application.shelter_id && !entries.some(([key]) => key === 'shelter_id')) {
      entries.push(['shelter_id', application.shelter_id]);
    }
    return entries;
  }, [application]);

  async function openDocument(doc: CoordinatorApplicationDetail['documents'][number]) {
    if (!session || !membership || docBusyId) return;
    setDocBusyId(doc.id);
    setActionError('');
    try {
      const signedUrl = await createVerificationDocumentUrl(session, membership, application, doc);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to open verification document.');
    } finally {
      setDocBusyId(null);
    }
  }

  async function submitDecision(decision: ReviewDecision) {
    if (!session || !membership || submitLock.current || busy) return;
    submitLock.current = true;
    setBusy(true);
    setActionError('');
    try {
      await reviewAccountApplication(session, membership, {
        application,
        decision,
        note,
        assignedResponsibilities:
          application.requested_role === 'coordinator_team' && decision === 'approved'
            ? selectedResponsibilities
            : [],
      });
      onReviewed(decisionSummary(decision, application.contact_name || 'applicant'));
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Decision could not be saved.');
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  }

  const toggleResponsibility = (key: CoordinatorResponsibility) => {
    if (!requestedSet.has(key)) return;
    setSelectedResponsibilities((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  return (
    <Modal
      open
      size="lg"
      onClose={() => {
        if (!busy) onClose();
      }}
      title={`Review ${application.contact_name || 'Applicant'}`}
      description={`${roleText(application.requested_role)} · ${statusLabel(application.status)}`}
    >
      <div className="stack">
        {isSelfApplication && (
          <EmergencyBanner status="high" title="Self-review prohibited">
            Another active coordinator in this community must review and approve your own application.
          </EmergencyBanner>
        )}
        {isCoordinatorRequest && (
          <EmergencyBanner status="high" title="Coordinator role protected">
            Coordinator memberships cannot be approved through this application workflow.
          </EmergencyBanner>
        )}
        {outOfScope && (
          <EmergencyBanner status="high" title="Scope mismatch">
            This application belongs to a different organization or community.
          </EmergencyBanner>
        )}
        {isClosed && (
          <EmergencyBanner status="info" title="Application closed">
            This application is already {statusLabel(application.status).toLowerCase()} and cannot be modified.
          </EmergencyBanner>
        )}

        <dl className="live-facts">
          <dt>Applicant</dt>
          <dd>{application.contact_name || 'Not provided'}</dd>
          <dt>Applicant ID</dt>
          <dd>{application.applicant_id}</dd>
          <dt>Phone</dt>
          <dd>{application.phone || 'Not provided'}</dd>
          <dt>Requested role</dt>
          <dd>
            {roleText(application.requested_role)} ({application.requested_role})
          </dd>
          <dt>Status</dt>
          <dd>
            <StatusBadge status={STATUS_BADGE[application.status]} label={statusLabel(application.status)} />
          </dd>
          <dt>Organization</dt>
          <dd>
            {application.organization_name ?? 'Organization'} ({application.organization_id})
          </dd>
          <dt>Community</dt>
          <dd>
            {detail?.communityName ?? communityName} ({application.community_id})
          </dd>
          <dt>Submitted</dt>
          <dd>{new Date(application.created_at).toLocaleString()}</dd>
          {application.decided_at && (
            <>
              <dt>Decided</dt>
              <dd>{new Date(application.decided_at).toLocaleString()}</dd>
            </>
          )}
          {application.decision_note && (
            <>
              <dt>Decision note</dt>
              <dd>{application.decision_note}</dd>
            </>
          )}
        </dl>

        <section aria-label="Application details" className="stack">
          <h3>Application details</h3>
          {detailEntries.length === 0 ? (
            <p>No additional role details recorded.</p>
          ) : (
            <dl className="live-facts">
              {detailEntries.map(([key, value]) => (
                <div key={key} style={{ display: 'contents' }}>
                  <dt>{label(key)}</dt>
                  <dd>
                    {key === 'shelter_id' && detail?.shelterName
                      ? `${detail.shelterName} (${String(value)})`
                      : key === 'team_id' && detail?.teamName
                        ? `${detail.teamName} (${String(value)})`
                        : formatDetailValue(value)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {detailLoading && <LoadingState label="Loading history and documents…" />}
        {detailError && (
          <p role="alert" className="auth-message auth-message--error">
            {detailError}
          </p>
        )}

        <section aria-label="Verification documents" className="stack">
          <h3>Verification documents</h3>
          {isSelfApplication ? (
            <p>Self-review document access is disabled by policy.</p>
          ) : !detailLoading && detail && detail.documents.length === 0 ? (
            <p>No verification documents attached.</p>
          ) : (
            <ul>
              {detail?.documents.map((doc) => (
                <li key={doc.id} className="live-alert-actions">
                  <span>
                    {fileNameFromPath(doc.storage_path)} ({doc.document_type}) · Uploaded{' '}
                    {new Date(doc.created_at).toLocaleString()}
                  </span>
                  <Button
                    size="sm"
                    disabled={docBusyId === doc.id || busy}
                    onClick={() => void openDocument(doc)}
                  >
                    {docBusyId === doc.id ? 'Creating link…' : 'Open document (60s link)'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Application history" className="stack">
          <h3>Application history</h3>
          {!detailLoading && detail && detail.history.length === 0 ? (
            <p>No history entries recorded yet.</p>
          ) : (
            <ol className="live-history">
              {detail?.history.map((entry) => (
                <li key={entry.id}>
                  <strong>{statusLabel(entry.status)}</strong> ·{' '}
                  <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
                  {entry.note && <p>{entry.note}</p>}
                  {entry.assigned_responsibilities.length > 0 && (
                    <p>Granted responsibilities: {entry.assigned_responsibilities.map(label).join(', ')}</p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {application.requested_role === 'coordinator_team' && (
          <fieldset className="live-editor" disabled={busy || reviewBlocked}>
            <legend>Coordinator team responsibilities (requested subset only)</legend>
            {requestedResponsibilities.length === 0 ? (
              <p>No responsibilities were requested in this application.</p>
            ) : (
              COORDINATOR_TEAM_RESPONSIBILITIES.filter((key) => requestedSet.has(key)).map((key) => (
                <label key={key} className="live-volunteer">
                  <input
                    type="checkbox"
                    checked={selectedResponsibilities.includes(key)}
                    onChange={() => toggleResponsibility(key)}
                  />
                  <span>{label(key)}</span>
                </label>
              ))
            )}
          </fieldset>
        )}

        <Textarea
          label="Decision note"
          rows={3}
          maxLength={1000}
          disabled={busy || reviewBlocked}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setActionError('');
          }}
          hint="Optional for Under review or Approve. Required for More information required or Reject."
        />

        {actionError && (
          <p role="alert" className="auth-message auth-message--error">
            {actionError}
          </p>
        )}

        <div className="live-alert-actions">
          <Button
            disabled={busy || reviewBlocked || (application.status !== 'submitted' && application.status !== 'more_information_required')}
            onClick={() => void submitDecision('under_review')}
          >
            {busy ? 'Saving…' : 'Mark under review'}
          </Button>
          <Button disabled={busy || reviewBlocked} onClick={() => void submitDecision('more_information_required')}>
            Request more information
          </Button>
          <Button variant="danger" disabled={busy || reviewBlocked} onClick={() => void submitDecision('rejected')}>
            Reject application
          </Button>
          <Button variant="primary" disabled={busy || reviewBlocked} onClick={() => void submitDecision('approved')}>
            Approve application
          </Button>
          <Button disabled={busy} onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
