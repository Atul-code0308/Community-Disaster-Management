import { ChevronDown, CircleUserRound, LogOut, Monitor, Moon, Settings, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Dropdown, DropdownItem, DropdownLabel } from '@/components/ui';
import type { ThemeChoice } from '@/hooks/useTheme';
import { useAuth } from './AuthContext';
import { usePerson } from '@/hooks/usePerson';

export function Avatar({ initials }: { initials?: string }) {
  const person = usePerson();
  return <span className="avatar" aria-hidden="true">{initials ?? person.initials}</span>;
}

export function UserSummary() {
  const person = usePerson();
  return (
    <div className="user-summary">
      <Avatar />
      <div><p className="user-summary__name">{person.name}</p><p className="user-summary__role">{person.roleLabel}</p></div>
    </div>
  );
}

export function UserMenu({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const nav = useNavigate();
  const { signOut } = useAuth();
  const person = usePerson();
  return (
    <Dropdown
      label={`Account menu for ${person.name}`}
      triggerClassName="user-btn"
      trigger={<><Avatar /><span className="user-btn__name">{person.name.split(' ')[0]}</span><ChevronDown size={16} aria-hidden="true" /></>}
    >
      <div className="dropdown__head">
        <p className="user-summary__name">{person.name}</p>
        <p className="dropdown__meta">{person.roleLabel}</p>
      </div>
      <DropdownItem icon={<CircleUserRound size={18} aria-hidden="true" />} onClick={() => nav('/account')}>Account and profile</DropdownItem>
      <DropdownItem icon={<Settings size={18} aria-hidden="true" />} onClick={() => nav('/settings')}>Settings</DropdownItem>
      <DropdownLabel>Appearance</DropdownLabel>
      <DropdownItem selected={theme === 'light'} icon={<Sun size={18} aria-hidden="true" />} onClick={() => setTheme('light')}>Light</DropdownItem>
      <DropdownItem selected={theme === 'dark'} icon={<Moon size={18} aria-hidden="true" />} onClick={() => setTheme('dark')}>Dark</DropdownItem>
      <DropdownItem selected={theme === 'system'} icon={<Monitor size={18} aria-hidden="true" />} onClick={() => setTheme('system')}>Match system</DropdownItem>
      <div className="dropdown__sep" />
      <DropdownItem danger icon={<LogOut size={18} aria-hidden="true" />} onClick={() => { void signOut(); }}>Sign out</DropdownItem>
    </Dropdown>
  );
}
