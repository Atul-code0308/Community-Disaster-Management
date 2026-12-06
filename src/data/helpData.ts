/**
 * DEMO / SIMULATED DATA — the resident's "previous requests". Every request here is fictional.
 * Replace `getSeedHelpRequests` with an API call when a backend exists. Timestamps are "minutes before module load".
 * IDs stay below 10482 because that is the first request number handed out in a session (see ResponseStore).
 */
import { HELP_STAGES, type HelpRequest, type HelpStage, type HelpType, type HelpUrgency, type SpecialNeed } from './helpTypes';

const BASE = Date.now();
const ago = (minutes: number) => new Date(BASE - minutes * 60_000);

const TEAMS: Record<HelpType, string> = {
  medical: 'Ambulance 2', rescue: 'Rescue Team 3', evacuation: 'Evacuation Unit 1', food: 'Relief Kitchen Volunteers', water: 'Water Distribution Team',
  shelter: 'Shelter Coordination Desk', transportation: 'Transport Volunteers', missing_person: 'Search & Welfare Team', other: 'Response Coordination Desk',
};

/** `stageMinutes` = minutes-ago for each stage reached, oldest first (so its length decides the current stage). */
function req(id: number, communityId: string, type: HelpType, location: string, people: number, urgency: HelpUrgency, description: string,
  stageMinutes: number[], specialNeeds: SpecialNeed[] = []): HelpRequest {
  const history = stageMinutes.map((m, i) => ({ stage: HELP_STAGES[i] as HelpStage, at: ago(m) }));
  const stage = history[history.length - 1].stage;
  return {
    id, communityId, type, location, locationFromGps: false, people, urgency, specialNeeds, description, attachments: [],
    createdAt: ago(stageMinutes[0]), stage, history,
    assignedTeam: stageMinutes.length >= 3 ? TEAMS[type] : undefined,
  };
}

export function getSeedHelpRequests(): HelpRequest[] {
  return [
    // Riverside District — the resident has one open request and two closed ones.
    req(10477, 'riverside', 'water', '14 Willow Avenue, Riverside District', 4, 'high', 'Tap water is unsafe and we have no bottled water left. Two of us are children.',
      [95, 88, 64, 22], ['children']),
    req(10431, 'riverside', 'medical', '14 Willow Avenue, Riverside District', 1, 'critical', 'My father ran out of his heart medication and the pharmacy is flooded.',
      [1500, 1494, 1488, 1475, 1450], ['elderly', 'medication']),
    req(10398, 'riverside', 'food', 'Riverside Community Hall', 3, 'low', 'Meals for three people sheltering at the hall.',
      [2900, 2880, 2850, 2800, 2760]),
    // Hillcrest Neighborhood
    req(10462, 'hillcrest', 'transportation', '3 Cedar Rise, Hillcrest Neighborhood', 2, 'medium', 'We need a ride to the evacuation centre. One person uses a wheelchair.',
      [140, 128, 105], ['mobility']),
    req(10405, 'hillcrest', 'shelter', 'Hillcrest Primary School gate', 5, 'medium', 'Our house has no power or heating.',
      [2700, 2690, 2670, 2640, 2600]),
    // Harbor Town
    req(10388, 'harbor', 'evacuation', 'Pier 4, Harbor Town', 2, 'high', 'Road to the pier is flooded. We could not leave by car.',
      [3300, 3290, 3270, 3250, 3200]),
  ];
}
