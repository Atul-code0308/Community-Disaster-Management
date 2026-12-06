import type { MapFeature } from '@/data/mapTypes';
import { centroid, midpoint, type Projection, type Pt } from './geo';

/** World-space anchor of any feature (marker position, zone centroid, road midpoint). */
export function featurePoint(f: MapFeature, proj: Projection): Pt {
  switch (f.kind) {
    case 'flood_zone': case 'fire_zone': case 'evacuation_zone': case 'safe_zone': return centroid(f.ring.map(proj.toWorld));
    case 'blocked_road': return midpoint(f.path.map(proj.toWorld));
    case 'incident': case 'shelter': case 'team': case 'hospital': case 'police': case 'fire_station': return proj.toWorld(f.position);
  }
}

export const formatLatLng = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
