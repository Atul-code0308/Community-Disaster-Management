import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, SearchX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, EmergencyBanner, EmptyState, Input, Modal, Select, Tabs } from '@/components/ui';
import { AssignDialog, type AssignSubject } from '@/components/volunteers/AssignDialog';
import { ContactDialog } from '@/components/volunteers/ContactDialog';
import { TeamCard } from '@/components/volunteers/TeamCard';
import { TeamDialog } from '@/components/volunteers/TeamDialog';
import { VolunteerCard } from '@/components/volunteers/VolunteerCard';
import { VolunteerDetail } from '@/components/volunteers/VolunteerDetail';
import { VolunteerSummary } from '@/components/volunteers/VolunteerSummary';
import type { MessagePriority } from '@/data/commsTypes';
import type { Availability, TeamDraft, Volunteer, VolunteerSkill, VolunteerStatus, VolunteerTeam } from '@/data/volunteerTypes';
import { VOLUNTEER_STATUSES } from '@/data/volunteerTypes';
import { useMatrix } from '@/hooks/useMatrix';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useShelters } from '@/hooks/useShelters';
import { useCommunity } from '@/layout/CommunityContext';
import { PageContainer } from '@/layout/PageContainer';
import { buildTargets, toAssignment, type AssignTarget } from '@/lib/assignTargets';
import { convId } from '@/lib/commsCore';
import { byPriorityThenAge } from '@/lib/matrixCore';
import {
  AVAILABILITIES, AVAILABILITY_LABEL, byReadiness, DEFAULT_VOLUNTEER_FILTERS, filterVolunteers, isFiltered, STATUS_LABEL, summarizeVolunteers,
  teamOf, type Result, type StatusAction, type VolunteerFilters,
} from '@/lib/volunteerCore';
import { useComms } from '@/store/CommsStore';
import { useResponseStore } from '@/store/ResponseStore';
import { useVolunteers } from '@/store/VolunteerStore';

/**
 * Volunteer Management — roster with search and filters, assignment to open incidents / shelters, availability and status control,
 * and response teams. Mock / in-memory: nothing is sent to real volunteers and a reload resets it.
 * Shared with the rest of the app: assignment targets are the Response Matrix's open incidents and the Dashboard's open shelters;
 * the Dashboard's volunteer totals move with changes made here; "Contact" and "Team chat" open the Communication Center.
 */
