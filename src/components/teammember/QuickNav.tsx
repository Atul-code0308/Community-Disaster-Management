import { BellRing, ClipboardList, MessageSquare, Siren, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui';
import { goToPanel } from '@/components/dashboard/PanelState';

interface Props { incidents: number; requests: number; alerts: number; unread: number; disabled?: boolean; onEscalate: () => void }
const Count = ({ n }: { n: number }) => (n > 0 ? <span className="qa__count" aria-hidden="true">{n}</span> : null);

/** One tap to each part of the page; the last button is the way up to the coordinator. */
export function QuickNav({ incidents, requests, alerts, unread, disabled, onEscalate }: Props) {
  return (
    <nav className="qa" aria-label="Jump to">
      <Button className="qa__btn" onClick={() => goToPanel('tm-incidents')} disabled={disabled} leadingIcon={<TriangleAlert size={18} aria-hidden="true" />} aria-label={`My incidents. ${incidents} assigned`}>My incidents<Count n={incidents} /></Button>
      <Button className="qa__btn" onClick={() => goToPanel('tm-requests')} disabled={disabled} leadingIcon={<ClipboardList size={18} aria-hidden="true" />} aria-label={`My help requests. ${requests} assigned`}>Help requests<Count n={requests} /></Button>
      <Button className="qa__btn" onClick={() => goToPanel('tm-alerts')} disabled={disabled} leadingIcon={<BellRing size={18} aria-hidden="true" />} aria-label={`Alerts for me. ${alerts} relevant`}>Alerts<Count n={alerts} /></Button>
      <Button className="qa__btn" onClick={() => goToPanel('tm-chat')} disabled={disabled} leadingIcon={<MessageSquare size={18} aria-hidden="true" />} aria-label={unread ? `Team chat. ${unread} unread` : 'Team chat'}>Team chat<Count n={unread} /></Button>
      <Button className="qa__btn" variant="primary" onClick={onEscalate} disabled={disabled} leadingIcon={<Siren size={18} aria-hidden="true" />}>Escalate to coordinator</Button>
    </nav>
  );
}
