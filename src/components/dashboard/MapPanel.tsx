import { Card } from '@/components/ui';
import { EmergencyMap } from '@/components/emergency/EmergencyMap';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

interface Props { openIncidents: number; openShelters: number; loading?: boolean }

/** Regional overview: the same map, markers and shelter numbers as the Live Map, with the filters that matter most. */
export function MapPanel({ openIncidents, openShelters, loading }: Props) {
  return (
    <Card title="Regional incident map" actions={<ViewAll to="/live-map" label="Open the full Live Map">Live Map</ViewAll>}
      description={loading ? undefined : `${openIncidents} open ${openIncidents === 1 ? 'incident' : 'incidents'} · ${openShelters} open ${openShelters === 1 ? 'shelter' : 'shelters'} · demo map`}>
      <PanelBody loading={loading} rows={3} tall label="Loading map…"><EmergencyMap /></PanelBody>
    </Card>
  );
}
