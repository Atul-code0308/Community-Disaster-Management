import { OctagonAlert } from 'lucide-react';
import { Button } from '@/components/ui';
import { useDashboard } from '@/hooks/useDashboard';
import { useEmergencyMode } from '@/layout/EmergencyModeContext';
import { useCommunity } from '@/layout/CommunityContext';
import { MODE_META } from '@/lib/dashboard';

/**
 * Persistent status banner shown on every page while emergency mode is on. Static by design: no flashing or pulsing.
 * The four numbers are the same derived stats the Dashboard shows, so they cannot disagree with it.
 */
export function EmergencyStatusBar() {
  const { community } = useCommunity();
  const { requestExit } = useEmergencyMode();
  const { data, stats } = useDashboard(community.id);
  const declared = data.mode === 'emergency';
  const items = [
    { label: 'Critical alerts', value: stats.criticalAlerts },
    { label: 'Critical incidents', value: stats.criticalIncidents, note: stats.criticalAwaiting > 0 ? `${stats.criticalAwaiting} need a team` : undefined },
    { label: 'People needing help', value: stats.people, note: stats.urgentRequests > 0 ? `${stats.urgentRequests} urgent requests` : undefined },
    { label: 'Shelter spaces free', value: stats.spaces },
  ];
  return (
    <section className="em-bar" aria-labelledby="em-bar-status">
      <div className="em-bar__main">
        <p className="em-bar__eyebrow">Community status</p>
        <p className="em-bar__status" id="em-bar-status"><OctagonAlert size={30} strokeWidth={2.4} aria-hidden="true" /><span>ACTIVE EMERGENCY</span></p>
        <p className="em-bar__where">
          {community.name} · {community.region}
          {!declared && <span className="em-bar__manual"> · Emergency mode turned on manually (community status: {MODE_META[data.mode].headline})</span>}
        </p>
      </div>
      <ul className="em-bar__stats" aria-label="Situation at a glance">
        {items.map((i) => (
          <li key={i.label}><strong>{i.value.toLocaleString('en-US')}</strong><span>{i.label}</span>{i.note && <small>{i.note}</small>}</li>
        ))}
      </ul>
      <div className="em-bar__action"><Button variant="secondary" onClick={requestExit}>Exit emergency mode</Button></div>
    </section>
  );
}
