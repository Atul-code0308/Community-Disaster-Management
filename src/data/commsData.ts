/**
 * DEMO / SIMULATED DATA — every message below is fictional. Senders, teams, incidents and shelters are the same ones used by the
 * Volunteers page, the Dashboard and the Live Map (looked up by id), so names and locations always agree.
 * Timestamps are "minutes before module load".
 */
import { getMapData } from './mapData';
import { getSeedRoster } from './volunteerData';
import type { AttachmentMeta } from './alertTypes';
import type { CommsState, Message, MessagePriority, Sender, SharedLocation } from './commsTypes';
import { convId, senderFromVolunteer } from '@/lib/commsCore';

const BASE = Date.now();
const ago = (minutes: number) => new Date(BASE - minutes * 60_000);

export const ME: Sender = { id: 'demo-user', name: 'Demo responder', role: 'Response team' };
const DISPATCH: Sender = { id: 'staff-dispatch', name: 'Dispatch Desk', role: 'Emergency dispatch' };
const COMMANDER: Sender = { id: 'staff-ic', name: 'Dana Whitfield', role: 'Incident Commander' };

let seq = 0;
const file = (name: string, size: number, type: string): AttachmentMeta => ({ name, size, type });

function loc(communityId: string, kind: 'incident' | 'shelter', id: string): SharedLocation {
  const m = getMapData(communityId);
  if (kind === 'incident') {
    const i = m.incidents.find((x) => x.id === id);
    if (!i) throw new Error(`commsData: unknown incident ${id}`);
    return { label: `${i.id} · ${i.location}`, detail: i.type, lat: i.position.lat, lng: i.position.lng };
  }
  const s = m.shelters.find((x) => x.id === id);
  if (!s) throw new Error(`commsData: unknown shelter ${id}`);
  return { label: s.name, detail: s.address, lat: s.position.lat, lng: s.position.lng, shelterId: s.id };
}

