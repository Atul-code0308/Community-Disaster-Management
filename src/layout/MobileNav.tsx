import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Brand } from './Brand';
import { NavList } from './NavList';
import { BOTTOM_NAV_PATHS, navItemsFor } from './navigation';
import { useRole } from './RoleContext';

/** Bottom tab bar (<1024px) with a "More" button that opens the full navigation drawer. */
export function MobileNav({ drawerOpen, setDrawerOpen }: { drawerOpen: boolean; setDrawerOpen: (v: boolean) => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const { role } = useRole();
  const pinned = navItemsFor(role).filter((n) => BOTTOM_NAV_PATHS.includes(n.path));

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (drawerOpen && !d.open) d.showModal();
    if (!drawerOpen && d.open) d.close();
  }, [drawerOpen]);

  useEffect(() => { setDrawerOpen(false); }, [pathname, setDrawerOpen]);

  return (
    <>
      <nav className="bottom-nav" aria-label="Quick navigation">
        <ul>
          {pinned.map(({ label, path, icon: Icon }) => (
            <li key={path}>
              <NavLink to={path} end={path === '/'} className={({ isActive }) => `bottom-nav__link${isActive ? ' is-active' : ''}`}>
                <Icon size={22} aria-hidden="true" /><span>{label}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <button type="button" className="bottom-nav__link" onClick={() => setDrawerOpen(true)} aria-haspopup="dialog" aria-expanded={drawerOpen}>
              <Menu size={22} aria-hidden="true" /><span>More</span>
            </button>
          </li>
        </ul>
      </nav>
      <dialog ref={dlg} className="drawer" aria-label="Main navigation" onClose={() => setDrawerOpen(false)} onClick={(e) => { if (e.target === dlg.current) setDrawerOpen(false); }}>
        {drawerOpen && (
          <div className="drawer__panel">
            <div className="drawer__head">
              <Brand onNavigate={() => setDrawerOpen(false)} />
              <button type="button" className="icon-btn icon-btn--on-dark" onClick={() => setDrawerOpen(false)} aria-label="Close navigation"><X size={22} aria-hidden="true" /></button>
            </div>
            <div className="sidebar__scroll"><NavList onNavigate={() => setDrawerOpen(false)} /></div>
            <div className="sidebar__foot"><Link to="/design-system" className="sidebar__link" onClick={() => setDrawerOpen(false)}>Design system</Link></div>
          </div>
        )}
      </dialog>
    </>
  );
}
