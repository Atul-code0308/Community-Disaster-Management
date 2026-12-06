import type { LatLng } from '@/data/mapTypes';

/** Flat "world" the demo map is drawn in: 1 unit = 5 m. Replace this module's callers with a real map SDK later. */
export const UNITS_PER_M = 0.2;
export interface Pt { x: number; y: number }

const M_PER_DEG_LAT = 110_574;
const M_PER_DEG_LNG = 111_320;

export interface Projection {
  world: { w: number; h: number };
  fromMeters(east: number, north: number): LatLng;
  toWorld(p: LatLng): Pt;
  toLatLng(p: Pt): LatLng;
  /** Flat-earth distance in metres (fine at city scale). */
  distanceM(a: LatLng, b: LatLng): number;
}

export function makeProjection(center: LatLng, halfWidthM: number, halfHeightM: number): Projection {
  const lngScale = M_PER_DEG_LNG * Math.cos((center.lat * Math.PI) / 180);
  const w = halfWidthM * 2 * UNITS_PER_M;
  const h = halfHeightM * 2 * UNITS_PER_M;
  return {
    world: { w, h },
    fromMeters: (e, n) => ({ lat: center.lat + n / M_PER_DEG_LAT, lng: center.lng + e / lngScale }),
    toWorld: (p) => ({
      x: w / 2 + (p.lng - center.lng) * lngScale * UNITS_PER_M,
      y: h / 2 - (p.lat - center.lat) * M_PER_DEG_LAT * UNITS_PER_M,
    }),
    toLatLng: (pt) => ({
      lat: center.lat - (pt.y - h / 2) / UNITS_PER_M / M_PER_DEG_LAT,
      lng: center.lng + (pt.x - w / 2) / UNITS_PER_M / lngScale,
    }),
    distanceM: (a, b) => Math.hypot((a.lng - b.lng) * lngScale, (a.lat - b.lat) * M_PER_DEG_LAT),
  };
}

export const pathD = (pts: Pt[], close = false) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + (close ? 'Z' : '');

/** Smooth closed/open path through points (Catmull-Rom → cubic Bézier). Used for parks and contours. */
export function smoothD(pts: Pt[], close = false): string {
  if (pts.length < 3) return pathD(pts, close);
  const p = close ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
  let d = `M${p[1].x.toFixed(1)} ${p[1].y.toFixed(1)}`;
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return close ? d + 'Z' : d;
}

export function centroid(pts: Pt[]): Pt {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const f = p.x * q.y - q.x * p.y;
    a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
  }
  if (Math.abs(a) < 1e-6) return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/** Point halfway along a polyline. */
export function midpoint(pts: Pt[]): Pt {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let half = lens.reduce((s, l) => s + l, 0) / 2;
  for (let i = 0; i < lens.length; i++) {
    if (half <= lens[i]) { const t = lens[i] ? half / lens[i] : 0; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }; }
    half -= lens[i];
  }
  return pts[pts.length - 1];
}

export function ptInBounds(p: Pt, w: number, h: number) { return p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h; }