function build(): CommsState {
  const state: CommsState = { messages: {}, unread: {}, opened: [], community: {} };
  const add = (communityId: string, conversationId: string, sender: Sender, minutes: number, priority: MessagePriority, body: string, extra: Partial<Message> = {}) => {
    const msg: Message = { id: `M-${++seq}`, conversationId, sender, body, priority, at: ago(minutes), attachments: [], ...extra };
    (state.messages[conversationId] ??= []).push(msg);
    state.community[conversationId] = communityId;
  };
  const unread = (id: string, n: number) => { state.unread[id] = n; };
  const who = (communityId: string, volunteerId: string) => senderFromVolunteer(getSeedRoster(communityId).volunteers.find((v) => v.id === volunteerId)!);

  /* ───── Riverside District ───── */
  const rvB = convId.broadcast('riverside');
  add('riverside', rvB, ME, 190, 'important', 'Volunteer check-in is open at Riverside Community Center. Wear your badge and sign in with the desk lead before taking an assignment.', { audience: 'all', recipients: 30 });
  add('riverside', rvB, ME, 95, 'urgent', 'River forecast raised. Volunteers assigned to Eastbank: report to Eastbank Recreation Hall staging within 20 minutes.', { audience: 'available', recipients: 8, location: loc('riverside', 'shelter', 'S-3') });
  add('riverside', rvB, DISPATCH, 14, 'emergency', 'Chlorine release at the Water Treatment Plant. Stay out of the 500 m zone, move upwind and confirm your position by reply. Do not enter the plant area.', { audience: 'all', recipients: 30, location: loc('riverside', 'incident', 'INC-2419') });
  unread(rvB, 1);

  const t6 = convId.team('rv-t6');
  add('riverside', t6, who('riverside', 'rv-01'), 62, 'normal', 'Floors 1–3 of Block A are checked. Two residents need help collecting medication.');
  add('riverside', t6, ME, 55, 'normal', 'Thanks Priya. Send their names to dispatch and note the pharmacy they use.');
  add('riverside', t6, who('riverside', 'rv-04'), 31, 'important', 'Oak Terrace: one resident needs a wheelchair-accessible ride to the shelter.', { location: loc('riverside', 'incident', 'INC-2421') });
  add('riverside', t6, who('riverside', 'rv-01'), 6, 'urgent', 'Resident in unit 214 is short of breath. We need medical support at Riverside Senior Apartments now.');
  unread(t6, 1);

  const t3 = convId.team('rv-t3');
  add('riverside', t3, who('riverside', 'rv-10'), 90, 'normal', 'Dinner service starts at 18:00. 215 meals are prepared.');
  add('riverside', t3, who('riverside', 'rv-13'), 40, 'important', 'The medical station is low on blankets and bandages. Photo of current stock attached.', { attachments: [file('medical-station-stock.jpg', 1_240_000, 'image/jpeg')] });
  add('riverside', t3, ME, 25, 'normal', 'Logistics is sending a restock in about 20 minutes.');

  const i2431 = convId.incident('INC-2431');
  add('riverside', i2431, DISPATCH, 3, 'urgent', 'Caller reports six people on vehicle roofs at the Canal Road underpass. Water is still rising.', { location: loc('riverside', 'incident', 'INC-2431') });
  add('riverside', i2431, ME, 2, 'urgent', 'Rescue Team 1 is being re-tasked from Fire Station 1, ETA about 15 minutes. Any search & rescue volunteer nearby please report.');
  add('riverside', i2431, who('riverside', 'rv-19'), 1, 'important', 'I am about 8 minutes away with a throw-bag kit and can stay clear of the water until the boat team arrives.');
  unread(i2431, 2);

  const i2428 = convId.incident('INC-2428');
  add('riverside', i2428, COMMANDER, 8, 'important', 'Block C access is flooded to the stairwell. Team assignment is pending. Keep volunteers clear until a rescue team is on site.');

  const dmFatima = convId.dm('rv-27');
  add('riverside', dmFatima, ME, 21, 'urgent', 'Fatima, Ambulance 3 reaches St. Mary’s in 5 minutes. Please meet the crew at the main entrance.');
  add('riverside', dmFatima, who('riverside', 'rv-27'), 17, 'normal', 'On my way, about 3 minutes out.');

  /* ───── Hillcrest Neighborhood ───── */
  const hcB = convId.broadcast('hillcrest');
  add('hillcrest', hcB, ME, 240, 'normal', 'Heat advisory continues. Carry water and rotate volunteers every 90 minutes on outdoor tasks.', { audience: 'all', recipients: 14 });
  add('hillcrest', hcB, ME, 70, 'important', 'Ridge Road remains closed at km 2. Use Summit Road for all volunteer vehicles.', { audience: 'all', recipients: 14 });
  const hcT2 = convId.team('hc-t2');
  add('hillcrest', hcT2, who('hillcrest', 'hc-01'), 20, 'normal', 'Terrace Court: three households checked, all fine.');
  add('hillcrest', hcT2, who('hillcrest', 'hc-03'), 9, 'urgent', 'Resident at number 6 is not answering and a neighbour says they use oxygen. Requesting a welfare escalation.');
  unread(hcT2, 1);
  const hcI = convId.incident('INC-1187');
  add('hillcrest', hcI, who('hillcrest', 'hc-06'), 33, 'important', 'Shoulder crack has widened by about 10 cm since the last check. Photo attached.', { attachments: [file('ridge-road-km2.jpg', 880_000, 'image/jpeg'), file('slope-readings.pdf', 140_000, 'application/pdf')] });

  /* ───── Harbor Town ───── */
  const hbB = convId.broadcast('harbor');
  add('harbor', hbB, ME, 175, 'normal', 'King Tide Advisory is in effect. No action needed. All volunteers stay on standby.', { audience: 'all', recipients: 10 });
  const hbT1 = convId.team('hb-t1');
  add('harbor', hbT1, who('harbor', 'hb-01'), 120, 'normal', 'Standby kits at Harbor Square are checked and sealed.');

  return state;
}

let cached: CommsState | null = null;
/** Seed conversations for every community. Never mutated; the store copies it. */
export function getSeedComms(): CommsState {
  return (cached ??= build());
}
