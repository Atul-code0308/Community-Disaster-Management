/**
 * DEMO / SIMULATED DATA — every name, number and request below is fictional.
 * Two things live here for the Coordinator Dashboard:
 *  1. the queue of help requests that no team has been assigned to yet (a subset of the open requests the Dashboard counts), and
 *  2. account verification applications waiting for a decision.
 * Replace `getSeedQueue` / `getSeedApplications` with API calls when a backend exists. Timestamps are "minutes before module load".
 */
import { HELP_STAGES, type HelpRequest, type HelpStage, type HelpType, type HelpUrgency, type SpecialNeed } from './helpTypes';
import type { ApplicantRole, VerificationApplication } from './coordinatorTypes';

const BASE = Date.now();
const ago = (minutes: number) => new Date(BASE - minutes * 60_000);

/** `stageMinutes` = minutes-ago for each stage reached (1 = received only, 2 = also verified). */
function queued(id: number, communityId: string, type: HelpType, location: string, people: number, urgency: HelpUrgency, description: string,
  stageMinutes: number[], specialNeeds: SpecialNeed[] = []): HelpRequest {
  const history = stageMinutes.map((m, i) => ({ stage: HELP_STAGES[i] as HelpStage, at: ago(m) }));
  return {
    id, communityId, type, location, locationFromGps: false, people, urgency, specialNeeds, description, attachments: [],
    createdAt: ago(stageMinutes[0]), stage: history[history.length - 1].stage, history,
  };
}

/** A request a coordinator already gave to a team (so it is NOT in the unassigned queue, but it is on that team's Team Member Dashboard). */
function givenTo(team: string, base: HelpRequest): HelpRequest { return { ...base, assignedTeam: team }; }

/** Requests still waiting for a team. IDs stay below 10482 (the first request number a session hands out) and clear of the resident's own seeds. */
export function getSeedQueue(): HelpRequest[] {
  return [
    // Riverside District
    queued(10476, 'riverside', 'evacuation', 'Eastbank Apartments, Block C, 3rd floor', 4, 'critical', 'Stairwell is flooded and the lift is out. One resident cannot walk without help.', [14], ['mobility', 'elderly']),
    queued(10475, 'riverside', 'medical', '12 Oak Terrace, Riverside District', 1, 'high', 'Oxygen concentrator has no power and the spare cylinder is almost empty.', [22, 17], ['oxygen']),
    queued(10473, 'riverside', 'water', '40 Birch Lane, Riverside District', 6, 'high', 'No safe drinking water since this morning. Two infants in the house.', [41, 35], ['children']),
    queued(10470, 'riverside', 'transportation', 'Willow Avenue bus shelter', 2, 'medium', 'Need a lift to Northgate High School shelter. One person uses a wheelchair.', [55], ['mobility']),
    queued(10468, 'riverside', 'shelter', 'Canal Road car park', 5, 'medium', 'Home flooded. Family of five sleeping in the car.', [63, 58], ['children', 'pets']),
    // Hillcrest Neighborhood
    queued(10466, 'hillcrest', 'transportation', '9 Ridge Road, Hillcrest Neighborhood', 1, 'medium', 'Cannot drive; needs a ride away from the Ridge Road slope.', [48], ['mobility']),
    queued(10464, 'hillcrest', 'evacuation', '21 Terrace Court, Hillcrest Neighborhood', 3, 'low', 'Would like to leave early before the landslide watch gets worse.', [75, 70]),
    // Already assigned (shown to the team on the Team Member Dashboard, never in the unassigned queue)
    givenTo('Volunteer Team 6', queued(10472, 'riverside', 'medical', 'Riverside Senior Apartments, Unit 2B', 1, 'high', 'Resident with diabetes has not answered the door since last night. Neighbours are worried.', [48, 42, 30], ['medication', 'elderly'])),
    givenTo('Volunteer Team 6', queued(10469, 'riverside', 'transportation', '8 Oak Terrace, Riverside District', 2, 'medium', 'Needs a lift to Riverside Community Center. One person uses a walker.', [70, 65, 50, 35], ['mobility'])),
    givenTo('Volunteer Team 2', queued(10465, 'hillcrest', 'medical', '5 Crest Drive, Hillcrest Neighborhood', 1, 'medium', 'Needs a blood-pressure check and medication pick-up from the pharmacy.', [60, 52, 40], ['medication'])),
    // Harbor Town: nothing waiting. The panel shows its empty state.
  ];
}

const doc = (name: string, provided = true) => ({ name, provided });
function app(n: number, communityId: string, name: string, requestedRole: ApplicantRole, minutes: number, extra: Partial<VerificationApplication> & Pick<VerificationApplication, 'skills' | 'statement' | 'documents'>): VerificationApplication {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');
  return {
    id: `VER-${n}`, communityId, name, requestedRole, email: `${slug}@example.test`, phone: `555-01${String(n % 100).padStart(2, '0')}`,
    submittedAt: ago(minutes), status: 'pending', ...extra,
  };
}

/** Applications waiting for a decision. */
export function getSeedApplications(): VerificationApplication[] {
  return [
    app(3041, 'riverside', 'Marcus Bell', 'medical_responder', 35, {
      organization: 'Riverside General Hospital', skills: ['Paramedic', 'First aid instructor'],
      statement: 'Off-duty paramedic. I can staff the shelter medical stations or ride with an ambulance crew.',
      documents: [doc('Photo ID'), doc('Paramedic licence'), doc('Employer reference')],
    }),
    app(3040, 'riverside', 'Lena Okafor', 'volunteer', 90, {
      skills: ['Logistics', 'Driving (van)'], statement: 'I have a van and can move supplies between shelters.',
      documents: [doc('Photo ID'), doc('Driving licence'), doc('Reference letter', false)],
    }),
    app(3037, 'riverside', 'Tomas Reyes', 'team_lead', 180, {
      organization: 'Eastbank Neighbourhood Watch', skills: ['Search & rescue', 'Radio operator'],
      statement: 'Eight years leading the neighbourhood watch. I would like to lead a door-to-door welfare team.',
      documents: [doc('Photo ID'), doc('Search & rescue certificate'), doc('Group letter')],
    }),
    app(3033, 'riverside', 'Priya Nair', 'shelter_staff', 420, {
      organization: 'Eastbank Recreation Hall', skills: ['Shelter intake', 'Languages: Hindi, English'],
      statement: 'Duty coordinator at the Rec Hall. Requesting staff access to update occupancy.',
      documents: [doc('Photo ID'), doc('Employer letter', false)], status: 'more_info', decisionNote: 'Asked for an employer letter on 1 Nov.',
    }),
    app(2214, 'hillcrest', 'Grace Whitfield', 'volunteer', 150, {
      skills: ['First aid', 'Communications'], statement: 'New to the area; I can help with phone trees and welfare calls.',
      documents: [doc('Photo ID'), doc('First-aid certificate')],
    }),
    app(2211, 'hillcrest', 'Samuel Adeyemi', 'team_lead', 600, {
      organization: 'Hillcrest Community Council', skills: ['Logistics', 'Public works'],
      statement: 'I coordinate the council sandbag crews and would like to lead them in an emergency.',
      documents: [doc('Photo ID'), doc('Council letter'), doc('Training record', false)],
    }),
    // Harbor Town: nothing waiting. The panel shows its empty state.
  ];
}
