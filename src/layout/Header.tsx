import {incidentDemoMode} from '@/lib/incidentBackend';
import {BackendCommunity,BackendModuleSearch} from './BackendWorkspaceHeader';
import { EmergencyToggle } from '@/components/emergency/EmergencyToggle';
import { CommunitySelector } from './CommunitySelector';
import { NotificationMenu } from './NotificationMenu';
import { SearchBox } from './SearchBox';
import { UserMenu } from './UserMenu';
import type { ThemeChoice } from '@/hooks/useTheme';

export function Header({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  return (
    <header className="topbar">
      <div className="topbar__community">{incidentDemoMode?<CommunitySelector />:<BackendCommunity/>}</div>
      <div className="topbar__search">{incidentDemoMode?<SearchBox />:<BackendModuleSearch/>}</div>
      <div className="topbar__actions">
        <EmergencyToggle />
        <NotificationMenu />
        <UserMenu theme={theme} setTheme={setTheme} />
      </div>
    </header>
  );
}
