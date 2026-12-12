import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmergencyBanner, LoadingState, Modal, StatusBadge, Textarea } from '@/components/ui';
import { useAuth } from '@/layout/AuthContext';
import {
  isSafeExternalUrl,
  loadExternalAlertsState,
  reviewExternalAlert,
  triggerSachetSync,
  type ExternalAlertDecision,
  type ExternalAlertRecord,
  type ExternalAlertStatus,
  type ExternalFeedState,
} from '@/lib/externalAlertsBackend';
import { invalidateOperationalQueries, useOperationalRevision } from '@/lib/operationalUpdates';
import type { Status } from '@/lib/status';

type AlertTab = 'pending' | 'approved' | 'rejected' | 'expired';

const SEVERITY_BADGE: Record<string, Status> = {
  extreme: 'critical',
  critical: 'critical',
  severe: 'high',
  high: 'high',
  moderate: 'warning',
  medium: 'warning',
  minor: 'info',
  low: 'info',
};

const FEED_STATUS_BADGE: Record<ExternalFeedState['last_status'], Status> = {
  ok: 'safe',
  not_modified: 'safe',
  never_synced: 'info',
  error: 'critical',
};

function statusLabel(status: ExternalAlertStatus) {
  if (status === 'pending') return 'Pending review';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'duplicate') return 'Duplicate';
  if (status === 'cancelled') return 'Cancelled';
  return 'Expired';
}

function severityTone(severity: string): Status {
  return SEVERITY_BADGE[severity.trim().toLowerCase()] ?? 'info';
}

function effectiveStatus(alert: ExternalAlertRecord, nowMs: number): ExternalAlertStatus {
  if (alert.verification_status === 'pending' && alert.expires_at) {
    const exp = Date.parse(alert.expires_at);
    if (Number.isFinite(exp) && exp <= nowMs) return 'expired';
  }
  return alert.verification_status;
}

