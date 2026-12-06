import { Link } from 'react-router-dom';
import { Brand } from './Brand';
import { NavList } from './NavList';
import { UserSummary } from './UserMenu';

/** Desktop sidebar (≥1024px). Hidden on smaller screens via CSS; see MobileNav. */
export function Sidebar() {
  return (
    <aside className="sidebar">
      <Brand />
      <div className="sidebar__scroll"><NavList /></div>
      <div className="sidebar__foot"><UserSummary /><Link to="/design-system" className="sidebar__link">Design system</Link></div>
    </aside>
  );
}
