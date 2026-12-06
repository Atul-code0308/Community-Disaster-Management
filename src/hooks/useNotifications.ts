import { useMemo } from 'react';
import { getInventory } from '@/data/resourceData';
import { useDashboard } from '@/hooks/useDashboard';
import { useNotifyPrefs, type NotifyKey } from '@/hooks/useNotifyPrefs';
import { effectiveStatus, SEVERITY_META } from '@/lib/alerts';
import { resolveAll } from '@/lib/resourceCore';
import type { Status } from '@/lib/status';
import { useComms } from '@/store/CommsStore';
import { useResponseStore } from '@/store/ResponseStore';

export interface NotificationItem { id: string; kind: NotifyKey; title: string; detail: string; to: string; tone: Status }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * What needs attention right now, built from the same shared state as the pages themselves
 * (alerts, incidents, messages, resources, shelters). Honours the choices made in Settings.
 */
export function useNotifications(communityId: string, now: number): NotificationItem[] {
  const prefs = useNotifyPrefs();
  const { alerts, resourceAdjust, allocations } = useResponseStore();
  const { stats, data } = useDashboard(communityId);
  const { unread } = useComms();

  return useMemo(() => {
    const out: NotificationItem[] = [];
    if (prefs.alerts) {
      alerts
        .filter((a) => (a.severity === 'critical' || a.severity === 'high') && effectiveStatus(a, now) !== 'expired')
        .sort((a, b) => SEVERITY_META[a.severity].rank - SEVERITY_META[b.severity].rank || b.issuedAt.getTime() - a.issuedAt.getTime())
        .slice(0, 3)
        .forEach((a) => out.push({ id: `alert:${a.id}`, kind: 'alerts', title: a.title, detail: `${SEVERITY_META[a.severity].label} alert · ${a.location}`, to: `/alerts?q=${encodeURIComponent(a.id)}`, tone: SEVERITY_META[a.severity].tone }));
    }
    if (prefs.incidents && stats.criticalAwaiting > 0) {
      out.push({ id: `incidents:${stats.criticalAwaiting}`, kind: 'incidents', title: `${plural(stats.criticalAwaiting, 'critical incident is', 'critical incidents are')} waiting for a team`, detail: 'Open the Response Matrix to assign a team', to: '/response-matrix', tone: 'critical' });
    }
    if (prefs.messages && unread.total > 0) {
      out.push({
        id: `messages:${unread.total}:${unread.emergencyCount}`, kind: 'messages', title: plural(unread.total, 'unread message', 'unread messages'),
        detail: unread.emergencyCount > 0 ? `${plural(unread.emergencyCount, 'emergency message', 'emergency messages')} among them` : 'Open Messages to read them', to: '/messages', tone: unread.emergencyCount > 0 ? 'critical' : 'info',
      });
    }
    if (prefs.resources) {
      const low = resolveAll(getInventory(communityId), resourceAdjust, allocations).filter((r) => r.status === 'low_stock');
      if (low.length > 0) out.push({ id: `resources:${low.length}`, kind: 'resources', title: `${plural(low.length, 'resource is', 'resources are')} low on stock`, detail: low.slice(0, 2).map((r) => r.name).join(', ') + (low.length > 2 ? ` and ${low.length - 2} more` : ''), to: '/resources', tone: 'warning' });
    }
    if (prefs.shelters) {
      const open = data.shelters.filter((s) => s.open);
      const full = open.filter((s) => s.occupancy >= s.capacity).length;
      const near = open.filter((s) => s.occupancy < s.capacity && s.occupancy / s.capacity >= 0.85).length;
      if (full + near > 0) out.push({ id: `shelters:${full}:${near}`, kind: 'shelters', title: [full > 0 ? `${plural(full, 'shelter is', 'shelters are')} full` : '', near > 0 ? `${plural(near, 'shelter is', 'shelters are')} near capacity` : ''].filter(Boolean).join(' · '), detail: `${stats.spaces.toLocaleString()} spaces left in open shelters`, to: '/shelters', tone: full > 0 ? 'critical' : 'warning' });
    }
    return out;
  }, [prefs, alerts, resourceAdjust, allocations, stats.criticalAwaiting, stats.spaces, data.shelters, unread.total, unread.emergencyCount, communityId, now]);
}
