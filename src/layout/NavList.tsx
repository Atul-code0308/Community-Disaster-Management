import {incidentDemoMode} from '@/lib/incidentBackend';
import {usePersistentNotifications} from './NotificationContext';
import { NavLink } from 'react-router-dom';
import { useComms } from '@/store/CommsStore';
import { useEmergencyMode } from './EmergencyModeContext';
import { EMERGENCY_LABELS, EMERGENCY_PRIORITY_PATHS, navItemsFor, type NavItem } from './navigation';
import { useRole } from './RoleContext';

/** Shared link list used by the desktop sidebar and the mobile drawer. In emergency mode: priority pages first, the rest under "More tools". */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { unread } = useComms();
  const {data:notifications,messageUnread}=usePersistentNotifications();
  const { active } = useEmergencyMode();
  const { role } = useRole();
  const items = navItemsFor(role);

  const renderItem = ({ label, path, icon: Icon }: NavItem) => (
    <li key={path}>
      <NavLink to={path} end={path === '/'} className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`} onClick={onNavigate}>
        {!incidentDemoMode&&path==='/notifications'&&!!notifications?.unread&&<span className="nav-badge" aria-label={`${notifications.unread} unread notifications`}>{notifications.unread>99?'99+':notifications.unread}</span>}
        <Icon size={20} aria-hidden="true" />
        <span>{active ? EMERGENCY_LABELS[path] ?? label : label}</span>
        {!incidentDemoMode&&path==='/messages'&&messageUnread>0&&<span className="nav-badge" aria-label={`${messageUnread} unread messages`}>{messageUnread>99?'99+':messageUnread}</span>}
        {incidentDemoMode && path === '/messages' && unread.total > 0 && (
          <span className="nav-badge" role="status"><span aria-hidden="true">{unread.total > 99 ? '99+' : unread.total}</span><span className="sr-only">{unread.total} unread message{unread.total === 1 ? '' : 's'}{unread.emergencyCount > 0 ? `, ${unread.emergencyCount} emergency` : ''}</span></span>
        )}
      </NavLink>
    </li>
  );

  if (!active) {
    return <nav aria-label="Main"><ul className="nav-list">{items.map(renderItem)}</ul></nav>;
  }
  const priority = EMERGENCY_PRIORITY_PATHS.map((p) => items.find((n) => n.path === p)).filter((n): n is NavItem => !!n);
  const rest = items.filter((n) => !EMERGENCY_PRIORITY_PATHS.includes(n.path));
  return (
    <nav aria-label="Main">
      <ul className="nav-list">{priority.map(renderItem)}</ul>
      <p className="nav-group" id="nav-more-tools">More tools</p>
      <ul className="nav-list nav-list--more" aria-labelledby="nav-more-tools">{rest.map(renderItem)}</ul>
    </nav>
  );
}
