import { File as FileIcon, FileText, Flag, Image as ImageIcon, MapPin, Megaphone, MessageCircle, OctagonAlert, TriangleAlert, UserRound, Users, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui';
import type { AttachmentMeta } from '@/data/alertTypes';
import type { ConversationKind, MessagePriority, SharedLocation } from '@/data/commsTypes';
import { PRIORITY_META } from '@/lib/commsCore';
import { formatCoords } from '@/lib/commsPlaces';
import { formatBytes } from '@/lib/files';

export const PRIORITY_ICON: Record<MessagePriority, LucideIcon> = { normal: MessageCircle, important: Flag, urgent: TriangleAlert, emergency: OctagonAlert };
export const KIND_ICON: Record<ConversationKind, LucideIcon> = { broadcast: Megaphone, team: Users, incident: TriangleAlert, volunteer: UserRound };

/** Priority is always icon + word, so it never relies on colour alone. */
export function PriorityBadge({ priority, size }: { priority: MessagePriority; size?: 'sm' }) {
  const meta = PRIORITY_META[priority]; const Icon = PRIORITY_ICON[priority];
  return <Badge tone={meta.tone} className={size === 'sm' ? 'badge--sm' : undefined}><Icon size={size === 'sm' ? 12 : 14} aria-hidden="true" strokeWidth={2.4} />{meta.label}</Badge>;
}

function iconFor(a: AttachmentMeta): LucideIcon {
  if (a.type.startsWith('image/')) return ImageIcon;
  if (a.type === 'application/pdf' || /\.(pdf|docx?|txt)$/i.test(a.name)) return FileText;
  return FileIcon;
}

export function AttachmentChip({ a, onRemove }: { a: AttachmentMeta; onRemove?: () => void }) {
  const Icon = iconFor(a);
  return (
    <span className="att" title={onRemove ? undefined : 'Demo attachment: the file is not uploaded'}>
      <Icon size={16} aria-hidden="true" />
      <span className="att__name">{a.name}</span>
      <span className="att__size">{formatBytes(a.size)}</span>
      {onRemove && <button type="button" className="icon-btn att__remove" onClick={onRemove} aria-label={`Remove ${a.name}`}>×</button>}
    </span>
  );
}

export function LocationCard({ loc }: { loc: SharedLocation }) {
  return (
    <div className="loc">
      <MapPin size={18} aria-hidden="true" />
      <div className="loc__text">
        <strong>{loc.label}</strong>
        {loc.detail && <span>{loc.detail}</span>}
        <span className="loc__coords">{formatCoords(loc)}</span>
      </div>
      <Link className="btn btn--secondary btn--sm" to={loc.shelterId ? `/live-map?shelter=${encodeURIComponent(loc.shelterId)}` : '/live-map'}>View on map</Link>
    </div>
  );
}