export function ExternalAlertsPanel() {
  const { session, membership, role } = useAuth();
  const operationalRevision = useOperationalRevision();
  const [tab, setTab] = useState<AlertTab>('pending');
  const [revision, setRevision] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncLock = useRef(false);
  const [notice, setNotice] = useState('');
  const [syncError, setSyncError] = useState('');
  const [confirmState, setConfirmState] = useState<{
    alert: ExternalAlertRecord;
    decision: ExternalAlertDecision;
  } | null>(null);
  const [state, setState] = useState<{
    key: string;
    alerts?: ExternalAlertRecord[];
    feedState?: ExternalFeedState | null;
    error?: string;
  }>();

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
    revision,
    operationalRevision,
  ]);

  useEffect(() => {
    if (!authorized || !session || !membership) return;
    const controller = new AbortController();
    void loadExternalAlertsState(session, membership, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setState({ key: queryKey, alerts: res.alerts, feedState: res.feedState });
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            key: queryKey,
            error: err instanceof Error ? err.message : 'Unable to load external alerts.',
          });
        }
      });
    return () => {
      controller.abort();
    };
  }, [authorized, membership, queryKey, session]);

  const loading = authorized && state?.key !== queryKey;
  const loadError = state?.key === queryKey ? state.error : undefined;
  const alerts = state?.key === queryKey ? state.alerts ?? [] : [];
  const feedState = state?.key === queryKey ? state.feedState ?? null : null;

  const grouped = useMemo(() => {
    const nowMs = Date.now();
    const buckets: Record<AlertTab, ExternalAlertRecord[]> = {
      pending: [],
      approved: [],
      rejected: [],
      expired: [],
    };
    for (const a of alerts) {
      const eff = effectiveStatus(a, nowMs);
      if (eff === 'pending') buckets.pending.push(a);
      else if (eff === 'approved') buckets.approved.push(a);
      else if (eff === 'rejected' || eff === 'duplicate' || eff === 'cancelled') buckets.rejected.push(a);
      else buckets.expired.push(a);
    }
    return buckets;
  }, [alerts]);

  if (role !== 'coordinator' || !membership?.verified_at || membership.account_status !== 'active') {
    return null;
  }

  async function runSync() {
    if (syncLock.current || !session || !membership) return;
    syncLock.current = true;
    setSyncing(true);
    setNotice('');
    setSyncError('');
    try {
      const result = await triggerSachetSync(session, membership);
      setNotice(
        `SACHET sync finished (${result.status}): ${result.imported} new, ${result.updated} updated, ${result.unchanged} unchanged${
          result.malformed ? `, ${result.malformed} malformed skipped` : ''
        }.`,
      );
      setRevision((v) => v + 1);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'SACHET feed synchronization failed.');
    } finally {
      syncLock.current = false;
      setSyncing(false);
    }
  }

  const visibleAlerts = grouped[tab];
  const feedStatus = feedState?.last_status ?? 'never_synced';

  return (
    <section aria-label="External disaster alerts" className="stack">
      <div className="analytics-live-filters">
        <div>
          <h2>External Alerts (NDMA SACHET) · {grouped.pending.length} pending review</h2>
          <p className="data-source">
            External warnings require Coordinator approval before becoming CDARM operational incidents.{' '}
            {feedState?.last_successful_fetch_at
              ? `Last sync: ${new Date(feedState.last_successful_fetch_at).toLocaleString()}`
              : 'Not yet synchronized'}
          </p>
        </div>
        <div className="live-alert-actions">
          <StatusBadge
            status={FEED_STATUS_BADGE[feedStatus]}
            label={`Feed: ${feedStatus.replaceAll('_', ' ')}`}
          />
          <Button variant="primary" disabled={syncing} onClick={() => void runSync()}>
            {syncing ? 'Syncing…' : 'Sync Now'}
          </Button>
          <Button disabled={loading} onClick={() => setRevision((v) => v + 1)}>
            Refresh
          </Button>
        </div>
      </div>

      {notice && (
        <EmergencyBanner status="safe" title="External feed synchronized" onDismiss={() => setNotice('')}>
          {notice}
        </EmergencyBanner>
      )}
      {syncError && (
        <EmergencyBanner status="high" title="External sync failed" onDismiss={() => setSyncError('')}>
          {syncError}
        </EmergencyBanner>
      )}
      {feedState?.last_status === 'error' && feedState.last_error && !syncError && (
        <EmergencyBanner status="high" title="Last feed attempt reported an error">
          {feedState.last_error}
        </EmergencyBanner>
      )}

      <div className="live-alert-actions" role="tablist" aria-label="External alert status queues">
        {(
          [
            ['pending', `Pending review (${grouped.pending.length})`],
            ['approved', `Approved (${grouped.approved.length})`],
            ['rejected', `Rejected / Superseded (${grouped.rejected.length})`],
            ['expired', `Expired (${grouped.expired.length})`],
          ] as [AlertTab, string][]
        ).map(([key, text]) => (
          <Button
            key={key}
            variant={tab === key ? 'primary' : 'secondary'}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {text}
          </Button>
        ))}
      </div>

      {loading && <LoadingState label="Loading external SACHET alerts…" />}
      {loadError && (
        <EmergencyBanner status="high" title="External alerts unavailable">
          {loadError}
        </EmergencyBanner>
      )}

      {!loading && !loadError && visibleAlerts.length === 0 && (
        <Card
          title="No alerts in this queue"
          description={
            tab === 'pending'
              ? 'No unverified NDMA SACHET warnings are awaiting approval. Pending warnings are never shown as active CDARM incidents.'
              : `No ${tab} external alerts recorded for this community.`
          }
        />
      )}

      {visibleAlerts.length > 0 && (
        <div className="command-records">
          {visibleAlerts.map((alert) => {
            const eff = effectiveStatus(alert, Date.now());
            return (
              <Card
                key={alert.id}
                title={alert.headline || alert.event_type || 'NDMA SACHET Alert'}
                description={`Source: ${alert.source_name} · ${alert.cap_msg_type} · ${alert.source_identifier}`}
              >
                <div className="stack">
                  <p>
                    <StatusBadge status={severityTone(alert.severity)} label={alert.severity} />{' '}
                    <span>{statusLabel(eff)}</span> · <span>{alert.event_type || alert.category}</span>
                  </p>
                  <dl className="live-facts">
                    <dt>Issuing authority</dt>
                    <dd>{alert.sender || 'NDMA SACHET'}</dd>
                    <dt>Affected area</dt>
                    <dd>{alert.affected_area || 'Not specified'}</dd>
                    <dt>Issued</dt>
                    <dd>
                      {alert.source_published_at ? (
                        <time dateTime={alert.source_published_at}>
                          {new Date(alert.source_published_at).toLocaleString()}
                        </time>
                      ) : (
                        'Not provided'
                      )}
                    </dd>
                    <dt>Expires</dt>
                    <dd>
                      {alert.expires_at ? (
                        <time dateTime={alert.expires_at}>{new Date(alert.expires_at).toLocaleString()}</time>
                      ) : (
                        'Not specified'
                      )}
                    </dd>
                    <dt>Urgency / Certainty</dt>
                    <dd>
                      {alert.urgency} / {alert.certainty}
                    </dd>
                  </dl>
                  {alert.description && <p>{alert.description}</p>}
                  {alert.instructions && (
                    <p>
                      <strong>Safety instructions:</strong> {alert.instructions}
                    </p>
                  )}
                  {alert.rejection_reason && <p>Review note: {alert.rejection_reason}</p>}
                  {isSafeExternalUrl(alert.source_url) && (
                    <p>
                      <a href={alert.source_url} target="_blank" rel="noopener noreferrer">
                        Open original CAP XML
                      </a>
                    </p>
                  )}
                  {alert.linked_incident_id && (
                    <p>
                      <Link className="btn" to={`/response-matrix?incident=${alert.linked_incident_id}`}>
                        Open linked incident
                      </Link>
                    </p>
                  )}
                  {eff === 'pending' && (
                    <div className="live-alert-actions">
                      <Button
                        variant="primary"
                        onClick={() => setConfirmState({ alert, decision: 'approved' })}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => setConfirmState({ alert, decision: 'rejected' })}
                      >
                        Reject
                      </Button>
                      <Button onClick={() => setConfirmState({ alert, decision: 'duplicate' })}>
                        Mark Duplicate
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {confirmState && session && membership && (
        <ConfirmExternalAlertModal
          alert={confirmState.alert}
          decision={confirmState.decision}
          onClose={() => setConfirmState(null)}
          onCompleted={(msg) => {
            setConfirmState(null);
            setNotice(msg);
            setRevision((v) => v + 1);
            invalidateOperationalQueries();
          }}
        />
      )}
    </section>
  );
}

function ConfirmExternalAlertModal({
  alert,
  decision,
  onClose,
  onCompleted,
}: {
  alert: ExternalAlertRecord;
  decision: ExternalAlertDecision;
  onClose: () => void;
  onCompleted: (msg: string) => void;
}) {
  const { session, membership } = useAuth();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const actionTitle =
    decision === 'approved'
      ? 'Confirm external alert approval'
      : decision === 'rejected'
        ? 'Confirm external alert rejection'
        : 'Mark external alert as duplicate';

  async function confirm() {
    if (lock.current || !session || !membership) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await reviewExternalAlert(session, membership, alert.id, decision, reason);
      const summary =
        decision === 'approved'
          ? `Approved external alert ${alert.source_identifier} and linked operational incident ${result.linked_incident_id ?? ''}.`
          : decision === 'rejected'
            ? `Rejected external alert ${alert.source_identifier}. No incident was created.`
            : `Marked external alert ${alert.source_identifier} as duplicate.`;
      onCompleted(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save external alert review decision.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal open title={actionTitle} onClose={() => (!busy ? onClose() : undefined)}>
      <div className="stack">
        <p>
          <strong>Source:</strong> {alert.source_name} ({alert.source_identifier})
        </p>
        <p>{alert.headline || alert.event_type}</p>
        {decision === 'approved' ? (
          <EmergencyBanner status="warning" title="Incident creation confirmation">
            Approving creates a new operational CDARM incident using the existing incident workflow and notifies
            authorized Coordinators. This cannot be undone from here.
          </EmergencyBanner>
        ) : (
          <Textarea
            label={decision === 'rejected' ? 'Rejection reason (required)' : 'Duplicate note (optional)'}
            rows={3}
            maxLength={1000}
            value={reason}
            disabled={busy}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
          />
        )}
        {error && (
          <p role="alert" className="auth-message auth-message--error">
            {error}
          </p>
        )}
        <div className="live-alert-actions">
          <Button
            variant={decision === 'rejected' ? 'danger' : 'primary'}
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy
              ? 'Saving…'
              : decision === 'approved'
                ? 'Confirm Approve & Create Incident'
                : decision === 'rejected'
                  ? 'Confirm Reject'
                  : 'Confirm Mark Duplicate'}
          </Button>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
