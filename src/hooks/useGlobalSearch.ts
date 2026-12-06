import { useMemo } from 'react';
import { getInventory } from '@/data/resourceData';
import { useDashboard } from '@/hooks/useDashboard';
import { resolveAll } from '@/lib/resourceCore';
import { useResponseStore } from '@/store/ResponseStore';
import { useVolunteers } from '@/store/VolunteerStore';

export interface SearchResult { id: string; group: string; title: string; detail: string; to: string }
const PER_GROUP = 3;

/** Searches the shared state (alerts, incidents, shelters, resources, volunteers). Each result opens its page with the search pre-filled. */
export function useGlobalSearch(communityId: string, query: string): { groups: { name: string; results: SearchResult[]; total: number }[]; count: number } {
  const { alerts, resourceAdjust, allocations } = useResponseStore();
  const { data } = useDashboard(communityId);
  const { volunteers } = useVolunteers();
  const q = query.trim().toLowerCase();

  return useMemo(() => {
    if (q.length < 2) return { groups: [], count: 0 };
    const hit = (...parts: string[]) => parts.some((p) => p.toLowerCase().includes(q));
    const enc = encodeURIComponent;
    const defs: { name: string; all: SearchResult[] }[] = [
      { name: 'Alerts', all: alerts.filter((a) => hit(a.id, a.title, a.location)).map((a) => ({ id: a.id, group: 'Alerts', title: a.title, detail: a.location, to: `/alerts?q=${enc(a.id)}` })) },
      { name: 'Incidents', all: data.incidents.filter((i) => hit(i.id, i.type, i.location)).map((i) => ({ id: i.id, group: 'Incidents', title: `${i.id} · ${i.type}`, detail: i.location, to: `/response-matrix?q=${enc(i.id)}` })) },
      { name: 'Shelters', all: data.shelters.filter((s) => hit(s.name, s.address)).map((s) => ({ id: s.id, group: 'Shelters', title: s.name, detail: s.address, to: `/shelters?q=${enc(s.name)}` })) },
      { name: 'Resources', all: resolveAll(getInventory(communityId), resourceAdjust, allocations).filter((r) => hit(r.name, r.location)).map((r) => ({ id: r.id, group: 'Resources', title: r.name, detail: r.location, to: `/resources?q=${enc(r.name)}` })) },
      { name: 'Volunteers', all: volunteers.filter((v) => hit(v.name, v.location, ...v.skills)).map((v) => ({ id: v.id, group: 'Volunteers', title: v.name, detail: v.skills.join(', '), to: `/volunteers?q=${enc(v.name)}` })) },
    ];
    const groups = defs.filter((d) => d.all.length > 0).map((d) => ({ name: d.name, results: d.all.slice(0, PER_GROUP), total: d.all.length }));
    return { groups, count: groups.reduce((n, g) => n + g.total, 0) };
  }, [q, alerts, data.incidents, data.shelters, volunteers, resourceAdjust, allocations, communityId]);
}
