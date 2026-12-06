import { incidentDemoMode } from '@/lib/incidentBackend';
import { LiveResponseMatrix } from '@/components/matrix/LiveResponseMatrix';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { Button, EmergencyBanner, Input, Modal, Select } from '@/components/ui';
import { BoardSummary } from '@/components/matrix/BoardSummary';
import type { ActionKind } from '@/components/matrix/IncidentActions';
import { IncidentDetail } from '@/components/matrix/IncidentDetail';
import { ResponseBoard } from '@/components/matrix/ResponseBoard';
import { PRIORITIES, type MatrixResource, type MatrixStatus, type Priority } from '@/data/matrixTypes';
import { useMatrix } from '@/hooks/useMatrix';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { effectiveStatus, SEVERITY_META } from '@/lib/alerts';
import { checkMove, diffResources, editableResources, groupByStatus, matchesQuery, STATUS_LABEL, statusAfterAssign, summarize } from '@/lib/matrixCore';
import { useResponseStore } from '@/store/ResponseStore';

interface Panel { id: string; action: ActionKind | null; pendingTo?: MatrixStatus }

/**
 * Response Matrix — Kanban board of every incident in the selected community.
 * All changes go through the shared ResponseStore, so the Dashboard (stage counts, critical incidents, activity)
 * and the Report Incident tracker show the same state. Mock / in-memory: a reload resets it.
 */
function DemoResponseMatrixPage() {
  const { community } = useCommunity();
  const store = useResponseStore();
  const { incidents, teams, teamLoad } = useMatrix(community.id);
  const now = useNow(30_000);
  const stacked = useMediaQuery('(max-width: 767px)');

  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'all' | Priority>('all');
  const [tab, setTab] = useState<MatrixStatus>('reported');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const say = useCallback((msg: string) => {
    setToast(msg); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  // A different community is a different board.
  useEffect(() => { setPanel(null); setToast(null); setQuery(''); setPriority('all'); }, [community.id]);
  // Header search links here with ?q=…: start with that search applied.
  const [params] = useSearchParams();
  const q = params.get('q');
  useEffect(() => { if (q !== null) setQuery(q); }, [q]);
  // The Dashboard links here with ?incident=INC-…: open that incident's detail panel.
  const incidentParam = params.get('incident');
  useEffect(() => { if (incidentParam) setPanel({ id: incidentParam, action: null }); }, [incidentParam]);

  const summary = useMemo(() => summarize(incidents), [incidents]);
  const visible = useMemo(() => incidents.filter((i) => (priority === 'all' || i.priority === priority) && matchesQuery(i, query)), [incidents, priority, query]);
  const groups = useMemo(() => groupByStatus(visible), [visible]);
  const filtered = query.trim() !== '' || priority !== 'all';

  const selected = panel ? incidents.find((i) => i.id === panel.id) ?? null : null;
  const relatedAlerts = useMemo(() => {
    if (!selected) return [];
    return store.alerts
      .filter((a) => a.category === selected.category && effectiveStatus(a, now) !== 'expired')
      .sort((a, b) => SEVERITY_META[a.severity].rank - SEVERITY_META[b.severity].rank).slice(0, 3);
  }, [selected, store.alerts, now]);

  /** The one place a status change is requested (drag & drop, "Move to" menu, detail panel). */
  const requestMove = useCallback((id: string, to: MatrixStatus): boolean => {
    const inc = incidents.find((i) => i.id === id);
    if (!inc || inc.status === to) return true;
    if (to === 'resolved') {
      // Closing an incident is confirmed in the detail panel (with an optional resolution note), however it was requested.
      setPanel({ id, action: 'resolve' });
      return false;
    }
    if (!checkMove(inc, to).ok) {
      // Needs a team first: open the incident on the team form; choosing a team completes the move.
      setPanel({ id, action: 'team', pendingTo: to });
      return false;
    }
    store.moveIncident(id, inc.status, to);
    say(`${id} moved to ${STATUS_LABEL[to]}.`);
    return true;
  }, [incidents, store, say]);

  const open = useCallback((id: string) => setPanel({ id, action: null }), []);

  const assign = (team: string, pendingTo?: MatrixStatus) => {
    if (!selected) return;
    store.assignTeam(selected.id, team, selected.team);
    const target = pendingTo ?? statusAfterAssign(selected.status);
    if (target !== selected.status) store.moveIncident(selected.id, selected.status, target);
  };
  const saveResources = (list: MatrixResource[]) => {
    if (!selected) return;
    const d = diffResources(editableResources(selected.resources), list);
    if (d.changed) store.setIncidentResources(selected.id, list, d.summary, d.deployed);
  };

  return (
    <PageContainer
      width="wide" title="Response Matrix" description={`Track every incident in ${community.name} from first report to resolution.`}
      actions={<Link to="/report-incident" className="btn btn--secondary btn--md"><TriangleAlert size={18} aria-hidden="true" />Report incident</Link>}
    >
      <div className="mx">
        <EmergencyBanner status="info" title="Demo data">
          Incidents and every change made here are simulated and kept only in this browser session. Nothing is sent to real responders or emergency services.
        </EmergencyBanner>

        <BoardSummary summary={summary} />

        <div className="mx-toolbar">
          <Input label="Search incidents" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ID, type, location or team" />
          <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as 'all' | Priority)}
            options={[{ value: 'all', label: 'All priorities' }, ...PRIORITIES.map((p) => ({ value: p, label: SEVERITY_META[p].label }))]} />
          {filtered && <Button variant="ghost" onClick={() => { setQuery(''); setPriority('all'); }}>Clear filters</Button>}
          <p className="mx-count" role="status" aria-live="polite">Showing {visible.length} of {incidents.length} {incidents.length === 1 ? 'incident' : 'incidents'}</p>
        </div>

        <h2 className="sr-only">Response board</h2>
        <ResponseBoard groups={groups} now={now} stacked={stacked} tab={tab} onTab={setTab} selectedId={panel?.id} onOpen={open} onMove={requestMove} />
      </div>

      <Modal open={!!selected} onClose={() => setPanel(null)} size="drawer" title={selected ? `${selected.id} · ${selected.type}` : 'Incident'} description={selected?.location}
        footer={<Button onClick={() => setPanel(null)}>Close</Button>}>
        {selected && panel && (
          <IncidentDetail
            incident={selected} now={now} teams={teams} teamLoad={teamLoad} relatedAlerts={relatedAlerts}
            action={panel.action} pendingTo={panel.pendingTo} onAction={(action, pendingTo) => setPanel({ id: selected.id, action, pendingTo })}
            onStatus={(to) => requestMove(selected.id, to)}
            onPriority={(p) => store.setIncidentPriority(selected.id, selected.priority, p)}
            onAssignTeam={assign}
            onUnassign={() => selected.team && store.unassignTeam(selected.id, selected.team)}
            onResources={saveResources}
            onNote={(text) => store.addIncidentNote(selected.id, text)}
            onResolve={(note) => { store.moveIncident(selected.id, selected.status, 'resolved'); if (note) store.addIncidentNote(selected.id, `Resolution note: ${note}`); }}
          />
        )}
      </Modal>

      <div className="mx-toast-region" role="status" aria-live="polite">{toast && <p className="mx-toast">{toast}</p>}</div>
    </PageContainer>
  );
}

export default function ResponseMatrixPage() {
 if(incidentDemoMode) return <DemoResponseMatrixPage/>;
 return <PageContainer title="Response Matrix" width="wide" description="Incidents and public help requests in your verified membership community. Header community and search remain demonstration data; they do not change this scope."><LiveResponseMatrix/></PageContainer>;
}
