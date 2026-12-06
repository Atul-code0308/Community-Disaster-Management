/**
 * Emergency Communication Center rules — pure functions (no React, no icons) so they can be tested on their own.
 */
import type { AttachmentMeta } from '@/data/alertTypes';
import type { Status } from '@/lib/status';
import type {
  BroadcastAudience, CommsState, ConversationKind, Message, MessagePriority, Sender, SharedLocation,
} from '@/data/commsTypes';
import type { Volunteer, VolunteerTeam } from '@/data/volunteerTypes';
import { SKILL_LABEL } from '@/lib/volunteerCore';

/* ---------- vocabulary ---------- */
export const PRIORITY_META: Record<MessagePriority, { label: string; tone: Status | 'neutral'; rank: number; hint: string }> = {
  normal: { label: 'NORMAL', tone: 'neutral', rank: 0, hint: 'Routine coordination' },
  important: { label: 'IMPORTANT', tone: 'info', rank: 1, hint: 'Read soon' },
  urgent: { label: 'URGENT', tone: 'high', rank: 2, hint: 'Act now' },
  emergency: { label: 'EMERGENCY', tone: 'critical', rank: 3, hint: 'Life safety — interrupts everyone' },
};
export const priorityRank = (p: MessagePriority) => PRIORITY_META[p].rank;
export const topPriority = (list: Message[]): MessagePriority | undefined =>
  list.reduce<MessagePriority | undefined>((top, m) => (top === undefined || priorityRank(m.priority) > priorityRank(top) ? m.priority : top), undefined);

export const AUDIENCE_LABEL: Record<BroadcastAudience, string> = {
  all: 'All volunteers', available: 'Available volunteers', on_duty: 'Volunteers on duty', leaders: 'Team leaders',
};

export const KIND_LABEL: Record<ConversationKind, string> = { broadcast: 'Broadcast', team: 'Team chat', incident: 'Incident chat', volunteer: 'Volunteer' };

/* ---------- conversation ids ---------- */
export const convId = {
  broadcast: (communityId: string) => `broadcast:${communityId}`,
  team: (teamId: string) => `team:${teamId}`,
  incident: (incidentId: string) => `incident:${incidentId}`,
  dm: (volunteerId: string) => `dm:${volunteerId}`,
};
export function parseConvId(id: string): { kind: ConversationKind; ref: string } | null {
  const i = id.indexOf(':');
  if (i < 0) return null;
  const head = id.slice(0, i); const ref = id.slice(i + 1);
  const kind = head === 'broadcast' ? 'broadcast' : head === 'team' ? 'team' : head === 'incident' ? 'incident' : head === 'dm' ? 'volunteer' : null;
  return kind && ref ? { kind, ref } : null;
}

/* ---------- audiences ---------- */
export function audienceVolunteers(audience: BroadcastAudience, volunteers: Volunteer[], teams: VolunteerTeam[]): Volunteer[] {
  switch (audience) {
    case 'all': return volunteers;
    case 'available': return volunteers.filter((v) => v.status === 'available');
    case 'on_duty': return volunteers.filter((v) => v.status === 'on_duty');
    case 'leaders': { const leaders = new Set(teams.map((t) => t.leaderId)); return volunteers.filter((v) => leaders.has(v.id)); }
  }
}

/* ---------- senders ---------- */
export const senderFromVolunteer = (v: Volunteer): Sender => ({ id: v.id, name: v.name, role: `${SKILL_LABEL[v.skills[0]]} volunteer` });

/* ---------- state transitions ---------- */
export const MAX_BODY = 1000;

export interface Draft { body: string; priority: MessagePriority; attachments: AttachmentMeta[]; location?: SharedLocation }

/** null = OK to send. */
export function validateDraft(d: Draft): string | null {
  const body = d.body.trim();
  if (!body && d.attachments.length === 0 && !d.location) return 'Write a message, attach a file or share a location.';
  if (body.length > MAX_BODY) return `Messages can be up to ${MAX_BODY} characters (this one is ${body.length}).`;
  return null;
}

export function appendMessage(s: CommsState, communityId: string, msg: Message, opts: { fromMe: boolean; active: boolean }): CommsState {
  const id = msg.conversationId;
  const unread = opts.fromMe || opts.active ? 0 : (s.unread[id] ?? 0) + 1;
  return {
    ...s,
    messages: { ...s.messages, [id]: [...(s.messages[id] ?? []), msg] },
    unread: { ...s.unread, [id]: unread },
    community: { ...s.community, [id]: communityId },
  };
}
export const markRead = (s: CommsState, id: string): CommsState => ((s.unread[id] ?? 0) === 0 ? s : { ...s, unread: { ...s.unread, [id]: 0 } });
export function openConversation(s: CommsState, communityId: string, id: string): CommsState {
  if (s.opened.includes(id) || (s.messages[id]?.length ?? 0) > 0) return s;
  return { ...s, opened: [...s.opened, id], community: { ...s.community, [id]: communityId } };
}

/** The unread messages of a conversation (the last N that were not sent by "me"). */
export function unreadMessages(s: CommsState, id: string): Message[] {
  const n = s.unread[id] ?? 0;
  if (!n) return [];
  return (s.messages[id] ?? []).filter((m) => m.sender.id !== 'me').slice(-n);
}

