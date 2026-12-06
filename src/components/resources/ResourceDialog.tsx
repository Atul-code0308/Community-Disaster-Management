import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Input, Modal, Select } from '@/components/ui';
import type { MatrixIncident } from '@/data/matrixTypes';
import type { ResourceView } from '@/data/resourceTypes';
import { SEVERITY_META } from '@/lib/alerts';
import { CATEGORY_LABEL, fmtQty, resolveResource, validateAdjust, validateAssign } from '@/lib/resourceCore';
import { ResourceStatusBadge } from './ResourceStatusBadge';
import { UtilizationBar } from './UtilizationBar';

interface Props {
  resource: ResourceView | null;
  /** Open incidents of this community (from the Response Matrix). */
  incidents: MatrixIncident[];
  /** Which part the card button asked for; it gets focus first. */
  focus: 'assign' | 'stock';
  onClose: () => void;
  onAssign: (r: ResourceView, incidentId: string, quantity: number) => void;
  onRelease: (allocationId: string) => void;
  onAdjust: (r: ResourceView, next: { quantity: number; reserved: number; outOfService: number }) => void;
}

export function ResourceDialog({ resource: r, incidents, focus, onClose, onAssign, onRelease, onAdjust }: Props) {
  return (
    <Modal open={!!r} onClose={onClose} size="lg" title={r?.name ?? 'Resource'} description={r ? `${CATEGORY_LABEL[r.category]} · ${r.location}` : undefined}
      footer={<Button onClick={onClose}>Close</Button>}>
      {r && <Body r={r} incidents={incidents} focus={focus} onAssign={onAssign} onRelease={onRelease} onAdjust={onAdjust} />}
    </Modal>
  );
}

function Body({ r, incidents, focus, onAssign, onRelease, onAdjust }: Omit<Props, 'resource' | 'onClose'> & { r: ResourceView }) {
  const [notice, setNotice] = useState<string | null>(null);
  const incidentById = useMemo(() => new Map(incidents.map((i) => [i.id, i])), [incidents]);
  const done = (msg: string) => setNotice(msg);
  return (
    <div className="rdlg">
      <p className="mx-notice-slot" role="status" aria-live="polite">{notice && <span className="mx-notice"><Check size={16} aria-hidden="true" />{notice}</span>}</p>

      <section className="rdlg__sec" aria-label="Stock">
        <div className="rdlg__row"><ResourceStatusBadge status={r.status} /></div>
        <dl className="rcard__nums">
          <div><dt>Quantity</dt><dd>{fmtQty(r.quantity, r.unit)}</dd></div>
          <div><dt>Available</dt><dd>{fmtQty(r.available, r.unit)}</dd></div>
          <div><dt>Deployed</dt><dd>{fmtQty(r.deployedTotal, r.unit)}</dd></div>
          <div className="is-key"><dt>Remaining</dt><dd>{fmtQty(r.remaining, r.unit)}</dd></div>
        </dl>
        <UtilizationBar r={r} large />
      </section>

      <section className="rdlg__sec" aria-labelledby="rdlg-assignments">
        <h3 id="rdlg-assignments" className="mx-section__title">ASSIGNMENTS</h3>
        {r.deployed === 0 && r.allocations.length === 0 && <p className="mx-form__hint">Nothing is deployed from this line.</p>}
        <ul className="rdlg__list">
          {r.deployed > 0 && <li><span>{fmtQty(r.deployed, r.unit)} already in the field <span className="mx-form__hint">(not linked to an incident here)</span></span></li>}
          {r.allocations.map((a) => {
            const inc = incidentById.get(a.incidentId);
            return (
              <li key={a.id} data-allocation={a.id}>
                <span><strong>{a.incidentId}</strong>{inc ? ` · ${inc.type}` : ''} — {fmtQty(a.quantity, a.unit)}</span>
                <Button size="sm" onClick={() => { onRelease(a.id); done(`${fmtQty(a.quantity, a.unit)} released from ${a.incidentId}.`); }} aria-label={`Release ${fmtQty(a.quantity, a.unit)} from ${a.incidentId}`}>Release</Button>
              </li>
            );
          })}
        </ul>
        <p className="mx-form__hint">Assigned resources also appear on the incident in the <Link to="/response-matrix">Response Matrix</Link>.</p>
      </section>

      <AssignForm r={r} incidents={incidents} autoFocus={focus === 'assign'} onSubmit={(id, q) => { onAssign(r, id, q); done(`${fmtQty(q, r.unit)} assigned to ${id}.`); }} />
      <StockForm key={`${r.quantity}-${r.reserved}-${r.outOfService}`} r={r} autoFocus={focus === 'stock'} onSubmit={(n) => { onAdjust(r, n); done('Stock updated.'); }} />
    </div>
  );
}

