import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabItem { id: string; label: string; content: ReactNode; count?: number }
interface TabsProps { tabs: TabItem[]; defaultTab?: string; onChange?: (id: string) => void; label?: string }

export function Tabs({ tabs, defaultTab, onChange, label = 'Sections' }: TabsProps) {
  const [active, setActive] = useState(defaultTab ?? tabs[0]?.id);
  const uid = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const select = (id: string) => { setActive(id); onChange?.(id); refs.current[id]?.focus(); };
  const onKey = (e: KeyboardEvent, i: number) => {
    const last = tabs.length - 1;
    const next = e.key === 'ArrowRight' ? (i === last ? 0 : i + 1) : e.key === 'ArrowLeft' ? (i === 0 ? last : i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
    if (next >= 0) { e.preventDefault(); select(tabs[next].id); }
  };

  return (
    <div className="tabs">
      <div className="tabs__list" role="tablist" aria-label={label}>
        {tabs.map((t, i) => (
          <button
            key={t.id} ref={(el) => { refs.current[t.id] = el; }}
            role="tab" id={`${uid}-tab-${t.id}`} aria-controls={`${uid}-panel-${t.id}`}
            aria-selected={active === t.id} tabIndex={active === t.id ? 0 : -1}
            className={cn('tabs__tab', active === t.id && 'is-active')}
            onClick={() => select(t.id)} onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
            {t.count !== undefined && <span className="tabs__count">{t.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${uid}-panel-${t.id}`} aria-labelledby={`${uid}-tab-${t.id}`} hidden={active !== t.id} className="tabs__panel" tabIndex={0}>
          {active === t.id && t.content}
        </div>
      ))}
    </div>
  );
}
