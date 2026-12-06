import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { getSeedApplications, getSeedQueue } from '@/data/coordinatorData';
import type { ApplicationDecision, Escalation, VerificationApplication } from '@/data/coordinatorTypes';
import type { ActivityKind, DashboardActivity } from '@/data/dashboardTypes';
import type { HelpRequest } from '@/data/helpTypes';
import { useCommunity } from '@/layout/CommunityContext';
import { DECISION_ACTIVITY, ROLE_LABEL } from '@/lib/coordinator';
import { advanceHelp, assignHelp, verifyHelp } from '@/lib/help';

/**
 * In-memory (mock) state behind the Coordinator Dashboard: the queue of help requests that have no team yet, account verification
 * applications, and the activity those decisions produce. NOTHING is sent anywhere and a page reload resets it.
 * Requests filed by residents in this session live in the ResponseStore instead; `useCoordinator()` puts both lists together.
 */
interface Store {
  /** Help requests waiting for a team, selected community. */
  queue: HelpRequest[];
  /** Applications of the selected community, every status (the dashboard shows the open ones). */
  applications: VerificationApplication[];
  /** Things coordinators did from the dashboard, selected community, newest first. */
  activity: DashboardActivity[];
  /** Escalations team members sent to the coordinator, selected community, newest first. */
  escalations: Escalation[];
  verifyQueued: (id: number) => void;
  /** Team member progress on a request from the queue: moves it one stage forward (e.g. team assigned → help on the way). */
  advanceQueued: (id: number) => void;
  escalate: (draft: Omit<Escalation, 'id' | 'communityId' | 'createdAt'>) => Escalation;
  assignQueued: (id: number, team: string) => void;
  decideApplication: (id: string, decision: ApplicationDecision, note: string) => void;
  log: (kind: ActivityKind, title: string, detail: string) => void;
}

const Ctx = createContext<Store | null>(null);
let eventSeq = 0;
let escSeq = 100;

export function CoordinatorStoreProvider({ children }: { children: ReactNode }) {
  const { community } = useCommunity();
  const [allQueue, setAllQueue] = useState<HelpRequest[]>(getSeedQueue);
  const [allApps, setAllApps] = useState<VerificationApplication[]>(getSeedApplications);
  const [allEscalations, setAllEscalations] = useState<Escalation[]>([]);
  const [events, setEvents] = useState<(DashboardActivity & { communityId: string })[]>([]);

  const communityId = community.id;
  const queue = useMemo(() => allQueue.filter((r) => r.communityId === communityId), [allQueue, communityId]);
  const applications = useMemo(() => allApps.filter((a) => a.communityId === communityId), [allApps, communityId]);
  const escalations = useMemo(() => allEscalations.filter((e) => e.communityId === communityId), [allEscalations, communityId]);
  const activity = useMemo(() => events.filter((e) => e.communityId === communityId), [events, communityId]);

  const log = useCallback<Store['log']>((kind, title, detail) => {
    setEvents((prev) => [{ id: `CO-${++eventSeq}`, communityId, kind, title, detail, at: new Date() }, ...prev]);
  }, [communityId]);

  const verifyQueued = useCallback((id: number) => {
    const at = new Date();
    setAllQueue((prev) => prev.map((r) => (r.id === id ? verifyHelp(r, at) : r)));
  }, []);

  const advanceQueued = useCallback((id: number) => {
    const at = new Date();
    setAllQueue((prev) => prev.map((r) => (r.id === id ? advanceHelp(r, at) : r)));
  }, []);

  const escalate = useCallback<Store['escalate']>((draft) => {
    const e: Escalation = { ...draft, id: `ESC-${++escSeq}`, communityId, createdAt: new Date() };
    setAllEscalations((prev) => [e, ...prev]);
    return e;
  }, [communityId]);

  const assignQueued = useCallback((id: number, team: string) => {
    const at = new Date();
    setAllQueue((prev) => prev.map((r) => (r.id === id ? assignHelp(r, team, at) : r)));
  }, []);

  const decideApplication = useCallback<Store['decideApplication']>((id, decision, note) => {
    const at = new Date();
    const target = allApps.find((a) => a.id === id);
    if (!target || (target.status !== 'pending' && target.status !== 'more_info')) return;
    setAllApps((prev) => prev.map((a) => (a.id === id ? { ...a, status: decision, decidedAt: at, decisionNote: note.trim() || undefined } : a)));
    setEvents((prev) => [{
      id: `CO-${++eventSeq}`, communityId: target.communityId, kind: 'account_reviewed', title: DECISION_ACTIVITY[decision],
      detail: `${target.name} · ${ROLE_LABEL[target.requestedRole]} (${target.id})`, at,
    }, ...prev]);
  }, [allApps]);

  const value = useMemo<Store>(
    () => ({ queue, applications, activity, escalations, verifyQueued, advanceQueued, escalate, assignQueued, decideApplication, log }),
    [queue, applications, activity, escalations, verifyQueued, advanceQueued, escalate, assignQueued, decideApplication, log],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCoordinatorStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCoordinatorStore must be used inside <CoordinatorStoreProvider>');
  return ctx;
}
