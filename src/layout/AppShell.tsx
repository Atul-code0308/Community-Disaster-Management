import {incidentDemoMode} from '@/lib/incidentBackend';
import {NotificationProvider} from './NotificationContext';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { EmergencyStatusBar } from '@/components/emergency/EmergencyStatusBar';
import { ConnectivityBanner, ErrorBoundary, LoadingState } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import { CommsStoreProvider } from '@/store/CommsStore';
import { CoordinatorStoreProvider } from '@/store/CoordinatorStore';
import { ResponseStoreProvider } from '@/store/ResponseStore';
import { VolunteerStoreProvider } from '@/store/VolunteerStore';
import { CommunityProvider } from './CommunityContext';
import { EmergencyModeProvider, useEmergencyMode } from './EmergencyModeContext';
import { useAuth } from './AuthContext';
import { membershipKey } from '@/lib/supabaseAuth';
import { Header } from './Header';
import { RoleGuard } from './RoleGuard';
import { RoleProvider } from './RoleContext';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';
import { NAV_ITEMS } from './navigation';

/** Layout route: sidebar (desktop) + header + <Outlet/> + bottom bar (mobile). Emergency mode wraps everything so any page can read it. */
export function AppShell() {
  return <EmergencyModeProvider><RoleProvider><NotificationProvider><ShellInner /></NotificationProvider></RoleProvider></EmergencyModeProvider>;
}

/** Shows the persistent status bar while emergency mode is on. */
function EmergencyBarSlot() {
  const { active,requestExit } = useEmergencyMode();
  if(active&&!incidentDemoMode)return <section className="backend-command-mode" aria-label="Command view"><strong>Command view enabled</strong><span>Priority navigation and enhanced contrast. This is a display setting, not an emergency declaration.</span><button className="btn" onClick={requestExit}>Exit emergency mode</button></section>;
  return active ? <EmergencyStatusBar /> : null;
}

function ShellInner() {
  const { active } = useEmergencyMode();
  const { membership } = useAuth();
  const workspaceKey = membership ? membershipKey(membership) : 'none';
  const { theme, setTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  // Move focus to the page and update the document title on navigation (screen-reader friendly).
  useEffect(() => {
    const item = NAV_ITEMS.find((n) => n.path === pathname);
    document.title = `${active ? 'ACTIVE EMERGENCY · ' : ''}${item?.label ?? (pathname.startsWith('/dashboard/')?'Dashboard':pathname === '/design-system' ? 'Design System' : 'Page not found')} · Community Alert Matrix`;
  }, [pathname, active]);
  // Not on the first load: there the skip link must stay the first thing a keyboard user reaches.
  const shownPath = useRef(pathname);
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <CommunityProvider>
      <ResponseStoreProvider>
      <VolunteerStoreProvider>
      <CoordinatorStoreProvider>
      <CommsStoreProvider>
      <a href="#main" className="skip-link">Skip to main content</a>
      <ConnectivityBanner />
      <div className="shell">
        <Sidebar />
        <div className="shell__main">
          <EmergencyBarSlot />
          <Header theme={theme} setTheme={setTheme} />
          <main id="main" ref={main} tabIndex={-1} className="shell__content"><ErrorBoundary key={workspaceKey} resetKey={`${pathname}:${workspaceKey}`}><Suspense fallback={<LoadingState label="Loading page…" />}><RoleGuard><Outlet /></RoleGuard></Suspense></ErrorBoundary></main>
        </div>
        <MobileNav drawerOpen={drawerOpen} setDrawerOpen={setDrawerOpen} />
      </div>
      </CommsStoreProvider>
      </CoordinatorStoreProvider>
      </VolunteerStoreProvider>
      </ResponseStoreProvider>
    </CommunityProvider>
  );
}
