import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getSeedAlerts } from '@/data/alertData';
import { getSeedHelpRequests } from '@/data/helpData';
import { REPORT_STAGES, type CommunityAlert, type IncidentReport } from '@/data/alertTypes';
import type { DashboardAlert, DashboardData, DashboardIncident, HelpRequestGroup } from '@/data/dashboardTypes';
import type { HelpRequest } from '@/data/helpTypes';
import type { IncidentLogEntry, IncidentOps, LogKind, MatrixResource, MatrixStatus, Priority } from '@/data/matrixTypes';
import { effectiveStatus, toDashboardSeverity } from '@/lib/alerts';
import { HELP_STEP_MS, advanceHelp, assignHelp, helpTypeMeta, isOpen, lastUpdate, verifyHelp } from '@/lib/help';
import { stageNote, toDashboardStage } from '@/lib/incidents';
import type { ResourceAdjust, ResourceAllocation, ResourceView } from '@/data/resourceTypes';
import { getInventory } from '@/data/resourceData';
import { dashboardResources, fmtQty, resolveAll } from '@/lib/resourceCore';
import { applyShelterOps, type ShelterEvent, type ShelterOps } from '@/lib/shelterCore';
import { applyOpsToDashboard, opsActivity, statusRank, STATUS_TITLE, toReportStage } from '@/lib/matrixCore';
import { useCommunity } from '@/layout/CommunityContext';

/**
 * In-memory (mock) store for alerts, incident reports and help requests created in this session.
 * NOTHING is sent anywhere — no network, no emergency services. A page reload resets it.
 */
interface Store {
  alerts: CommunityAlert[];          // for the selected community (seed + created)
  reports: IncidentReport[];         // reports created this session, selected community
  publishAlert: (a: Omit<CommunityAlert, 'id' | 'communityId' | 'issuedAt' | 'status' | 'isNew'>) => CommunityAlert;
  submitReport: (r: Omit<IncidentReport, 'id' | 'communityId' | 'reportedAt' | 'stage' | 'history'>) => IncidentReport;
  helpRequests: HelpRequest[];       // the resident's requests (seeded history + this session), selected community
  submitHelp: (r: Omit<HelpRequest, 'id' | 'communityId' | 'createdAt' | 'stage' | 'history' | 'assignedTeam' | 'session'>) => HelpRequest;
  /** Demo control: move one request to its next stage. */
  advanceHelpRequest: (id: number) => void;
  /** Coordinator Dashboard: mark a request verified, or put a named team on it (moves it to "Team assigned"). */
  verifyHelpRequest: (id: number) => void;
  assignHelpTeam: (id: number, team: string) => void;
  /**
   * Response Matrix: coordinator changes per incident id (status, priority, team, resources, notes, activity).
   * One shared layer — the Dashboard (via `mergeIntoDashboard`) and the citizen report tracker read the same changes.
   */
  incidentOps: Record<string, IncidentOps>;
  /** `author` defaults to the signed-in coordinator; the Team Member Dashboard passes the team member's name. */
  moveIncident: (id: string, from: MatrixStatus, to: MatrixStatus, author?: string) => void;
  setIncidentPriority: (id: string, from: Priority, to: Priority) => void;
  assignTeam: (id: string, team: string, previous?: string) => void;
  unassignTeam: (id: string, previous: string) => void;
  /** `deployed` = names of resources newly marked assigned (shown in Dashboard activity); omit when none were. */
  setIncidentResources: (id: string, resources: MatrixResource[], summary: string, deployed?: string) => void;
  addIncidentNote: (id: string, text: string, author?: string) => void;
  /**
   * Resource Management: coordinator edits to inventory lines and resources assigned to incidents.
   * The Dashboard's "Critical resources" are totals of the same inventory, and an assigned resource also shows on its incident.
   */
  resourceAdjust: Record<string, ResourceAdjust>;
  allocations: ResourceAllocation[];
  adjustResource: (id: string, adj: ResourceAdjust) => void;
  allocateResource: (r: ResourceView, incidentId: string, quantity: number) => void;
  releaseAllocation: (allocationId: string) => void;
  /** Shelter Management: occupancy and open/closed changes. Applied to the Dashboard and the Live Map. */
  shelterOps: Record<string, ShelterOps>;
  setShelterOccupancy: (id: string, occupancy: number) => void;
  setShelterOpen: (id: string, open: boolean, name: string) => void;
  /** Merge session-created items and Response Matrix changes into a dashboard dataset. */
  mergeIntoDashboard: (d: DashboardData) => DashboardData;
}

