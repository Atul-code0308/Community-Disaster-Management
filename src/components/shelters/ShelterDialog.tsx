import { useState } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Input, Modal } from '@/components/ui';
import type { MapShelter } from '@/data/mapTypes';
import { canClose, shelterAvailable, validateOccupancyChange } from '@/lib/shelterCore';
import { OccupancyBar } from './OccupancyBar';
import { ShelterStatusBadge } from './ShelterStatusBadge';

interface Props {
  shelter: MapShelter | null;
  onClose: () => void;
  onChange: (s: MapShelter, delta: number) => void;
  onToggleOpen: (s: MapShelter, open: boolean) => void;
}

export function ShelterDialog({ shelter, onClose, onChange, onToggleOpen }: Props) {
  return (
    <Modal open={!!shelter} onClose={onClose} size="md" title={shelter?.name ?? 'Shelter'} description={shelter?.address} footer={<Button onClick={onClose}>Close</Button>}>
      {shelter && <Body s={shelter} onChange={onChange} onToggleOpen={onToggleOpen} />}
    </Modal>
  );
}

function Body({ s, onChange, onToggleOpen }: { s: MapShelter; onChange: Props['onChange']; onToggleOpen: Props['onToggleOpen'] }) {
  const [notice, setNotice] = useState<string | null>(null);
  const [inQty, setInQty] = useState('1');
  const [outQty, setOutQty] = useState('1');
  const [err, setErr] = useState<{ kind: 'in' | 'out'; msg: string } | null>(null);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const free = shelterAvailable(s);

  const apply = (kind: 'in' | 'out') => {
    const raw = kind === 'in' ? inQty : outQty;
    const n = raw.trim() === '' ? NaN : Number(raw);
    const delta = kind === 'in' ? n : -n;
    const msg = validateOccupancyChange(s, delta);
    if (msg) { setErr({ kind, msg }); setNotice(null); return; }
    setErr(null); onChange(s, delta);
    setNotice(kind === 'in' ? `${n} ${n === 1 ? 'person' : 'people'} checked in.` : `${n} ${n === 1 ? 'person' : 'people'} checked out.`);
  };

  return (
    <div className="rdlg">
      <p className="mx-notice-slot" role="status" aria-live="polite">{notice && <span className="mx-notice"><Check size={16} aria-hidden="true" />{notice}</span>}</p>
      <section className="rdlg__sec" aria-label="Occupancy">
        <div className="rdlg__row"><ShelterStatusBadge shelter={s} /></div>
        <OccupancyBar shelter={s} large />
        <dl className="scard__nums">
          <div><dt>Capacity</dt><dd>{s.capacity.toLocaleString()}</dd></div>
          <div><dt>Occupied</dt><dd>{s.occupancy.toLocaleString()}</dd></div>
          <div className="is-key"><dt>Available</dt><dd>{free.toLocaleString()}</dd></div>
        </dl>
      </section>

      {s.open ? (
        <>
          <form className="mx-form" aria-label="Check people in" onSubmit={(e) => { e.preventDefault(); apply('in'); }}>
            <h4 className="mx-form__title">Check people in</h4>
            <Input label="People arriving" type="number" min={1} value={inQty} onChange={(e) => setInQty(e.target.value)} hint={`Up to ${free.toLocaleString()} spaces available`}
              error={err?.kind === 'in' ? err.msg : undefined} />
            <div className="mx-form__buttons"><Button type="submit" variant="primary" disabled={free === 0}>Check in</Button></div>
          </form>
          <form className="mx-form" aria-label="Check people out" onSubmit={(e) => { e.preventDefault(); apply('out'); }}>
            <h4 className="mx-form__title">Check people out</h4>
            <Input label="People leaving" type="number" min={1} value={outQty} onChange={(e) => setOutQty(e.target.value)} hint={`${s.occupancy.toLocaleString()} currently checked in`}
              error={err?.kind === 'out' ? err.msg : undefined} />
            <div className="mx-form__buttons"><Button type="submit" disabled={s.occupancy === 0}>Check out</Button></div>
          </form>
          <section className="mx-form" aria-label="Close shelter">
            <h4 className="mx-form__title">Close shelter</h4>
            {!canClose(s) ? <p className="mx-form__note">{s.occupancy.toLocaleString()} {s.occupancy === 1 ? 'person is' : 'people are'} still checked in. Check everyone out before closing.</p>
              : confirmingClose ? <p className="mx-form__note">Close <strong>{s.name}</strong>? It will stop accepting people and show as CLOSED on the Dashboard and the Live Map. You can open it again later.</p>
              : <p className="mx-form__hint">No one is checked in. Closing puts this shelter on standby.</p>}
            <div className="mx-form__buttons">
              {confirmingClose && canClose(s) ? (
                <>
                  <Button variant="danger" onClick={() => { onToggleOpen(s, false); setConfirmingClose(false); setNotice('Shelter closed.'); }}>Yes, close shelter</Button>
                  <Button autoFocus onClick={() => setConfirmingClose(false)}>Keep it open</Button>
                </>
              ) : <Button disabled={!canClose(s)} onClick={() => setConfirmingClose(true)}>Close shelter…</Button>}
            </div>
          </section>
        </>
      ) : (
        <section className="mx-form" aria-label="Open shelter">
          <h4 className="mx-form__title">Open shelter</h4>
          <p className="mx-form__hint">{s.standbyNote ? `${s.standbyNote}. ` : ''}Opening makes its {s.capacity.toLocaleString()} spaces available for check-in.</p>
          <div className="mx-form__buttons"><Button variant="primary" onClick={() => { onToggleOpen(s, true); setNotice('Shelter opened. You can now check people in.'); }}>Open shelter</Button></div>
        </section>
      )}
      <p className="mx-form__hint">Shown on the <Link to="/">Dashboard</Link> and the <Link to={`/live-map?shelter=${encodeURIComponent(s.id)}`}>Live Map</Link> too.</p>
    </div>
  );
}
