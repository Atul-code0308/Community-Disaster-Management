import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDashboardData } from '@/data/dashboardData';
import { computeStats } from '@/lib/dashboard';
import { volunteerCounts } from '@/lib/volunteerCore';
import { useResponseStore } from '@/store/ResponseStore';
import { useVolunteers } from '@/store/VolunteerStore';

/** Dashboard data for one community + a simulated "refresh" (stamps a new last-updated time). */
export function useDashboard(communityId: string) {
  const { mergeIntoDashboard } = useResponseStore();
  const { volunteers } = useVolunteers();
  // Base demo data + everything the session changed (alerts, incidents, shelters, resources: see ResponseStore) with the volunteer
  // totals counted from the roster, so the Dashboard and the Volunteers page always show the same numbers.
  const data = useMemo(
    () => ({ ...mergeIntoDashboard(getDashboardData(communityId)), volunteers: volunteerCounts(volunteers) }),
    [communityId, mergeIntoDashboard, volunteers],
  );
  const stats = useMemo(() => computeStats(data), [data]);
  const [lastUpdated, setLastUpdated] = useState(() => new Date());
  const [refreshing, setRefreshing] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // New community selected => treat as a fresh load.
  useEffect(() => { setLastUpdated(new Date()); }, [communityId]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const refresh = useCallback(() => {
    setRefreshing(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setLastUpdated(new Date()); setRefreshing(false); }, 700);
  }, []);

  return { data, stats, lastUpdated, refreshing, refresh };
}