export default function VolunteersPage() {
  const { community } = useCommunity();
  const store = useVolunteers();
  const response = useResponseStore();
  const comms = useComms();
  const nav = useNavigate();
  const { incidents } = useMatrix(community.id);
  const { dashboardShelters } = useShelters(community.id);

  const targets = useMemo<AssignTarget[]>(() => buildTargets([...incidents].sort(byPriorityThenAge), dashboardShelters), [incidents, dashboardShelters]);
  const summary = useMemo(() => summarizeVolunteers(store.volunteers), [store.volunteers]);

  const [filters, setFilters] = useState<VolunteerFilters>(DEFAULT_VOLUNTEER_FILTERS);
  const [assign, setAssign] = useState<AssignSubject | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailFeedback, setDetailFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [teamMode, setTeamMode] = useState<'create' | VolunteerTeam | null>(null);
  const [disbanding, setDisbanding] = useState<VolunteerTeam | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const narrow = useMediaQuery('(max-width: 699px)');
  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 6000); }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { setAssign(null); setContactId(null); setDetailId(null); setTeamMode(null); setDisbanding(null); setFilters(DEFAULT_VOLUNTEER_FILTERS); setToast(null); }, [community.id]);
  // Header search links here with ?q=…: start with that search applied.
  const [params] = useSearchParams();
  const q = params.get('q');
  useEffect(() => { if (q !== null) { setFilters((f) => ({ ...f, query: q })); setShowFilters(true); } }, [q]);

  const visible = useMemo(() => filterVolunteers(store.volunteers, store.teams, filters).sort(byReadiness), [store.volunteers, store.teams, filters]);
  const set = <K extends keyof VolunteerFilters>(k: K, v: VolunteerFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const toggleSkill = (k: VolunteerSkill) => setFilters((f) => ({ ...f, skills: f.skills.includes(k) ? f.skills.filter((x) => x !== k) : [...f.skills, k] }));
  const activeFilters = (filters.query.trim() ? 1 : 0) + (filters.status !== 'all' ? 1 : 0) + (filters.availability !== 'all' ? 1 : 0) + filters.skills.length;

  const membersOf = useCallback((t: VolunteerTeam) => t.memberIds.map((id) => store.volunteers.find((v) => v.id === id)).filter((v): v is Volunteer => !!v), [store.volunteers]);
  const detail = detailId ? store.volunteers.find((v) => v.id === detailId) ?? null : null;
  const contact = contactId ? store.volunteers.find((v) => v.id === contactId) ?? null : null;
  // Keep the open dialog in step with the live roster (e.g. after a status change).
  const assignView: AssignSubject | null = !assign ? null
    : assign.kind === 'volunteer' ? (store.volunteers.find((v) => v.id === assign.volunteer.id) ? { kind: 'volunteer', volunteer: store.volunteers.find((v) => v.id === assign.volunteer.id)! } : null)
      : (store.teams.find((t) => t.id === assign.team.id) ? { kind: 'team', team: store.teams.find((t) => t.id === assign.team.id)!, members: membersOf(store.teams.find((t) => t.id === assign.team.id)!) } : null);

  /* ----- actions ----- */
  const confirmAssign = (target: AssignTarget, note: string): Result => {
    if (!assignView) return { ok: false, error: 'Nothing to assign.' };
    const a = toAssignment(target, note, new Date());
    if (assignView.kind === 'volunteer') {
      const res = store.assign(assignView.volunteer.id, a);
      if (res.ok) {
        if (a.kind === 'incident') response.addIncidentNote(a.refId, `Volunteer ${assignView.volunteer.name} assigned from Volunteers${a.note ? ` — ${a.note}` : ''}`);
        say(res.message);
      }
      return res;
    }
    const res = store.assignTeam(assignView.team.id, a);
    if (res.ok) {
      if (a.kind === 'incident') response.addIncidentNote(a.refId, `Volunteer team ${assignView.team.name} assigned from Volunteers${a.note ? ` — ${a.note}` : ''}`);
      say(res.message);
    }
    return res;
  };

  const changeAvailability = (v: Volunteer, a: Availability) => {
    const res = store.changeAvailability(v.id, a);
    const text = res.ok ? res.message : res.error;
    say(text);
    if (detailId === v.id) setDetailFeedback({ ok: res.ok, text });
  };
  const runStatus = (v: Volunteer, action: StatusAction) => {
    const res = store.statusAction(v.id, action);
    const text = res.ok ? res.message : res.error;
    say(text); setDetailFeedback({ ok: res.ok, text });
  };

  const sendContact = (v: Volunteer, priority: MessagePriority, body: string): string | null => {
    const res = comms.send(convId.dm(v.id), { body, priority, attachments: [] });
    return res.ok ? null : res.error;
  };
  const openConversation = (v: Volunteer) => { comms.open(convId.dm(v.id)); nav(`/messages?c=${encodeURIComponent(convId.dm(v.id))}`); };

  const submitTeam = (draft: TeamDraft, editing?: VolunteerTeam): Result => {
    const res = editing ? store.updateTeam(editing.id, draft) : store.createTeam(draft);
    if (res.ok) say(res.message);
    return res;
  };
  const disband = () => {
    if (!disbanding) return;
    const res = store.disbandTeam(disbanding.id);
    say(res.ok ? res.message : res.error);
    setDisbanding(null);
  };
  const release = (t: VolunteerTeam) => { const res = store.releaseTeam(t.id); say(res.ok ? res.message : res.error); };

  const openDetails = (v: Volunteer) => { setDetailFeedback(null); setDetailId(v.id); };
  const clear = () => setFilters(DEFAULT_VOLUNTEER_FILTERS);

  const volunteersTab = (
    <div className="vm">
      <VolunteerSummary s={summary} activeSkills={filters.skills} onToggleSkill={toggleSkill} />

      <div className="vm-toolbar">
        {narrow && (
          <Button aria-expanded={showFilters} aria-controls="vm-fields" onClick={() => setShowFilters((v) => !v)}>
            {showFilters ? 'Hide filters' : 'Filters'}{activeFilters > 0 && ` (${activeFilters} active)`}
          </Button>
        )}
        {(!narrow || showFilters) && (
          <div className="vm-fields" id="vm-fields">
            <Input label="Search volunteers" type="search" value={filters.query} onChange={(e) => set('query', e.target.value)} placeholder="Name, skill, location or assignment" />
            <Select label="Status" value={filters.status} onChange={(e) => set('status', e.target.value as VolunteerStatus | 'all')}
              options={[{ value: 'all', label: 'All statuses' }, ...VOLUNTEER_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]} />
            <Select label="Availability" value={filters.availability} onChange={(e) => set('availability', e.target.value as Availability | 'all')}
              options={[{ value: 'all', label: 'Any availability' }, ...AVAILABILITIES.map((a) => ({ value: a, label: AVAILABILITY_LABEL[a] }))]} />
          </div>
        )}
        {isFiltered(filters) && <Button variant="ghost" onClick={clear}>Clear filters</Button>}
        <p className="mx-count" role="status" aria-live="polite">
          Showing {visible.length} of {store.volunteers.length} volunteers{filters.skills.length > 0 && ` with ${filters.skills.length} skill filter${filters.skills.length === 1 ? '' : 's'}`}
        </p>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={<SearchX size={28} />} title="No volunteers match" description="Try a different search, status, skill or availability."
          action={<Button variant="primary" onClick={clear}>Clear filters</Button>} />
      ) : (
        <ul className="vm-grid" aria-label="Volunteers">
          {visible.map((v) => (
            <VolunteerCard key={v.id} v={v} team={teamOf(store.teams, v.id)} onAssign={(x) => setAssign({ kind: 'volunteer', volunteer: x })}
              onContact={(x) => setContactId(x.id)} onDetails={openDetails} onAvailability={changeAvailability} />
          ))}
        </ul>
      )}
    </div>
  );

  const teamsTab = (
    <div className="vm">
      {store.teams.length === 0 ? (
        <EmptyState icon={<SearchX size={28} />} title="No response teams yet" description="Group volunteers into a team so they can be assigned and messaged together."
          action={<Button variant="primary" leadingIcon={<Plus size={18} aria-hidden="true" />} onClick={() => setTeamMode('create')}>New team</Button>} />
      ) : (
        <ul className="vm-teams" aria-label="Response teams">
          {store.teams.map((t) => (
            <TeamCard key={t.id} team={t} members={membersOf(t)} onAssign={(x) => setAssign({ kind: 'team', team: x, members: membersOf(x) })}
              onRelease={release} onEdit={(x) => setTeamMode(x)} onDisband={setDisbanding} onMember={openDetails} />
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <PageContainer width="wide" title="Volunteers" description={`Coordinate volunteers, skills and response teams in ${community.name}.`}
      actions={<Button variant="primary" leadingIcon={<Plus size={18} aria-hidden="true" />} onClick={() => setTeamMode('create')}>New team</Button>}>
      <div className="vm">
        <EmergencyBanner status="info" title="Demo data">
          Volunteers, teams and every change made here are simulated and kept only in this browser session. Nobody is actually contacted or dispatched.
        </EmergencyBanner>
        <Tabs label="Volunteer sections" tabs={[
          { id: 'volunteers', label: 'Volunteers', count: store.volunteers.length, content: volunteersTab },
          { id: 'teams', label: 'Teams', count: store.teams.length, content: teamsTab },
        ]} />
      </div>

      <AssignDialog subject={assignView} targets={targets} onClose={() => setAssign(null)} onConfirm={confirmAssign} />
      <ContactDialog volunteer={contact} onClose={() => setContactId(null)} onSend={sendContact} onOpenConversation={openConversation} />
      <VolunteerDetail volunteer={detail} team={detail ? teamOf(store.teams, detail.id) : undefined} feedback={detailFeedback} onClose={() => setDetailId(null)}
        onAssign={(v) => setAssign({ kind: 'volunteer', volunteer: v })} onContact={(v) => setContactId(v.id)} onAvailability={changeAvailability} onStatusAction={runStatus} />
      <TeamDialog mode={teamMode} communityId={community.id} volunteers={store.volunteers} teams={store.teams} onClose={() => setTeamMode(null)} onSubmit={submitTeam} />

      <Modal open={disbanding !== null} onClose={() => setDisbanding(null)} size="sm" title={disbanding ? `Disband ${disbanding.name}?` : 'Disband team'}
        description="Members stay on the roster. Anyone still assigned through this team is released and becomes available."
        footer={<><Button onClick={() => setDisbanding(null)}>Keep team</Button><Button variant="danger" onClick={disband}>Disband team</Button></>}>
        <p>The team chat is removed from the Communication Center list.</p>
      </Modal>

      <div className="mx-toast-region" role="status" aria-live="polite">{toast && <p className="mx-toast">{toast}</p>}</div>
    </PageContainer>
  );
}
