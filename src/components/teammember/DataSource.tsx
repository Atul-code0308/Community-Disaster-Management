import { Badge, EmergencyBanner } from '@/components/ui';
import { DATA_SOURCE, DATA_SOURCE_LABEL } from '@/lib/dataSource';

/** Small badge that says whether what is on screen is simulated or live. Always icon-free text, never colour alone. */
export function SourceTag({ className }: { className?: string }) {
  return (
    <Badge tone={DATA_SOURCE === 'live' ? 'safe' : 'info'} className={className}
      title={DATA_SOURCE === 'live' ? 'Live operational data' : 'Simulated data. Nobody is dispatched or contacted.'}>{DATA_SOURCE_LABEL[DATA_SOURCE]}</Badge>
  );
}

/** Banner at the top of the dashboard. Demo = information (blue, dashed panels below); live = a calm confirmation. */
export function DataBanner() {
  if (DATA_SOURCE === 'live') {
    return <EmergencyBanner status="safe" title="Live operational data">What you see and post here is shared with the coordinator in real time.</EmergencyBanner>;
  }
  return (
    <EmergencyBanner status="info" title="Demo data">
      Everything on this dashboard is simulated: the incidents, requests, alerts and chat are made up, and updates you post stay in this browser tab only.
      No real responder is dispatched or contacted. Do not use it for real decisions.
    </EmergencyBanner>
  );
}
