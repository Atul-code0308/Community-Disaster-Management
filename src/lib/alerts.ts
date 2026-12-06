import { CircleHelp, CircleCheck, Info, OctagonAlert, ShieldCheck, TriangleAlert, Users, CircleAlert, type LucideIcon } from 'lucide-react';
import type { AlertLifecycle, AlertSeverity, AlertSource, CommunityAlert } from '@/data/alertTypes';
import type { Status } from '@/lib/status';

export const SEVERITY_META: Record<AlertSeverity, { label: string; icon: LucideIcon; tone: Status; rank: number }> = {
  critical: { label: 'CRITICAL', icon: OctagonAlert, tone: 'critical', rank: 0 },
  high: { label: 'HIGH', icon: TriangleAlert, tone: 'high', rank: 1 },
  medium: { label: 'MEDIUM', icon: CircleAlert, tone: 'warning', rank: 2 },
  low: { label: 'LOW', icon: CircleCheck, tone: 'safe', rank: 3 },
  info: { label: 'INFO', icon: Info, tone: 'info', rank: 4 },
};

export const SOURCE_META: Record<AlertSource, { label: string; icon: LucideIcon; note: string; optionLabel: string }> = {
  official: { label: 'OFFICIAL ALERT', icon: ShieldCheck, optionLabel: 'Official alert', note: 'Issued by the emergency operations desk. Follow the instructions given.' },
  community: { label: 'COMMUNITY REPORT', icon: Users, optionLabel: 'Community report', note: 'Shared by a community member or volunteer. Not yet confirmed by officials.' },
  unverified: { label: 'UNVERIFIED REPORT', icon: CircleHelp, optionLabel: 'Unverified report', note: 'Source and details are unconfirmed. Treat with caution and check official channels.' },
};

export const LIFECYCLE_META: Record<AlertLifecycle, { label: string; tone: Status | 'neutral' }> = {
  active: { label: 'Active', tone: 'neutral' },
  updated: { label: 'Updated', tone: 'info' },
  monitoring: { label: 'Monitoring', tone: 'inactive' },
  expiring: { label: 'Expiring soon', tone: 'warning' },
  expired: { label: 'Expired', tone: 'inactive' },
};

export type TimeFilter = 'all' | '1h' | '6h' | '24h' | '7d';
export const TIME_FILTERS: { value: TimeFilter; label: string; ms: number }[] = [
  { value: 'all', label: 'Any time', ms: Infinity },
  { value: '1h', label: 'Last hour', ms: 3_600_000 },
  { value: '6h', label: 'Last 6 hours', ms: 6 * 3_600_000 },
  { value: '24h', label: 'Last 24 hours', ms: 24 * 3_600_000 },
  { value: '7d', label: 'Last 7 days', ms: 7 * 24 * 3_600_000 },
];

export interface AlertFilters { query: string; severity: string; category: string; location: string; status: string; time: TimeFilter }
export const DEFAULT_FILTERS: AlertFilters = { query: '', severity: 'all', category: 'all', location: 'all', status: 'all', time: 'all' };
export const hasActiveFilters = (f: AlertFilters) => (Object.keys(DEFAULT_FILTERS) as (keyof AlertFilters)[]).some((k) => f[k] !== DEFAULT_FILTERS[k]);

/** Effective lifecycle: an alert past its expiry is shown as expired regardless of what was stored. */
export function effectiveStatus(a: CommunityAlert, now: number): AlertLifecycle {
  if (a.expiresAt && a.expiresAt.getTime() <= now) return 'expired';
  return a.status;
}

export function filterAlerts(alerts: CommunityAlert[], f: AlertFilters, now: number, categoryLabel: (c: string) => string): CommunityAlert[] {
  const q = f.query.trim().toLowerCase();
  const window = TIME_FILTERS.find((t) => t.value === f.time)?.ms ?? Infinity;
  return alerts
    .filter((a) => (f.severity === 'all' || a.severity === f.severity)
      && (f.category === 'all' || a.category === f.category)
      && (f.location === 'all' || a.location === f.location)
      && (f.status === 'all' || effectiveStatus(a, now) === f.status)
      && (window === Infinity || now - a.issuedAt.getTime() <= window)
      && (!q || [a.title, a.description, a.location, a.id, categoryLabel(a.category), SOURCE_META[a.source].label].some((s) => s.toLowerCase().includes(q))))
    .sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew) || SEVERITY_META[a.severity].rank - SEVERITY_META[b.severity].rank || b.issuedAt.getTime() - a.issuedAt.getTime());
}

/** Dashboard uses a 4-level severity; collapse the 5-level scale onto it. */
export const toDashboardSeverity = (s: AlertSeverity) => (s === 'critical' ? 'critical' : s === 'high' ? 'high' : s === 'medium' ? 'warning' : 'info') as 'critical' | 'high' | 'warning' | 'info';

export const EXPIRY_OPTIONS = [
  { value: '', label: 'No expiry (until cancelled)' },
  { value: '1', label: 'In 1 hour' }, { value: '3', label: 'In 3 hours' }, { value: '6', label: 'In 6 hours' },
  { value: '12', label: 'In 12 hours' }, { value: '24', label: 'In 24 hours' }, { value: '72', label: 'In 3 days' },
];
