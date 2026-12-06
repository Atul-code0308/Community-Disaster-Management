import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BroadcastAudience, CommsState, Message, MessagePriority, Sender } from '@/data/commsTypes';
import { ME, getSeedComms } from '@/data/commsData';
import { useCommunity } from '@/layout/CommunityContext';
import {
  appendMessage, audienceVolunteers, convId, markRead as markReadRule, openConversation, parseConvId, REPLY_TEXT, senderFromVolunteer,
  unreadSummary, validateDraft, type Draft,
} from '@/lib/commsCore';
import { useVolunteers } from '@/store/VolunteerStore';

/**
 * In-memory (mock) messaging. NOTHING is sent anywhere: no SMS, radio, e-mail or push, and a reload resets it.
 * Direct chats with a volunteer get a simulated reply a moment later so the unread / priority behaviour can be seen.
 */
export type SendResult = { ok: true; message: Message } | { ok: false; error: string };

interface CommsStore {
  state: CommsState;
  /** Send as the coordinator into any conversation (team, incident, direct or broadcast). */
  send: (conversationId: string, draft: Draft) => SendResult;
  /** Broadcast to an audience of the selected community. Recipients are counted from the current roster. */
  broadcast: (draft: Draft, audience: BroadcastAudience) => SendResult;
  /** Send as someone other than the coordinator (a team member posting from their dashboard). Counts as unread for everyone else. */
  sendAs: (conversationId: string, draft: Draft, sender: Sender) => SendResult;
  /** Make sure a conversation exists (incident / direct chats start empty). */
  open: (conversationId: string) => void;
  markRead: (conversationId: string) => void;
  /** The conversation currently on screen, so replies that arrive there are not counted as unread. */
  setActive: (conversationId: string | null) => void;
  unread: ReturnType<typeof unreadSummary>;
}

const Ctx = createContext<CommsStore | null>(null);
let msgSeq = 1000;
export const REPLY_DELAY_MS = 1800;

export function CommsStoreProvider({ children }: { children: ReactNode }) {
  const { community } = useCommunity();
  const { volunteers, teams, findVolunteer } = useVolunteers();
  const [state, setState] = useState<CommsState>(() => structuredCloneState(getSeedComms()));
  const ref = useRef<CommsState>(state);
  const active = useRef<string | null>(null);
  const timers = useRef<Set<number>>(new Set());
  useEffect(() => { const t = timers.current; return () => { t.forEach((id) => window.clearTimeout(id)); t.clear(); }; }, []);

  const commit = useCallback((next: CommsState) => { ref.current = next; setState(next); }, []);
  const communityId = community.id;

  const post = useCallback((conversationId: string, cid: string, msg: Omit<Message, 'id' | 'conversationId' | 'at'>, fromMe: boolean): Message => {
    const full: Message = { ...msg, id: `M-${++msgSeq}`, conversationId, at: new Date() };
    commit(appendMessage(ref.current, cid, full, { fromMe, active: active.current === conversationId }));
    return full;
  }, [commit]);

  const send = useCallback<CommsStore['send']>((conversationId, draft) => {
    const error = validateDraft(draft);
    if (error) return { ok: false, error };
    const cid = ref.current.community[conversationId] ?? communityId;
    const message = post(conversationId, cid, { sender: ME, body: draft.body.trim(), priority: draft.priority, attachments: draft.attachments, location: draft.location }, true);
    const parsed = parseConvId(conversationId);
    if (parsed?.kind === 'volunteer') {
      const v = findVolunteer(parsed.ref);
      if (v && v.status === 'offline') {
        post(conversationId, cid, { sender: { id: 'system', name: 'System', role: 'Delivery notice' }, body: `${v.name} is offline. The message will be shown when they are back online (simulated).`, priority: 'normal', attachments: [], system: true }, false);
      } else if (v) {
        const reply: MessagePriority = 'normal';
        const timer = window.setTimeout(() => {
          timers.current.delete(timer);
          post(conversationId, cid, { sender: senderFromVolunteer(v), body: REPLY_TEXT[draft.priority], priority: reply, attachments: [] }, false);
        }, REPLY_DELAY_MS);
        timers.current.add(timer);
      }
    }
    return { ok: true, message };
  }, [communityId, findVolunteer, post]);

  const sendAs = useCallback<CommsStore['sendAs']>((conversationId, draft, sender) => {
    const error = validateDraft(draft);
    if (error) return { ok: false, error };
    const cid = ref.current.community[conversationId] ?? communityId;
    const message = post(conversationId, cid, { sender, body: draft.body.trim(), priority: draft.priority, attachments: draft.attachments, location: draft.location }, false);
    return { ok: true, message };
  }, [communityId, post]);

  const broadcast = useCallback<CommsStore['broadcast']>((draft, audience) => {
    const error = validateDraft(draft);
    if (error) return { ok: false, error };
    const recipients = audienceVolunteers(audience, volunteers, teams).length;
    if (recipients === 0) return { ok: false, error: 'No one is in this audience right now. Pick a different audience.' };
    const id = convId.broadcast(communityId);
    const message = post(id, communityId, { sender: ME, body: draft.body.trim(), priority: draft.priority, attachments: draft.attachments, location: draft.location, audience, recipients }, true);
    return { ok: true, message };
  }, [communityId, post, teams, volunteers]);

  const open = useCallback((id: string) => commit(openConversation(ref.current, ref.current.community[id] ?? communityId, id)), [commit, communityId]);
  const markRead = useCallback((id: string) => { const next = markReadRule(ref.current, id); if (next !== ref.current) commit(next); }, [commit]);
  const setActive = useCallback((id: string | null) => { active.current = id; }, []);

  const unread = useMemo(() => unreadSummary(state, communityId), [state, communityId]);
  const value = useMemo<CommsStore>(() => ({ state, send, sendAs, broadcast, open, markRead, setActive, unread }), [state, send, sendAs, broadcast, open, markRead, setActive, unread]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The seed is shared; each session gets its own copy of the containers (messages themselves are never mutated). */
function structuredCloneState(s: CommsState): CommsState {
  return { messages: Object.fromEntries(Object.entries(s.messages).map(([k, v]) => [k, [...v]])), unread: { ...s.unread }, opened: [...s.opened], community: { ...s.community } };
}

export function useComms() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useComms must be used inside <CommsStoreProvider>');
  return ctx;
}