function AssignForm({ r, incidents, autoFocus, onSubmit }: { r: ResourceView; incidents: MatrixIncident[]; autoFocus: boolean; onSubmit: (incidentId: string, q: number) => void }) {
  const [incidentId, setIncidentId] = useState('');
  const [qty, setQty] = useState('1');
  const [touched, setTouched] = useState(false);
  const n = Number(qty);
  const error = validateAssign(r, qty.trim() === '' ? NaN : n, incidentId);
  const blocked = r.status === 'out_of_service' || r.remaining === 0;
  const options = incidents.map((i) => ({ value: i.id, label: `${i.id} · ${i.type} · ${SEVERITY_META[i.priority].label}` }));
  return (
    <form className="mx-form" aria-label="Assign to incident" onSubmit={(e) => {
      e.preventDefault(); setTouched(true);
      if (!error) { onSubmit(incidentId, n); setQty('1'); setTouched(false); }
    }}>
      <h4 className="mx-form__title">Assign to an incident</h4>
      {blocked ? (
        <p className="mx-form__note">{r.status === 'out_of_service' ? 'This line is out of service.' : 'Nothing is left to assign. Release an assignment or add stock first.'}</p>
      ) : incidents.length === 0 ? (
        <p className="mx-form__note">There are no open incidents to assign to.</p>
      ) : (
        <>
          <Select label="Incident" placeholder="Choose an incident…" options={options} value={incidentId} onChange={(e) => setIncidentId(e.target.value)} autoFocus={autoFocus} />
          <Input label={`Quantity (${r.unit})`} type="number" min={1} max={r.remaining} value={qty} onChange={(e) => setQty(e.target.value)}
            hint={`Up to ${fmtQty(r.remaining, r.unit)} remaining`} error={touched && error && incidentId ? error : undefined} />
          {touched && error && !incidentId && <p className="field__error" role="alert">{error}</p>}
          <div className="mx-form__buttons"><Button type="submit" variant="primary">Assign</Button></div>
        </>
      )}
    </form>
  );
}

function StockForm({ r, autoFocus, onSubmit }: { r: ResourceView; autoFocus: boolean; onSubmit: (n: { quantity: number; reserved: number; outOfService: number }) => void }) {
  const [q, setQ] = useState(String(r.quantity));
  const [res, setRes] = useState(String(r.reserved));
  const [oos, setOos] = useState(String(r.outOfService));
  const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
  const next = { quantity: num(q), reserved: num(res), outOfService: num(oos) };
  const error = validateAdjust(r, next);
  const valid = !error;
  const preview = valid ? resolveResource({ ...r }, next, r.allocations) : null;
  const changed = next.quantity !== r.quantity || next.reserved !== r.reserved || next.outOfService !== r.outOfService;
  return (
    <form className="mx-form" aria-label="Update stock" onSubmit={(e) => { e.preventDefault(); if (valid && changed) onSubmit(next); }}>
      <h4 className="mx-form__title">Update stock</h4>
      <div className="rdlg__fields">
        <Input label={`Quantity held (${r.unit})`} type="number" min={0} value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus} />
        <Input label="Reserved" type="number" min={0} value={res} onChange={(e) => setRes(e.target.value)} hint="Held back for planned use" />
        <Input label="Out of service" type="number" min={0} value={oos} onChange={(e) => setOos(e.target.value)} hint="Damaged, empty or under repair" />
      </div>
      {error ? <p className="field__error" role="alert">{error}</p> : preview && changed && (
        <p className="mx-form__note" role="status">After saving: <strong>{fmtQty(preview.remaining, r.unit)}</strong> remaining · status <strong>{preview.status.replace(/_/g, ' ').toUpperCase()}</strong></p>
      )}
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary" disabled={!valid || !changed}>Save stock</Button>
        <Button onClick={() => { setOos(q); setRes('0'); }} disabled={r.outOfService >= r.quantity}>Mark all out of service</Button>
        <Button onClick={() => setOos('0')} disabled={Number(oos) === 0}>Return to service</Button>
        <Button variant="ghost" onClick={() => { setQ(String(r.quantity)); setRes(String(r.reserved)); setOos(String(r.outOfService)); }} disabled={!changed}>Reset</Button>
      </div>
    </form>
  );
}
