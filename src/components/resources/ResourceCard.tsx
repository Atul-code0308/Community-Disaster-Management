import { Info, MapPin, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui';
import type { ResourceView } from '@/data/resourceTypes';
import { cn } from '@/lib/cn';
import { CATEGORY_LABEL, fmtQty } from '@/lib/resourceCore';
import { CATEGORY_ICON } from './meta';
import { ResourceStatusBadge } from './ResourceStatusBadge';
import { UtilizationBar } from './UtilizationBar';

interface Props { r: ResourceView; onAssign: (r: ResourceView) => void; onManage: (r: ResourceView) => void }

export function ResourceCard({ r, onAssign, onManage }: Props) {
  const Icon = CATEGORY_ICON[r.category];
  const pctLeft = r.quantity ? Math.round((r.remaining / r.quantity) * 100) : 0;
  const canAssign = r.remaining > 0 && r.status !== 'out_of_service';
  return (
    <li className={cn('rcard', `rcard--${r.status}`)} data-resource={r.id} data-status={r.status}>
      <div className="rcard__head">
        <span className="rcard__icon" aria-hidden="true"><Icon size={20} /></span>
        <div className="rcard__title">
          <h3 className="rcard__name">{r.name}</h3>
          <p className="rcard__cat">{CATEGORY_LABEL[r.category]}</p>
        </div>
        <ResourceStatusBadge status={r.status} size="sm" />
      </div>
      <p className="rcard__loc"><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{r.location}</p>
      <dl className="rcard__nums">
        <div><dt>Quantity</dt><dd>{fmtQty(r.quantity, r.unit)}</dd></div>
        <div><dt>Available</dt><dd>{fmtQty(r.available, r.unit)}</dd></div>
        <div><dt>Deployed</dt><dd>{fmtQty(r.deployedTotal, r.unit)}</dd></div>
        <div className="is-key"><dt>Remaining</dt><dd>{fmtQty(r.remaining, r.unit)}</dd></div>
      </dl>
      <UtilizationBar r={r} />
      <p className="rcard__use">Utilization <strong>{Math.round(r.utilization * 100)}%</strong> of available stock</p>
      {r.status === 'low_stock' && (
        <p className="rcard__warn" role="note"><TriangleAlert size={16} aria-hidden="true" /><span><strong>Low stock:</strong> {r.remaining === 0 ? 'none left' : `only ${fmtQty(r.remaining, r.unit)} (${pctLeft}%) left`}. Arrange resupply or release deployed units.</span></p>
      )}
      {r.status === 'deployed' && <p className="rcard__info" role="note"><Info size={16} aria-hidden="true" /><span>Everything available is deployed. Release an assignment to free some.</span></p>}
      {r.note && <p className="rcard__note">{r.note}</p>}
      <div className="rcard__actions">
        <Button variant="primary" size="md" onClick={() => onAssign(r)} disabled={!canAssign} aria-label={`Assign ${r.name} to an incident`}>Assign to incident</Button>
        <Button size="md" onClick={() => onManage(r)} aria-label={`Manage stock for ${r.name}`}>Manage</Button>
      </div>
    </li>
  );
}
