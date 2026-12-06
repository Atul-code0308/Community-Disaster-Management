import { Search } from 'lucide-react';
import { Input } from '@/components/ui';
import { cn } from '@/lib/cn';
import { filterConversations, KIND_LABEL, LIST_TABS, previewText, PRIORITY_META, stamp, type ConversationView, type ListTab } from '@/lib/commsCore';
import { KIND_ICON, PriorityBadge } from './parts';

interface Props {
  all: ConversationView[];
  activeId: string | null;
  tab: ListTab;
  query: string;
  now: number;
  onTab: (t: ListTab) => void;
  onQuery: (q: string) => void;
  onPick: (id: string) => void;
}

export function ConversationList({ all, activeId, tab, query, now, onTab, onQuery, onPick }: Props) {
  const list = filterConversations(all, tab, query);
  const unreadTotal = all.reduce((n, c) => n + c.unread, 0);
  return (
    <section className="cl" aria-label="Conversations">
      <div className="cl__tools">
        <Input label="Search conversations" type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Name, incident or message" />
        <div className="cl__tabs" role="group" aria-label="Conversation type">
          {LIST_TABS.map((t) => (
            <button key={t.id} type="button" className={cn('cl__tab', tab === t.id && 'is-active')} aria-pressed={tab === t.id} onClick={() => onTab(t.id)}>
              {t.label}{t.id === 'unread' && unreadTotal > 0 && <span className="cl__tabcount">{unreadTotal}</span>}
            </button>
          ))}
        </div>
      </div>
      <p className="mx-count cl__count" role="status" aria-live="polite">{list.length} conversation{list.length === 1 ? '' : 's'}</p>
      {list.length === 0 ? (
        <p className="cl__empty"><Search size={18} aria-hidden="true" />No conversations match.</p>
      ) : (
        <ul className="cl__list">
          {list.map((c) => {
            const Icon = KIND_ICON[c.kind];
            return (
              <li key={c.id}>
                <button type="button" className={cn('ci', c.id === activeId && 'is-active', c.unread > 0 && 'has-unread', c.emergencyUnread && 'ci--emergency')}
                  aria-current={c.id === activeId ? 'true' : undefined} onClick={() => onPick(c.id)} data-testid={`conv-${c.id}`}>
                  <span className="ci__icon" aria-hidden="true"><Icon size={18} /></span>
                  <span className="ci__main">
                    <span className="ci__top">
                      <span className="ci__title">{c.title}</span>
                      {c.last && <time className="ci__time" dateTime={c.last.at.toISOString()}>{stamp(c.last.at, now)}</time>}
                    </span>
                    <span className="ci__kind">{KIND_LABEL[c.kind]} · {c.subtitle}</span>
                    <span className="ci__preview">{previewText(c.last)}</span>
                    {c.unread > 0 && (
                      <span className="ci__badges">
                        <span className="ci__unread">{c.unread} new</span>
                        {c.unreadPriority && c.unreadPriority !== 'normal' && <PriorityBadge priority={c.unreadPriority} size="sm" />}
                        <span className="sr-only">{c.unread} unread, highest priority {c.unreadPriority ? PRIORITY_META[c.unreadPriority].label : 'normal'}</span>
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
