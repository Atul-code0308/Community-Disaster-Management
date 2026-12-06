import { useMemo } from 'react';
import { getMapData } from '@/data/mapData';
import type { MapShelter } from '@/data/mapTypes';
import { useDashboard } from '@/hooks/useDashboard';

const mapCache = new Map<string, Map<string, MapShelter>>();
function mapShelters(communityId: string) {
  let m = mapCache.get(communityId);
  if (!m) { m = new Map(getMapData(communityId).shelters.map((s) => [s.id, s])); mapCache.set(communityId, m); }
  return m;
}

/**
 * Shelters for the Shelter Management page: the Dashboard's shelters (with occupancy / open-closed changes applied)
 * plus the Live Map's details (position, facilities, accessibility, medical support). Same ids, one source of numbers.
 */
export function useShelters(communityId: string) {
  const { data } = useDashboard(communityId);
  const shelters = useMemo<MapShelter[]>(() => {
    const extras = mapShelters(communityId);
    return data.shelters.flatMap((s) => { const m = extras.get(s.id); return m ? [{ ...m, ...s }] : []; });
  }, [data.shelters, communityId]);
  const shelterNeed = data.helpRequests.find((g) => g.need === 'shelter');
  return { shelters, shelterNeed, dashboardShelters: data.shelters };
}
