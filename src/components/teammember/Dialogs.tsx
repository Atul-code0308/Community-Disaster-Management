import { useEffect, useState } from 'react';
import { MapPin, Siren, Users } from 'lucide-react';
import { Badge, Button, Modal, Select, StatusBadge, Textarea } from '@/components/ui';
import { ALERT_STATUS_META, HAZARD_META } from '@/components/dashboard/meta';
import { ESCALATION_REASONS, type EscalationReason } from '@/data/coordinatorTypes';
import type { DashboardAlert } from '@/data/dashboardTypes';
import type { HelpRequest } from '@/data/helpTypes';
import type { MatrixIncident } from '@/data/matrixTypes';
import type { ActionResult, TeamMemberView } from '@/hooks/useTeamMember';
import { HELP_STAGE_META, helpTypeMeta, peopleLabel, requestLabel, specialNeedLabel, urgencyMeta } from '@/lib/help';
import { priorityToSeverity, STATUS_TITLE } from '@/lib/matrixCore';
import { ESCALATION_LABEL, NEXT_STAGE_LABEL, NOTE_MAX, nextFieldStage, stageHint, type RelevantAlert } from '@/lib/teamMember';
import { clockTime, relativeTime } from '@/lib/time';
import { NEXT_REQUEST_LABEL } from './RequestsPanel';

interface Common { now: number; onClose: () => void; onResult: (r: ActionResult) => void }
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="tm-fact"><dt>{label}</dt><dd>{children}</dd></div>;

/* ───────────── incident: read the details, post a progress update ───────────── */
export function IncidentDialog({ incident, view, now, onClose, onResult, onEscalate }: Common & { incident: MatrixIncident | null; view: TeamMemberView; onEscalate: (incidentId: string) => void }) {
  const [text, setText] = useState('');
  const [advance, setAdvance] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => { setText(''); setAdvance(false); setError(undefined); }, [incident?.id]);
  if (!incident) return <Modal open={false} onClose={onClose} title="Incident">{null}</Modal>;
  const next = nextFieldStage(incident.status);
  const hint = stageHint(incident.status);
  const H = HAZARD_META[incident.category];
  const submit = () => {
    const res = view.postProgress(incident, text, advance && next ? next : undefined);
    if (res.ok) { setText(''); setAdvance(false); setError(undefined); } else setError(res.error);
    onResult(res);
  };
  return (
    <Modal open size="lg" onClose={onClose} title={`${incident.id} · ${incident.type}`} description={`${incident.location} · reported ${relativeTime(incident.reportedAt, now)}`}
      footer={<><Button variant="secondary" onClick={() => onEscalate(incident.id)} leadingIcon={<Siren size={16} aria-hidden="true" />}>Escalate to coordinator</Button><Button onClick={onClose}>Close</Button></>}>
      <div className="tm-dialog">
        <p className="tm-dialog__badges">
          <StatusBadge status={priorityToSeverity(incident.priority)} />
          <span className="chip"><H.icon size={14} aria-hidden="true" />{H.label}</span>
          <Badge tone="info">{STATUS_TITLE[incident.status]}</Badge>
        </p>
        <p>{incident.description}</p>
        <dl className="tm-facts">
          <Fact label="Location"><MapPin size={14} aria-hidden="true" /> {incident.location}</Fact>
          <Fact label="People affected"><Users size={14} aria-hidden="true" /> {incident.peopleAffected.toLocaleString()}</Fact>
          <Fact label="Assigned team">{incident.team ?? 'None'}</Fact>
          <Fact label="Reported by">{incident.reporter}</Fact>
        </dl>
        <section aria-labelledby="tm-inc-res"><h3 id="tm-inc-res" className="tm-sub">Resources</h3>
          {incident.resources.length === 0 ? <p className="tm-empty">None listed yet.</p> : (
            <ul className="tm-list">{incident.resources.map((r) => <li key={r.id} className="tm-list__row"><span className="tm-list__name">{r.name}{r.quantity > 1 ? ` × ${r.quantity}` : ''}</span><Badge tone={r.state === 'assigned' ? 'safe' : r.state === 'requested' ? 'warning' : 'high'} className="badge--sm">{r.state === 'assigned' ? 'Assigned' : r.state === 'requested' ? 'Requested' : 'Still needed'}</Badge></li>)}</ul>
          )}
        </section>
        <section aria-labelledby="tm-inc-log"><h3 id="tm-inc-log" className="tm-sub">Updates</h3>
          {incident.log.length === 0 ? <p className="tm-empty">No updates recorded yet.</p> : (
            <ol className="tm-log">{incident.log.slice(0, 6).map((e) => <li key={e.id}><span>{e.text}{e.author ? ` — ${e.author}` : ''}</span><time dateTime={e.at.toISOString()} title={clockTime(e.at)}>{relativeTime(e.at, now)}</time></li>)}</ol>
          )}
        </section>
        <section aria-labelledby="tm-inc-form" className="tm-form">
          <h3 id="tm-inc-form" className="tm-sub">Post a progress update</h3>
          <Textarea label="What is happening?" rows={3} value={text} maxLength={NOTE_MAX} onChange={(e) => { setText(e.target.value); setError(undefined); }} error={error}
            hint="Visible to the coordinator and your team (demo: kept in this tab only)." />
          {next ? (
            <label className="check"><input type="checkbox" checked={advance} onChange={(e) => setAdvance(e.target.checked)} />
              <span>Also set status to “{NEXT_STAGE_LABEL[next]}”<span className="check__hint">Currently “{STATUS_TITLE[incident.status]}”. You cannot skip steps or close the incident.</span></span></label>
          ) : <p className="tm-empty">{hint}</p>}
          <div className="row-actions"><Button variant="primary" onClick={submit} disabled={!text.trim()}>Post update</Button></div>
          <p className="tm-limits">Assigning teams, changing priority and closing incidents are coordinator decisions. Need one? Use “Escalate to coordinator”.</p>
        </section>
      </div>
    </Modal>
  );
}

