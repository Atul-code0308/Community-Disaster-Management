import { Siren } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useEmergencyMode } from '@/layout/EmergencyModeContext';

/** Header switch. Turning ON is one tap (speed matters); turning OFF asks for confirmation. */
export function EmergencyToggle() {
  const { active, toggle } = useEmergencyMode();
  return (
    <button type="button" role="switch" aria-checked={active} aria-label="Emergency mode" className={cn('em-toggle', active && 'is-on')} onClick={toggle}
      title={active ? 'Emergency mode is on. Select to exit.' : 'Show critical information first'}>
      <Siren size={20} aria-hidden="true" />
      <span className="em-toggle__label" aria-hidden="true">Emergency mode</span>
      <span className="em-toggle__state" aria-hidden="true">{active ? 'ON' : 'OFF'}</span>
    </button>
  );
}
