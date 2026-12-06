import { ClipboardList, Megaphone, ShieldCheck, Siren, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';
import { goToPanel } from './PanelState';

interface Props {
  unassignedRequests: number;
  pendingVerifications: number;
  /** Open incidents with no team yet. */
  incidentsWithoutTeam: number;
  onCreateAlert: () => void;
  onAssign: () => void;
  disabled?: boolean;
}

const Count = ({ n }: { n: number }) => (n > 0 ? <span className="qa__count" aria-hidden="true">{n}</span> : null);

/** The five things a coordinator does most, one tap away. Counts show how much is waiting. */
export function QuickActions({ unassignedRequests, pendingVerifications, incidentsWithoutTeam, onCreateAlert, onAssign, disabled }: Props) {
  return (
    <nav className="qa" aria-label="Quick actions">
      <Link to="/report-incident" className="btn btn--secondary btn--md qa__btn"><TriangleAlert size={18} aria-hidden="true" />Report incident</Link>
      <Button className="qa__btn" onClick={onCreateAlert} disabled={disabled} leadingIcon={<Megaphone size={18} aria-hidden="true" />}>Create alert</Button>
      <Button className="qa__btn" onClick={onAssign} disabled={disabled} leadingIcon={<Siren size={18} aria-hidden="true" />}
        aria-label={incidentsWithoutTeam ? `Assign a team to an incident. ${incidentsWithoutTeam} incidents have no team` : 'Assign a team to an incident'}>
        Assign team<Count n={incidentsWithoutTeam} />
      </Button>
      <Button className="qa__btn" onClick={() => goToPanel('panel-requests')} disabled={disabled} leadingIcon={<ClipboardList size={18} aria-hidden="true" />}
        aria-label={unassignedRequests ? `Review help requests. ${unassignedRequests} have no team` : 'Review help requests'}>
        Review requests<Count n={unassignedRequests} />
      </Button>
      <Button className="qa__btn" onClick={() => goToPanel('panel-verification')} disabled={disabled} leadingIcon={<ShieldCheck size={18} aria-hidden="true" />}
        aria-label={pendingVerifications ? `Verify accounts. ${pendingVerifications} waiting` : 'Verify accounts'}>
        Verify accounts<Count n={pendingVerifications} />
      </Button>
    </nav>
  );
}
