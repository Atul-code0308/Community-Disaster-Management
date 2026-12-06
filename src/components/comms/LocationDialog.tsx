import { useState } from 'react';
import { Button, Modal, Select } from '@/components/ui';
import type { SharedLocation } from '@/data/commsTypes';
import { formatCoords, type Place } from '@/lib/commsPlaces';

export function LocationDialog({ open, places, onClose, onPick }: { open: boolean; places: Place[]; onClose: () => void; onPick: (l: SharedLocation) => void }) {
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Share a location" description="Attaches a place to your message. Coordinates match the Live Map demo data.">
      {open && <Form places={places} onClose={onClose} onPick={onPick} />}
    </Modal>
  );
}

function Form({ places, onClose, onPick }: { places: Place[]; onClose: () => void; onPick: (l: SharedLocation) => void }) {
  const [key, setKey] = useState(places[0]?.key ?? '');
  const place = places.find((p) => p.key === key);
  return (
    <form className="vdlg" onSubmit={(e) => { e.preventDefault(); if (place) { onPick(place.location); onClose(); } }}>
      <Select label="Place" value={key} onChange={(e) => setKey(e.target.value)} options={places.map((p) => ({ value: p.key, label: p.option }))} />
      {place && <p className="vdetail__muted" role="status">{place.location.label} · {formatCoords(place.location)}</p>}
      <div className="vdlg__foot"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!place}>Share location</Button></div>
    </form>
  );
}
