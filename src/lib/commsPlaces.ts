import { getMapData } from '@/data/mapData';
import type { SharedLocation } from '@/data/commsTypes';

export interface Place { key: string; option: string; location: SharedLocation }

/** Places a coordinator can share: their (simulated) current position, open incidents and shelters of the community. Same coordinates as the Live Map. */
export function placesFor(communityId: string): Place[] {
  const m = getMapData(communityId);
  const here: Place = {
    key: 'here', option: 'My current location (simulated)',
    location: { label: 'Coordinator position', detail: 'Simulated current location', lat: m.demoUserPosition.lat, lng: m.demoUserPosition.lng },
  };
  const incidents = m.incidents.filter((i) => i.stage !== 'resolved').map((i): Place => ({
    key: `incident:${i.id}`, option: `Incident ${i.id} · ${i.location}`, location: { label: `${i.id} · ${i.location}`, detail: i.type, lat: i.position.lat, lng: i.position.lng },
  }));
  const shelters = m.shelters.map((s): Place => ({
    key: `shelter:${s.id}`, option: `Shelter · ${s.name}`, location: { label: s.name, detail: s.address, lat: s.position.lat, lng: s.position.lng, shelterId: s.id },
  }));
  return [here, ...incidents, ...shelters];
}

export const formatCoords = (l: { lat: number; lng: number }) => `${l.lat.toFixed(4)}, ${l.lng.toFixed(4)}`;
