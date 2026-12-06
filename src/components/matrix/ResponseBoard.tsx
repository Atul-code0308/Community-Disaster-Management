import { useState, type DragEvent } from 'react';
import { MATRIX_STATUSES, type MatrixIncident, type MatrixStatus } from '@/data/matrixTypes';
import { cn } from '@/lib/cn';
import { STATUS_LABEL } from '@/lib/matrixCore';
import { IncidentCard } from './IncidentCard';
import { MATRIX_STATUS_META } from './meta';

interface BoardProps {
  groups: Record<MatrixStatus, MatrixIncident[]>;
  now: number;
  /** Mobile: one column at a time, chosen with tabs. */
  stacked: boolean;
  tab: MatrixStatus;
  onTab: (s: MatrixStatus) => void;
  selectedId?: string;
  onOpen: (id: string) => void;
  onMove: (id: string, to: MatrixStatus) => void;
}

export function ResponseBoard({ groups, now, stacked, tab, onTab, selectedId, onOpen, onMove }: BoardProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<MatrixStatus | null>(null);

  const cards = (status: MatrixStatus) => groups[status].map((i) => (
    <IncidentCard key={i.id} incident={i} now={now} selected={i.id === selectedId} draggable={!stacked} dragging={dragId === i.id}
      onOpen={onOpen} onMove={onMove}
      onDragStart={(id, e: DragEvent<HTMLLIElement>) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; setDragId(id); }}
      onDragEnd={() => { setDragId(null); setOver(null); }} />
  ));

  if (stacked) {
    const meta = MATRIX_STATUS_META[tab];
    return (
      <div className="mx-stacked">
        <div className="tabs__list mx-tabs" role="tablist" aria-label="Response status">
          {MATRIX_STATUSES.map((s) => (
            <button key={s} type="button" role="tab" id={`mx-tab-${s}`} aria-selected={tab === s} aria-controls="mx-tabpanel" tabIndex={tab === s ? 0 : -1}
              className={cn('tabs__tab', tab === s && 'is-active')} onClick={() => onTab(s)}
              onKeyDown={(e) => {
                const i = MATRIX_STATUSES.indexOf(s);
                const next = e.key === 'ArrowRight' ? MATRIX_STATUSES[(i + 1) % MATRIX_STATUSES.length] : e.key === 'ArrowLeft' ? MATRIX_STATUSES[(i + MATRIX_STATUSES.length - 1) % MATRIX_STATUSES.length] : null;
                if (next) { e.preventDefault(); onTab(next); document.getElementById(`mx-tab-${next}`)?.focus(); }
              }}>
              {STATUS_LABEL[s]}<span className="tabs__count">{groups[s].length}</span>
            </button>
          ))}
        </div>
        <div id="mx-tabpanel" role="tabpanel" aria-labelledby={`mx-tab-${tab}`} className="mx-stacked__panel">
          <p className="mx-col__hint">{meta.hint}</p>
          <ul className="mx-col__list" aria-label={`${STATUS_LABEL[tab]} incidents`}>
            {groups[tab].length === 0 ? <li className="mx-col__empty">No incidents in {STATUS_LABEL[tab]}.</li> : cards(tab)}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-board" role="region" aria-label="Response board (scrolls horizontally)" tabIndex={0}>
      {MATRIX_STATUSES.map((s) => {
        const { icon: Icon, tone, hint } = MATRIX_STATUS_META[s];
        const items = groups[s];
        return (
          <section
            key={s} className={cn('mx-col', `mx-col--${tone}`, over === s && dragId && 'is-over')} aria-labelledby={`mx-col-${s}`} data-status={s}
            onDragOver={(e) => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== s) setOver(s); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === s ? null : o)); }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain') || dragId;
              setDragId(null); setOver(null);
              if (id) onMove(id, s);
            }}
          >
            <header className="mx-col__head">
              <h3 id={`mx-col-${s}`} className="mx-col__title"><Icon size={16} aria-hidden="true" />{STATUS_LABEL[s]}</h3>
              <span className="mx-col__count" aria-label={`${items.length} ${items.length === 1 ? 'incident' : 'incidents'}`}>{items.length}</span>
            </header>
            <p className="mx-col__hint">{hint}</p>
            <ul className="mx-col__list" aria-label={`${STATUS_LABEL[s]} incidents`}>
              {items.length === 0 ? <li className="mx-col__empty">No incidents</li> : cards(s)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
