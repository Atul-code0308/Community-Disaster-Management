import type { AttachmentMeta } from './alertTypes';

/** Emergency Communication Center data contract. Mock / in-memory: no SMS, radio, e-mail or push is ever sent. */

export type MessagePriority = 'normal' | 'important' | 'urgent' | 'emergency';
export const MESSAGE_PRIORITIES: MessagePriority[] = ['normal', 'important', 'urgent', 'emergency'];

export type ConversationKind = 'broadcast' | 'team' | 'incident' | 'volunteer';

/** Who a broadcast goes to. */
export type BroadcastAudience = 'all' | 'available' | 'on_duty' | 'leaders';
export const BROADCAST_AUDIENCES: BroadcastAudience[] = ['all', 'available', 'on_duty', 'leaders'];

export interface Sender { id: string; name: string; role: string }

export interface SharedLocation {
  label: string;
  detail?: string;
  lat: number;
  lng: number;
  /** Set for shelters so the Live Map can open on it (/live-map?shelter=…). */
  shelterId?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  sender: Sender;
  body: string;
  priority: MessagePriority;
  at: Date;
  attachments: AttachmentMeta[];
  location?: SharedLocation;
  /** Broadcasts only. */
  audience?: BroadcastAudience;
  recipients?: number;
  /** Automatic notices such as "X is offline". */
  system?: boolean;
}

/**
 * All conversations live in one map keyed by id:
 *   broadcast:<communityId> · team:<teamId> · incident:<incidentId> · dm:<volunteerId>
 * Team chats exist for every team (teams come from the Volunteers roster); incident and direct chats exist once they have messages or were opened.
 */
export interface CommsState {
  messages: Record<string, Message[]>;
  /** Messages from others that have not been read, per conversation. They are the last N messages not sent by "me". */
  unread: Record<string, number>;
  /** Conversations started without a message yet. */
  opened: string[];
  /** Conversation id -> community id. */
  community: Record<string, string>;
}
