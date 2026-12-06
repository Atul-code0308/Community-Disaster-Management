import { BellRing, ChartColumn, Grid3x3, House, HeartHandshake, LayoutDashboard, LifeBuoy, Map, MessageSquare, Package, Settings, TriangleAlert, UserRound, type LucideIcon } from 'lucide-react';

import type { Role } from '@/lib/roles';

export interface NavItem {
  label: string; path: string; icon: LucideIcon; /** Short label for tight spaces (bottom bar). */ short?: string;
  /** Roles that may open this page. Omitted = every role. Enforced for the menu AND for the route (see RoleGuard in AppShell). */
  roles?: Role[];
}
const COORDINATOR_ONLY: Role[] = ['coordinator'];
const LEGACY_OPERATIONAL: Role[] = ['coordinator','team_member'];

/** Single source of truth for navigation AND routes (see src/App.tsx). Add a page here + in pages/. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Live Map', path: '/live-map', icon: Map },
  { label: 'Alerts', path: '/alerts', icon: BellRing },
  { label: 'Report Incident', path: '/report-incident', icon: TriangleAlert },
  { label: 'Request Help', path: '/request-help', icon: LifeBuoy, roles: LEGACY_OPERATIONAL },
  { label: 'Assignments', path: '/assignments', icon: HeartHandshake, roles: ['coordinator','rescue_team','volunteer','team_member'] },
  { label: 'Response Matrix', path: '/response-matrix', icon: Grid3x3, roles: COORDINATOR_ONLY },
  { label: 'Resources', path: '/resources', icon: Package, roles: ['coordinator','resource_provider'] },
  { label: 'Volunteers', path: '/volunteers', icon: HeartHandshake, roles: COORDINATOR_ONLY },
  { label: 'Shelters', path: '/shelters', icon: House, roles: ['coordinator','shelter_manager'] },
  { label: 'Messages', path: '/messages', icon: MessageSquare },
  { label: 'Analytics', path: '/analytics', icon: ChartColumn, roles: COORDINATOR_ONLY },
  { label: 'Notifications', path: '/notifications', icon: BellRing },
  { label: 'Account', path: '/account', icon: UserRound },
  { label: 'Settings', path: '/settings', icon: Settings, roles: LEGACY_OPERATIONAL },
];

/** Items pinned to the mobile bottom bar; everything else is in the "More" drawer. */
export const BOTTOM_NAV_PATHS = ['/', '/live-map', '/alerts', '/request-help'];

/**
 * Emergency mode navigation: these pages first, in priority order (alerts, people needing help, map, teams, shelters, resources, communications);
 * every other page moves under "More tools". All routes stay available in both modes.
 */
export const EMERGENCY_PRIORITY_PATHS = ['/', '/alerts', '/response-matrix', '/request-help', '/live-map', '/volunteers', '/shelters', '/resources', '/messages'];
export const EMERGENCY_LABELS: Record<string, string> = { '/': 'Emergency overview' };

export const isAllowed = (item: NavItem | undefined, role: Role) => !item?.roles || item.roles.includes(role);
/** The pages a role can open: what the sidebar, the bottom bar and the route guard all use. */
export const navItemsFor = (role: Role) => NAV_ITEMS.filter((n) => isAllowed(n, role));