export function unreadSummary(s: CommsState, communityId: string) {
  let total = 0; let emergencyCount = 0; let emergencyConv: string | undefined; let emergencyAt = 0;
  for (const id of Object.keys(s.unread)) {
    if (s.community[id] !== communityId || !s.unread[id]) continue;
    total += s.unread[id];
    for (const m of unreadMessages(s, id)) {
      if (m.priority !== 'emergency') continue;
      emergencyCount += 1;
      if (m.at.getTime() >= emergencyAt) { emergencyAt = m.at.getTime(); emergencyConv = id; }
    }
  }
  return { total, emergencyCount, emergencyConv };
}

/* ---------- conversation list ---------- */
export interface ConversationView {
  id: string;
  kind: ConversationKind;
  title: string;
  subtitle: string;
  last?: Message;
  unread: number;
  /** Highest priority among unread messages. */
  unreadPriority?: MessagePriority;
  emergencyUnread: boolean;
  count: number;
}

export interface IncidentRef { id: string; type: string; location: string }

export function buildConversations(a: { communityId: string; state: CommsState; teams: VolunteerTeam[]; volunteers: Volunteer[]; incidents: IncidentRef[] }): ConversationView[] {
  const { communityId, state, teams, volunteers, incidents } = a;
  const exists = (id: string) => (state.messages[id]?.length ?? 0) > 0 || state.opened.includes(id);
  const view = (id: string, kind: ConversationKind, title: string, subtitle: string): ConversationView => {
    const list = state.messages[id] ?? [];
    const unread = state.unread[id] ?? 0;
    const um = unreadMessages(state, id);
    return { id, kind, title, subtitle, last: list[list.length - 1], unread, unreadPriority: topPriority(um), emergencyUnread: um.some((m) => m.priority === 'emergency'), count: list.length };
  };
  const out: ConversationView[] = [view(convId.broadcast(communityId), 'broadcast', 'Broadcasts', 'Announcements to volunteers and team leaders')];
  for (const t of teams) out.push(view(convId.team(t.id), 'team', t.name, `${t.memberIds.length} volunteers${t.focus ? ` · ${t.focus}` : ''}`));
  for (const i of incidents) if (exists(convId.incident(i.id))) out.push(view(convId.incident(i.id), 'incident', `${i.id} · ${i.type}`, i.location));
  for (const v of volunteers) if (exists(convId.dm(v.id))) out.push(view(convId.dm(v.id), 'volunteer', v.name, `${SKILL_LABEL[v.skills[0]]} · ${v.location}`));
  return out.sort(byActivity);
}

/** Unread emergencies first, then unread by priority, then the most recent activity. Empty conversations go last. */
export function byActivity(a: ConversationView, b: ConversationView): number {
  if (a.emergencyUnread !== b.emergencyUnread) return a.emergencyUnread ? -1 : 1;
  const t = (c: ConversationView) => c.last?.at.getTime() ?? 0;
  return t(b) - t(a) || a.title.localeCompare(b.title);
}

export type ListTab = 'all' | 'unread' | 'broadcast' | 'team' | 'incident' | 'volunteer';
export const LIST_TABS: { id: ListTab; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'unread', label: 'Unread' }, { id: 'broadcast', label: 'Broadcast' },
  { id: 'team', label: 'Teams' }, { id: 'incident', label: 'Incidents' }, { id: 'volunteer', label: 'Volunteers' },
];
export function filterConversations(list: ConversationView[], tab: ListTab, query: string): ConversationView[] {
  const q = query.trim().toLowerCase();
  return list.filter((c) => {
    if (tab === 'unread' && c.unread === 0) return false;
    if (tab !== 'all' && tab !== 'unread' && c.kind !== tab) return false;
    if (!q) return true;
    return `${c.title} ${c.subtitle} ${c.last?.body ?? ''}`.toLowerCase().includes(q);
  });
}

/** Short preview for the list: "Name: text", or a note about attachments / a location. */
export function previewText(m: Message | undefined): string {
  if (!m) return 'No messages yet';
  const who = m.sender.id === 'me' ? 'You' : m.sender.name.split(' ')[0];
  if (m.system) return m.body;
  const extras = [m.attachments.length ? `${m.attachments.length} attachment${m.attachments.length === 1 ? '' : 's'}` : '', m.location ? 'location' : ''].filter(Boolean).join(' + ');
  const text = m.body.trim() || (extras ? `Shared ${extras}` : '');
  return `${who}: ${text}`;
}

export const REPLY_TEXT: Record<MessagePriority, string> = {
  normal: 'Thanks — received.',
  important: 'Acknowledged. I will follow up shortly.',
  urgent: 'On it — responding now. Will confirm shortly.',
  emergency: 'Copy that — moving immediately. Confirming my ETA.',
};

/** Where the message goes in the thread: "10:42" today, otherwise "Mon 10:42". */
export function stamp(date: Date, now: number): string {
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const sameDay = new Date(now).toDateString() === date.toDateString();
  return sameDay ? time : `${date.toLocaleDateString([], { weekday: 'short' })} ${time}`;
}
