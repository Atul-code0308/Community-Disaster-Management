import { Clock, MapPin, Radio, RefreshCw, Siren } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useEmergencyMode } from '@/layout/EmergencyModeContext';
import { cn } from '@/lib/cn';
import { MODE_META } from '@/lib/dashboard';
import { STATUS_META } from '@/lib/status';
import { clockTime, relativeTime } from '@/lib/time';
import type { EmergencyMode } from '@/data/dashboardTypes';

interface StatusHeaderProps {
  mode: EmergencyMode;
  situation: string;
  communityName: string;
  region: string;
  lastUpdated: Date;
  now: number;
  refreshing: boolean;
  onRefresh: () => void;
}

/** "COMMUNITY STATUS" hero: the answer to "how bad is it right now?" in one glance. */
export function StatusHeader({ mode, situation, communityName, region, lastUpdated, now, refreshing, onRefresh }: StatusHeaderProps) {
  const meta = MODE_META[mode];
  const { active, enable } = useEmergencyMode();
  // The pill shows the state of the interface's emergency mode; a community in emergency/elevated posture is offered the switch.
  const modeState = active ? 'ON' : mode === 'elevated' ? 'STANDBY' : 'OFF';
  const { icon: Icon } = STATUS_META[meta.status];
  return (
    <section className={cn('status-hero', `status-hero--${meta.status}`)} aria-labelledby="community-status-heading">
      <div className="status-hero__main">
        <p className="status-hero__eyebrow" id="community-status-heading">Community status</p>
        <p className="status-hero__status">
          <Icon size={36} aria-hidden="true" strokeWidth={2.4} />
          <span>{meta.headline}</span>
          {mode === 'emergency' && <span className="pulse-dot" aria-hidden="true" />}
        </p>
        <p className="status-hero__situation">{situation}</p>
      </div>

      <dl className="status-hero__meta">
        <div>
          <dt><MapPin size={16} aria-hidden="true" /> Community</dt>
          <dd>{communityName}<span className="status-hero__sub"> · {region}</span></dd>
        </div>
        <div>
          <dt><Clock size={16} aria-hidden="true" /> Last updated</dt>
          <dd>
            <time dateTime={lastUpdated.toISOString()}>{clockTime(lastUpdated, true)}</time>
            <span className="status-hero__sub"> · {relativeTime(lastUpdated, now)}</span>
          </dd>
        </div>
        <div>
          <dt><Radio size={16} aria-hidden="true" /> {meta.modeLabel}</dt>
          <dd><span className={cn('mode-pill', `mode-pill--${meta.status}`)}>{modeState}</span></dd>
        </div>
      </dl>

      <div className="status-hero__tools">
        {mode !== 'normal' && !active && (
          <Button size="sm" variant={mode === 'emergency' ? 'danger' : 'secondary'} onClick={enable} leadingIcon={<Siren size={16} aria-hidden="true" />}>Switch to emergency mode</Button>
        )}
        <Badge tone="info" title="All data on this page is simulated">DEMO DATA</Badge>
        <Button size="sm" variant="secondary" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing}
          leadingIcon={<RefreshCw size={16} aria-hidden="true" className={refreshing ? 'spin' : undefined} />}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>
    </section>
  );
}
