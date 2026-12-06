import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const CloseCtx = createContext<() => void>(() => {});

interface DropdownProps {
  /** Contents of the trigger button. */
  trigger: ReactNode;
  /** Accessible name for the trigger button. */
  label: string;
  children: ReactNode;
  align?: 'start' | 'end';
  /** 'menu' = list of actions; 'popover' = arbitrary content (notifications, selectors). */
  kind?: 'menu' | 'popover';
  triggerClassName?: string;
  panelClassName?: string;
}

/** Click-to-open popover with outside-click, Esc, and focus return. Use DropdownItem for menu actions. */
export function Dropdown({ trigger, label, children, align = 'end', kind = 'menu', triggerClassName, panelClassName }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = useCallback(() => { setOpen(false); btn.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);

  useEffect(() => {
    if (open && kind === 'menu') wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, kind]);

  const onMenuKey = (e: ReactKeyboardEvent) => {
    if (kind !== 'menu') return;
    const items = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  };

  return (
    <div className="dropdown" ref={wrap}>
      <button ref={btn} type="button" className={triggerClassName} aria-label={label} aria-haspopup={kind === 'menu' ? 'menu' : 'dialog'} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open && (
        <CloseCtx.Provider value={close}>
          <div id={panelId} role={kind === 'menu' ? 'menu' : 'dialog'} aria-label={label} className={cn('dropdown__panel', `dropdown__panel--${align}`, panelClassName)} onKeyDown={onMenuKey}>
            {children}
          </div>
        </CloseCtx.Provider>
      )}
    </div>
  );
}

/** Lets content inside a popover (e.g. a link) close it. */
export const useDropdownClose = () => useContext(CloseCtx);

interface DropdownItemProps extends ButtonHTMLAttributes<HTMLButtonElement> { icon?: ReactNode; selected?: boolean; danger?: boolean }

export function DropdownItem({ icon, selected, danger, children, onClick, className, ...rest }: DropdownItemProps) {
  const close = useContext(CloseCtx);
  return (
    <button type="button" role="menuitem" className={cn('dropdown__item', selected && 'is-selected', danger && 'is-danger', className)} onClick={(e) => { onClick?.(e); close(); }} {...rest}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function DropdownLabel({ children }: { children: ReactNode }) {
  return <p className="dropdown__label">{children}</p>;
}
