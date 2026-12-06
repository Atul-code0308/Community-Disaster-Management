import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { COMMUNITY_IDS, getSeedRoster } from '@/data/volunteerData';
import type { Assignment, Availability, TeamDraft, Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { useCommunity } from '@/layout/CommunityContext';
import {
  applyStatusAction, assignTeam as assignTeamRule, assignVolunteer, createTeam as createTeamRule, disbandTeam as disbandTeamRule,
  releaseTeam as releaseTeamRule, setAvailability as setAvailabilityRule, updateTeam as updateTeamRule,
  type Result, type RosterState, type StatusAction,
} from '@/lib/volunteerCore';

/**
 * In-memory (mock) volunteer roster and response teams. Nothing is sent anywhere and a reload resets it.
 * Every action returns a `Result` synchronously (state is mirrored in a ref) so the UI can show the outcome right away.
 */
interface VolunteerStore {
  /** Roster of the selected community. */
  volunteers: Volunteer[];
  teams: VolunteerTeam[];
  findVolunteer: (id: string) => Volunteer | undefined;
  assign: (id: string, target: Assignment) => Result;
  changeAvailability: (id: string, a: Availability) => Result;
  statusAction: (id: string, action: StatusAction) => Result;
  createTeam: (draft: TeamDraft) => Result & { teamId?: string };
  updateTeam: (teamId: string, draft: TeamDraft) => Result;
  disbandTeam: (teamId: string) => Result;
  assignTeam: (teamId: string, target: Assignment) => Result;
  releaseTeam: (teamId: string) => Result;
}

const Ctx = createContext<VolunteerStore | null>(null);
let teamSeq = 0;

function initialState(): RosterState {
  const seeds = COMMUNITY_IDS.map(getSeedRoster);
  return { volunteers: seeds.flatMap((s) => s.volunteers), teams: seeds.flatMap((s) => s.teams) };
}

export function VolunteerStoreProvider({ children }: { children: ReactNode }) {
  const { community } = useCommunity();
  const [state, setState] = useState<RosterState>(initialState);
  const ref = useRef<RosterState>(state);

  const run = useCallback(<T extends { state: RosterState; result: Result }>(fn: (s: RosterState) => T): T => {
    const out = fn(ref.current);
    if (out.result.ok) { ref.current = out.state; setState(out.state); }
    return out;
  }, []);

  const communityId = community.id;
  const volunteers = useMemo(() => state.volunteers.filter((v) => v.communityId === communityId), [state.volunteers, communityId]);
  const teams = useMemo(() => state.teams.filter((t) => t.communityId === communityId), [state.teams, communityId]);

  const value = useMemo<VolunteerStore>(() => ({
    volunteers, teams,
    findVolunteer: (id) => ref.current.volunteers.find((v) => v.id === id),
    assign: (id, target) => run((s) => assignVolunteer(s, id, target)).result,
    changeAvailability: (id, a) => run((s) => setAvailabilityRule(s, id, a)).result,
    statusAction: (id, action) => run((s) => applyStatusAction(s, id, action)).result,
    createTeam: (draft) => { const out = run((s) => createTeamRule(s, communityId, draft, `t-${++teamSeq}`, new Date())); return { ...out.result, teamId: out.result.ok ? out.teamId : undefined }; },
    updateTeam: (teamId, draft) => run((s) => updateTeamRule(s, teamId, draft)).result,
    disbandTeam: (teamId) => run((s) => disbandTeamRule(s, teamId)).result,
    assignTeam: (teamId, target) => run((s) => assignTeamRule(s, teamId, target)).result,
    releaseTeam: (teamId) => run((s) => releaseTeamRule(s, teamId)).result,
  }), [volunteers, teams, run, communityId]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVolunteers() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useVolunteers must be used inside <VolunteerStoreProvider>');
  return ctx;
}
