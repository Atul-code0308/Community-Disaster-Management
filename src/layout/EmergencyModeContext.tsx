import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Modal } from '@/components/ui';

/**
 * Global emergency mode. When ON: <html data-emergency="on"> (high-contrast, larger type, no pulsing animation — see styles/emergency.css),
 * a status bar is shown on every page (components/emergency/EmergencyStatusBar), the navigation is re-ordered by priority and the
 * Dashboard route shows the Emergency overview. Turning it OFF restores the normal interface; nothing is lost because both views read the same data.
 * It only changes how information is shown. It does not send alerts or contact anyone.
 */
const KEY = 'cdarm-emergency-mode';

interface Ctx {
  active: boolean;
  enable: () => void;
  /** Leaves emergency mode immediately (used by the confirmation dialog). */
  disable: () => void;
  /** Asks for confirmation before leaving, so it cannot be switched off by accident in the middle of an incident. */
  requestExit: () => void;
  toggle: () => void;
}
const EmergencyCtx = createContext<Ctx | null>(null);

function read(): boolean {
  try { return localStorage.getItem(KEY) === 'on'; } catch { return false; }
}

export function EmergencyModeProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<boolean>(read);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (active) root.dataset.emergency = 'on'; else root.removeAttribute('data-emergency');
    try { if (active) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch { /* storage unavailable: the mode still applies for this session */ }
    return () => { root.removeAttribute('data-emergency'); };
  }, [active]);

  const enable = useCallback(() => setActive(true), []);
  const disable = useCallback(() => { setActive(false); setConfirming(false); }, []);
  const requestExit = useCallback(() => setConfirming(true), []);
  const toggle = useCallback(() => { if (active) setConfirming(true); else setActive(true); }, [active]);
  const value = useMemo<Ctx>(() => ({ active, enable, disable, requestExit, toggle }), [active, enable, disable, requestExit, toggle]);

  return (
    <EmergencyCtx.Provider value={value}>
      {children}
      <Modal open={confirming} onClose={() => setConfirming(false)} size="sm" title="Exit emergency mode?"
        description="The normal interface comes back. Alerts, incidents, shelters and messages are not changed, and you can switch emergency mode on again at any time."
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>Stay in emergency mode</Button>
            <Button variant="primary" onClick={disable}>Exit emergency mode</Button>
          </>
        )}>
        <p>Only exit when the situation no longer needs the simplified, priority-first view.</p>
      </Modal>
    </EmergencyCtx.Provider>
  );
}

export function useEmergencyMode() {
  const ctx = useContext(EmergencyCtx);
  if (!ctx) throw new Error('useEmergencyMode must be used inside <EmergencyModeProvider>');
  return ctx;
}