/* ───────────── help request ───────────── */
export function RequestDialog({ request, now, onClose, onAdvance }: Omit<Common, 'onResult'> & { request: HelpRequest | null; onAdvance: (r: HelpRequest) => void }) {
  if (!request) return <Modal open={false} onClose={onClose} title="Help request">{null}</Modal>;
  const T = helpTypeMeta(request.type); const u = urgencyMeta(request.urgency); const st = HELP_STAGE_META[request.stage]; const next = NEXT_REQUEST_LABEL[request.stage];
  return (
    <Modal open onClose={onClose} title={`${requestLabel(request)} · ${T.label}`} description={`${request.location} · ${relativeTime(request.createdAt, now)}`}
      footer={<>{next && <Button variant="primary" onClick={() => onAdvance(request)}>{next}</Button>}<Button onClick={onClose}>Close</Button></>}>
      <div className="tm-dialog">
        <p className="tm-dialog__badges"><StatusBadge status={u.tone} label={u.label} /><Badge tone={st.tone}>{st.label}</Badge></p>
        <p>{request.description || 'No description was given.'}</p>
        <dl className="tm-facts">
          <Fact label="Location"><MapPin size={14} aria-hidden="true" /> {request.location}</Fact>
          <Fact label="People"><Users size={14} aria-hidden="true" /> {peopleLabel(request.people)}</Fact>
          <Fact label="Assigned team">{request.assignedTeam ?? 'None'}</Fact>
          <Fact label="Special needs">{request.specialNeeds.length ? request.specialNeeds.map(specialNeedLabel).join(', ') : 'None given'}</Fact>
        </dl>
        <ol className="tm-log">{[...request.history].reverse().map((h) => <li key={h.stage}><span>{HELP_STAGE_META[h.stage].label}</span><time dateTime={h.at.toISOString()} title={clockTime(h.at)}>{relativeTime(h.at, now)}</time></li>)}</ol>
      </div>
    </Modal>
  );
}

/* ───────────── alert (read-only) ───────────── */
export function AlertDialog({ item, now, onClose }: Omit<Common, 'onResult'> & { item: RelevantAlert | null }) {
  if (!item) return <Modal open={false} onClose={onClose} title="Alert">{null}</Modal>;
  const a: DashboardAlert = item.alert; const H = HAZARD_META[a.category]; const st = ALERT_STATUS_META[a.status];
  return (
    <Modal open onClose={onClose} title={a.title} description={`${a.id} · issued ${relativeTime(a.issuedAt, now)}`} footer={<Button onClick={onClose}>Close</Button>}>
      <div className="tm-dialog">
        <p className="tm-dialog__badges"><StatusBadge status={a.severity} /><span className="chip"><H.icon size={14} aria-hidden="true" />{H.label}</span><Badge tone={st.tone}>{st.label}</Badge></p>
        <p>{a.description}</p>
        <dl className="tm-facts"><Fact label="Location"><MapPin size={14} aria-hidden="true" /> {a.location}</Fact><Fact label="Why you see this">{item.reasons.join(' · ')}</Fact></dl>
      </div>
    </Modal>
  );
}

/* ───────────── escalate to the coordinator ───────────── */
export function EscalateDialog({ open, incidentId, view, onClose, onResult }: Omit<Common, 'now'> & { open: boolean; incidentId?: string; view: TeamMemberView }) {
  const [reason, setReason] = useState<EscalationReason | ''>('');
  const [about, setAbout] = useState(incidentId ?? '');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<{ reason?: string; details?: string; form?: string }>({});
  useEffect(() => { if (open) { setReason(''); setDetails(''); setErrors({}); setAbout(incidentId ?? ''); } }, [open, incidentId]);
  const submit = () => {
    const res = view.escalate(reason as EscalationReason, details, about || undefined);
    if (res.ok) onClose(); else setErrors(res.errors ?? { form: res.error });
    onResult(res);
  };
  return (
    <Modal open={open} onClose={onClose} title="Escalate to coordinator" description="Use this when you need a decision or help that is not yours to give: more people, equipment, a safety call."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="danger" onClick={submit} leadingIcon={<Siren size={16} aria-hidden="true" />}>Send to coordinator</Button></>}>
      <div className="tm-dialog tm-form">
        <Select label="What do you need?" required value={reason} placeholder="Choose one" onChange={(e) => { setReason(e.target.value as EscalationReason); setErrors({}); }} error={errors.reason}
          options={ESCALATION_REASONS.map((r) => ({ value: r, label: `${ESCALATION_LABEL[r].label} (${ESCALATION_LABEL[r].hint})` }))} />
        <Select label="Which incident is it about?" value={about} onChange={(e) => setAbout(e.target.value)}
          options={[{ value: '', label: 'Not about one incident' }, ...view.incidents.map((i) => ({ value: i.id, label: `${i.id} · ${i.type}` }))]} />
        <Textarea label="Details for the coordinator" required rows={4} value={details} maxLength={NOTE_MAX} onChange={(e) => { setDetails(e.target.value); setErrors({}); }} error={errors.details ?? errors.form}
          hint="Say where you are, what is happening and what you need. In a life-threatening emergency, call your local emergency number first." />
        <p className="tm-limits">Demo: this goes to the coordinator’s activity feed and your team chat only. No real dispatcher is contacted.</p>
      </div>
    </Modal>
  );
}
