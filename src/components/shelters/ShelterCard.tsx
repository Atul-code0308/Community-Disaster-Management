import { HeartPulse, Info, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button } from '@/components/ui';
import type { MapShelter } from '@/data/mapTypes';
import type { ShelterContact } from '@/data/shelterData';
import { cn } from '@/lib/cn';
import { SHELTER_STATUS, shelterAvailable, shelterStatus } from '@/lib/shelterCore';
import { OccupancyBar } from './OccupancyBar';
import { ShelterStatusBadge } from './ShelterStatusBadge';

const MEDICAL = { none: { label: 'No on-site medical', tone: 'inactive' }, basic: { label: 'Basic medical', tone: 'info' }, full: { label: 'Full medical', tone: 'safe' } } as const;

export function ShelterCard({ s, contact, onManage }: { s: MapShelter; contact?: ShelterContact; onManage: (s: MapShelter) => void }) {
  const status = shelterStatus(s);
  const free = shelterAvailable(s);
  const med = MEDICAL[s.medical.level];
  return (
    <li className={cn('scard', `scard--${SHELTER_STATUS[status].tone}`)} data-shelter={s.id} data-status={status}>
      <div className="scard__head">
        <div className="scard__title">
          <h3 className="scard__name">{s.name}</h3>
          <p className="scard__addr"><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{s.address}</p>
        </div>
        <ShelterStatusBadge shelter={s} />
      </div>

      <OccupancyBar shelter={s} />
      <dl className="scard__nums">
        <div><dt>Capacity</dt><dd>{s.capacity.toLocaleString()}</dd></div>
        <div><dt>Occupied</dt><dd>{s.occupancy.toLocaleString()}</dd></div>
        <div className={cn('is-key', status === 'open' || status === 'near_capacity' ? '' : 'is-zero')}><dt>Available</dt><dd>{free.toLocaleString()}</dd></div>
      </dl>
      {status === 'closed' && <p className="scard__note"><Info size={16} aria-hidden="true" />Closed{s.standbyNote ? ` · ${s.standbyNote}` : ''}</p>}
      {status === 'full' && <p className="scard__note scard__note--crit"><Info size={16} aria-hidden="true" />Full. Direct people to another open shelter.</p>}

      <dl className="scard__facts">
        <div><dt>Accessibility</dt><dd>{s.accessibility.length ? <ul className="tags">{s.accessibility.map((a) => <li key={a}>{a}</li>)}</ul> : 'None listed'}</dd></div>
        <div><dt>Medical support</dt><dd><Badge tone={med.tone} className="badge--sm"><HeartPulse size={14} aria-hidden="true" />{med.label}</Badge><span className="scard__sub">{s.medical.summary}</span></dd></div>
        <div><dt>Facilities</dt><dd><ul className="tags">{s.facilities.map((f) => <li key={f}>{f}</li>)}</ul></dd></div>
        <div><dt>Contact</dt><dd>{contact ? <>{contact.name} <span className="scard__sub">{contact.role} · {contact.hours}</span><a className="scard__phone" href={`tel:${contact.phone}`}><Phone size={14} aria-hidden="true" />{contact.phone}</a></> : 'Not listed'}</dd></div>
      </dl>

      <div className="scard__actions">
        <Button variant="primary" onClick={() => onManage(s)} aria-label={`Manage ${s.name}`}>Manage</Button>
        <Link to={`/live-map?shelter=${encodeURIComponent(s.id)}`} className="btn btn--secondary btn--md" aria-label={`View ${s.name} on the Live Map`}><MapPin size={18} aria-hidden="true" />View on map</Link>
      </div>
    </li>
  );
}