const Ctx = createContext<Store | null>(null);
let alertSeq = 300;
let incidentSeq = 2500;
/** First request a resident files in a session is HELP REQUEST #10482. */
let helpSeq = 10481;
let logSeq = 0;
let allocSeq = 0;
let shelterSeq = 0;
const withLog = (o: IncidentOps, entry: IncidentLogEntry): IncidentOps => ({ ...o, log: [...(o.log ?? []), entry] });
const makeLog = (kind: LogKind, text: string, subject?: string, author = 'Authenticated user'): IncidentLogEntry => ({ id: `L-${++logSeq}`, at: new Date(), kind, text, author, subject });


export function ResponseStoreProvider({ children }: { children: ReactNode }) {
  const { community } = useCommunity();
  const [created, setCreated] = useState<CommunityAlert[]>([]);
  const [allReports, setAllReports] = useState<IncidentReport[]>([]);
  const [allHelp, setAllHelp] = useState<HelpRequest[]>(getSeedHelpRequests);
  const [incidentOps, setIncidentOps] = useState<Record<string, IncidentOps>>({});
  const [resourceAdjust, setResourceAdjust] = useState<Record<string, ResourceAdjust>>({});
  const [allocations, setAllocations] = useState<ResourceAllocation[]>([]);
  const [shelterOps, setShelterOps] = useState<Record<string, ShelterOps>>({});
  const [shelterEvents, setShelterEvents] = useState<ShelterEvent[]>([]);
  const allocationsRef = useRef<ResourceAllocation[]>([]);
  useEffect(() => { allocationsRef.current = allocations; }, [allocations]);
  const seedCache = useRef<Record<string, CommunityAlert[]>>({});

  const seed = useMemo(() => (seedCache.current[community.id] ??= getSeedAlerts(community.id)), [community.id]);
  const alerts = useMemo(() => [...created.filter((a) => a.communityId === community.id), ...seed], [created, seed, community.id]);
  const reports = useMemo(() => allReports.filter((r) => r.communityId === community.id), [allReports, community.id]);

  const helpRequests = useMemo(() => allHelp.filter((r) => r.communityId === community.id), [allHelp, community.id]);

  const publishAlert = useCallback<Store['publishAlert']>((a) => {
    const alert: CommunityAlert = { ...a, id: `${a.source === 'official' ? 'ALR' : a.source === 'community' ? 'CR' : 'UR'}-${++alertSeq}`, communityId: community.id, issuedAt: new Date(), status: 'active', isNew: true };
    setCreated((prev) => [alert, ...prev]);
    return alert;
  }, [community.id]);

  const submitReport = useCallback<Store['submitReport']>((r) => {
    const now = new Date();
    const report: IncidentReport = { ...r, id: `INC-${++incidentSeq}`, communityId: community.id, reportedAt: now, stage: 'reported', history: [{ stage: 'reported', at: now }] };
    setAllReports((prev) => [report, ...prev]);
    return report;
  }, [community.id]);

  const submitHelp = useCallback<Store['submitHelp']>((r) => {
    const now = new Date();
    const req: HelpRequest = { ...r, id: ++helpSeq, communityId: community.id, createdAt: now, stage: 'received', history: [{ stage: 'received', at: now }], session: true };
    setAllHelp((prev) => [req, ...prev]);
    return req;
  }, [community.id]);

  const advanceHelpRequest = useCallback((id: number) => {
    setAllHelp((prev) => prev.map((r) => (r.id === id ? advanceHelp(r) : r)));
  }, []);

  const verifyHelpRequest = useCallback((id: number) => {
    const at = new Date();
    setAllHelp((prev) => prev.map((r) => (r.id === id ? verifyHelp(r, at) : r)));
  }, []);

  const assignHelpTeam = useCallback((id: number, team: string) => {
    const at = new Date();
    setAllHelp((prev) => prev.map((r) => (r.id === id ? assignHelp(r, team, at) : r)));
  }, []);

  /* ---------- Response Matrix ---------- */
  const patchOps = useCallback((id: string, fn: (o: IncidentOps) => IncidentOps) => {
    setIncidentOps((prev) => ({ ...prev, [id]: fn(prev[id] ?? {}) }));
  }, []);
  /** Keep the citizen-facing report in step with the coordinator's decisions. */
  const syncReport = useCallback((id: string, patch: { status?: MatrixStatus; team?: string | null }, at: Date) => {
    setAllReports((prev) => {
      if (!prev.some((r) => r.id === id)) return prev;
      return prev.map((r) => {
        if (r.id !== id) return r;
        let next = r;
        if (patch.team) next = { ...next, assignedTeam: patch.team };
        if (patch.status) {
          const stage = toReportStage(patch.status);
          if (stage !== next.stage) {
            const idx = REPORT_STAGES.indexOf(stage);
            next = { ...next, stage, history: [...next.history.filter((h) => REPORT_STAGES.indexOf(h.stage) < idx), { stage, at }] };
          }
        }
        return next;
      });
    });
  }, []);

  const moveIncident = useCallback<Store['moveIncident']>((id, from, to, author) => {
    if (from === to) return;
    const kind: LogKind = to === 'resolved' ? 'resolved' : from === 'resolved' ? 'reopened' : 'status';
    const text = to === 'resolved' ? 'Incident resolved' : from === 'resolved' ? `Incident reopened as ${STATUS_TITLE[to]}` : `Status changed: ${STATUS_TITLE[from]} → ${STATUS_TITLE[to]}`;
    const entry = makeLog(kind, text, undefined, author);
    patchOps(id, (o) => {
      const times = { ...o.stageTimes };
      for (const s of Object.keys(times) as MatrixStatus[]) if (statusRank(s) > statusRank(to)) delete times[s];
      times[to] = entry.at;
      return withLog({ ...o, status: to, stageTimes: times }, entry);
    });
    syncReport(id, { status: to }, entry.at);
  }, [patchOps, syncReport]);

  const setIncidentPriority = useCallback<Store['setIncidentPriority']>((id, from, to) => {
    if (from === to) return;
    const entry = makeLog('priority', `Priority changed: ${from.toUpperCase()} → ${to.toUpperCase()}`);
    patchOps(id, (o) => withLog({ ...o, priority: to }, entry));
  }, [patchOps]);

  const assignTeam = useCallback<Store['assignTeam']>((id, team, previous) => {
    const entry = makeLog('team', previous && previous !== team ? `Team reassigned: ${previous} → ${team}` : `Team assigned: ${team}`, team);
    patchOps(id, (o) => withLog({ ...o, team }, entry));
    syncReport(id, { team }, entry.at);
  }, [patchOps, syncReport]);

  const unassignTeam = useCallback<Store['unassignTeam']>((id, previous) => {
    const entry = makeLog('status', `Team unassigned (was ${previous})`);
    patchOps(id, (o) => withLog({ ...o, team: null }, entry));
  }, [patchOps]);

  const setIncidentResources = useCallback<Store['setIncidentResources']>((id, resources, summary, deployed) => {
    const entry = makeLog('resource', `Resources updated: ${summary}`, deployed);
    patchOps(id, (o) => withLog({ ...o, resources }, entry));
  }, [patchOps]);

  const addIncidentNote = useCallback<Store['addIncidentNote']>((id, text, author) => {
    const entry = makeLog('note', text, undefined, author);
    patchOps(id, (o) => withLog(o, entry));
  }, [patchOps]);

  /* ---------- Resource Management ---------- */
  const adjustResource = useCallback<Store['adjustResource']>((id, adj) => {
    setResourceAdjust((prev) => ({ ...prev, [id]: { ...prev[id], ...adj } }));
  }, []);

  const allocateResource = useCallback<Store['allocateResource']>((r, incidentId, quantity) => {
    const entry = makeLog('resource', `Assigned from inventory: ${r.name} (${fmtQty(quantity, r.unit)})`, `${r.name} (${fmtQty(quantity, r.unit)})`);
    setAllocations((prev) => [...prev, { id: `AL-${++allocSeq}`, resourceId: r.id, incidentId, quantity, name: r.name, unit: r.unit, at: entry.at }]);
    patchOps(incidentId, (o) => withLog(o, entry));
  }, [patchOps]);

  const releaseAllocation = useCallback<Store['releaseAllocation']>((allocationId) => {
    const a = allocationsRef.current.find((x) => x.id === allocationId);
    if (!a) return;
    setAllocations((prev) => prev.filter((x) => x.id !== allocationId));
    const entry = makeLog('resource', `Released to inventory: ${a.name} (${fmtQty(a.quantity, a.unit)})`);
    patchOps(a.incidentId, (o) => withLog(o, entry));
  }, [patchOps]);

  /* ---------- Shelter Management ---------- */
  const setShelterOccupancy = useCallback<Store['setShelterOccupancy']>((id, occupancy) => {
    setShelterOps((prev) => ({ ...prev, [id]: { ...prev[id], occupancy } }));
  }, []);
  const setShelterOpen = useCallback<Store['setShelterOpen']>((id, open, name) => {
    setShelterOps((prev) => ({ ...prev, [id]: { ...prev[id], open, ...(open ? {} : { occupancy: 0 }) } }));
    setShelterEvents((prev) => [...prev, { id: `SE-${++shelterSeq}`, shelterId: id, at: new Date(), kind: open ? 'opened' : 'closed', name }]);
  }, []);

  // Demo only: simulate responders working through requests created in this session. Stops at "Help on the way".
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setAllHelp((prev) => {
        let changed = false;
        const next = prev.map((r) => {
          if (!r.session || r.stage === 'on_the_way' || r.stage === 'provided') return r;
          if (now - lastUpdate(r).getTime() < HELP_STEP_MS) return r;
          changed = true;
          return advanceHelp(r, new Date(now));
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const mergeIntoDashboard = useCallback((d: DashboardData): DashboardData => {
    const now = Date.now();
    const extraAlerts: DashboardAlert[] = created
      .filter((a) => a.communityId === community.id && a.source === 'official' && effectiveStatus(a, now) !== 'expired')
      .map((a) => ({ id: a.id, title: a.title, category: a.category, severity: toDashboardSeverity(a.severity), location: a.location, issuedAt: a.issuedAt, description: a.description, status: 'active' }));
    const extraIncidents: DashboardIncident[] = reports.map((r) => ({
      id: r.id, type: r.incidentType, category: r.category, location: r.location,
      severity: r.severity === 'medium' ? 'warning' : r.severity === 'low' ? 'info' : r.severity, peopleAffected: r.peopleAffected,
      stage: toDashboardStage(r.stage), note: stageNote(r), reportedAt: r.reportedAt,
    }));
    // Open help requests filed in this session join the dashboard's per-need counts (seeded history is not double-counted).
    const openMine = helpRequests.filter((r) => r.session && isOpen(r));
    let helpGroups = d.helpRequests;
    if (openMine.length) {
      const byNeed = new Map<HelpRequestGroup['need'], HelpRequestGroup>(d.helpRequests.map((g) => [g.need, { ...g }]));
      for (const r of openMine) {
        const need = helpTypeMeta(r.type).need;
        const g = byNeed.get(need) ?? { need, requests: 0, people: 0, urgentRequests: 0 };
        g.requests += 1; g.people += r.people; if (r.urgency === 'critical' || r.urgency === 'high') g.urgentRequests += 1;
        byNeed.set(need, g);
      }
      helpGroups = [...byNeed.values()];
    }
    const hasExtras = extraAlerts.length > 0 || extraIncidents.length > 0 || openMine.length > 0;
    const merged: DashboardData = hasExtras
      ? { ...d, helpRequests: helpGroups, alerts: [...extraAlerts, ...d.alerts], incidents: [...extraIncidents, ...d.incidents] }
      : d;
    // Response Matrix changes (status, priority → severity, team) and the activity they produce.
    const incidentsTouched = merged.incidents.some((i) => incidentOps[i.id]);
    const inventory = resolveAll(getInventory(community.id), resourceAdjust, allocations);
    const shelterIds = new Set(merged.shelters.map((x) => x.id));
    const events = shelterEvents.filter((e) => shelterIds.has(e.shelterId));
    const activity = [
      ...opsActivity(incidentOps, merged.incidents),
      ...events.map((e) => ({
        id: `OP-${e.id}`, kind: 'shelter_opened' as const, title: e.kind === 'opened' ? 'Shelter opened' : 'Shelter closed',
        detail: e.kind === 'opened' ? `${e.name} is now open and receiving people` : `${e.name} closed`, at: e.at,
      })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
    return {
      ...merged,
      incidents: incidentsTouched ? merged.incidents.map((i) => applyOpsToDashboard(i, incidentOps[i.id])) : merged.incidents,
      // Shelter Management: occupancy and open/closed changes. Resource Management: totals of the inventory lines.
      shelters: merged.shelters.map((x) => applyShelterOps(x, shelterOps[x.id])),
      resources: dashboardResources(merged.resources, inventory),
      activity: [...activity, ...merged.activity],
    };
  }, [created, reports, helpRequests, incidentOps, resourceAdjust, allocations, shelterOps, shelterEvents, community.id]);

  const value = useMemo<Store>(
    () => ({
      alerts, reports, publishAlert, submitReport, helpRequests, submitHelp, advanceHelpRequest, verifyHelpRequest, assignHelpTeam, mergeIntoDashboard,
      incidentOps, moveIncident, setIncidentPriority, assignTeam, unassignTeam, setIncidentResources, addIncidentNote,
      resourceAdjust, allocations, adjustResource, allocateResource, releaseAllocation, shelterOps, setShelterOccupancy, setShelterOpen,
    }),
    [alerts, reports, publishAlert, submitReport, helpRequests, submitHelp, advanceHelpRequest, verifyHelpRequest, assignHelpTeam, mergeIntoDashboard,
      incidentOps, moveIncident, setIncidentPriority, assignTeam, unassignTeam, setIncidentResources, addIncidentNote,
      resourceAdjust, allocations, adjustResource, allocateResource, releaseAllocation, shelterOps, setShelterOccupancy, setShelterOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useResponseStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useResponseStore must be used inside <ResponseStoreProvider>');
  return ctx;
}
