import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, FastForward, Plus } from 'lucide-react';
import { Badge, Button, Card, EmergencyBanner, StatusBadge } from '@/components/ui';
import { SeverityBadge } from '@/components/alerts/badges';
import { MATRIX_STATUS_META } from '@/components/matrix/meta';
import type { IncidentReport } from '@/data/alertTypes';
import { MATRIX_STATUSES, type MatrixIncident } from '@/data/matrixTypes';
import { SEVERITY_META } from '@/lib/alerts';
import { TRACKER_HINT, typeLabel } from '@/lib/incidents';
import { statusRank, TIMELINE_LABEL } from '@/lib/matrixCore';
import { StageTracker } from './StageTracker';

const AUTO_ADVANCE_MS = 5000;
/** The demo desk works through the report by itself up to here; the later steps are advanced with the button (or in the Response Matrix). */
const AUTO_UNTIL = statusRank('team_assigned');
const LAST = MATRIX_STATUSES.length - 1;

interface Props {
  report: IncidentReport;
  /** The same incident as the Response Matrix shows it (status, priority, team, step times). */
  incident: MatrixIncident;
  /** Moves the incident one step forward (demo). */
  onAdvance: () => void;
  onNew: () => void;
}

export function IncidentConfirmation({ report, incident, onAdvance, onNew }: Props) {
  const idx = statusRank(incident.status);
  const pct = Math.round((idx / LAST) * 100);
  const m = MATRIX_STATUS_META[incident.status];
  const pr = SEVERITY_META[incident.priority];
  const next = idx < LAST ? MATRIX_STATUSES[idx + 1] : null;

  // Demo only: simulate the desk working through the report (reported → verified → prioritized → team assigned).
  useEffect(() => {
    if (idx >= AUTO_UNTIL) return;
    const t = window.setTimeout(onAdvance, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(t);
  }, [idx, onAdvance]);

  return (
    <div className="stack">
      <div className="confirm-hero" role="status">
        <p className="confirm-hero__eyebrow"><CircleCheck size={28} aria-hidden="true" />INCIDENT REPORTED</p>
        <p><span className="sr-only">Incident ID: </span><span className="confirm-hero__id">{report.id}</span></p>
        <p>{report.anonymous ? 'Submitted anonymously — save this ID, you will not receive updates by phone or email.' : 'Keep this ID to follow your report. Updates appear below.'}</p>
      </div>
      <EmergencyBanner status="info" title="Demo only">This report stays in this browser session and was not sent to any real emergency service. In a real emergency, contact your local emergency number.</EmergencyBanner>

      <Card title="Report summary">
        <dl className="confirm-facts">
          <div><dt>Incident ID</dt><dd>{report.id}</dd></div>
          <div><dt>Current status</dt><dd><Badge tone={m.tone}><m.icon size={16} aria-hidden="true" />{TIMELINE_LABEL[incident.status]}</Badge></dd></div>
          <div><dt>Assigned team</dt><dd>{incident.team ?? 'Verification Desk (triage)'}</dd></div>
          <div><dt>Priority</dt><dd><StatusBadge status={pr.tone} label={pr.label} size="sm" /></dd></div>
          <div><dt>Severity reported</dt><dd><SeverityBadge severity={report.severity} size="sm" /></dd></div>
          <div><dt>Type</dt><dd>{typeLabel(report.incidentType)}</dd></div>
          <div><dt>Location</dt><dd>{report.location}</dd></div>
          <div><dt>People affected</dt><dd>{report.peopleAffected}</dd></div>
          <div><dt>Medical assistance</dt><dd>{report.medicalNeeded ? 'Required' : 'Not required'}</dd></div>
          <div><dt>Reported</dt><dd>{report.reportedAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
          <div><dt>Reporter</dt><dd>{report.anonymous ? 'Anonymous' : report.contact?.name || 'Contact provided'}</dd></div>
        </dl>
      </Card>

      <Card title="Response progress" description={`${TIMELINE_LABEL[incident.status]} — ${TRACKER_HINT[incident.status]}`}>
        <div className="progress-meter">
          <div className="progress-meter__text"><span>Step {idx + 1} of {MATRIX_STATUSES.length}</span><span>{pct}%</span></div>
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Response progress"><span className={`meter__fill ${incident.status === 'resolved' ? 'meter__fill--safe' : ''}`} style={{ width: `${pct}%` }} /></div>
        </div>
        <div style={{ marginTop: 'var(--sp-5)' }}><StageTracker incident={incident} /></div>
        {next && idx >= AUTO_UNTIL && (
          <div style={{ marginTop: 'var(--sp-5)' }}><Button size="sm" leadingIcon={<FastForward size={16} aria-hidden="true" />} onClick={onAdvance}>Simulate next step: {TIMELINE_LABEL[next]} (demo)</Button></div>
        )}
        {idx < AUTO_UNTIL && <p className="form-note" style={{ marginTop: 'var(--sp-4)' }}>Progress is simulated and advances every few seconds for demonstration. Coordinators can also move it in the <Link to="/response-matrix">Response Matrix</Link>.</p>}
        {idx >= AUTO_UNTIL && next && <p className="form-note" style={{ marginTop: 'var(--sp-4)' }}>This is the same status the <Link to="/response-matrix">Response Matrix</Link> shows. Coordinators move it there; the button simulates that for the demo.</p>}
      </Card>

      <div className="report-actions">
        <Button variant="primary" leadingIcon={<Plus size={18} aria-hidden="true" />} onClick={onNew}>Report another incident</Button>
        <Link to="/" className="btn btn--secondary btn--md">View on dashboard</Link>
      </div>
    </div>
  );
}
