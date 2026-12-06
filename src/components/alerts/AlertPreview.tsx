import { Clock, MapPin, Paperclip, ShieldAlert, Timer } from 'lucide-react';
import { HAZARD_META } from '@/components/dashboard/meta';
import type { AlertSeverity, AlertSource, AttachmentMeta } from '@/data/alertTypes';
import type { HazardCategory } from '@/data/dashboardTypes';
import { SOURCE_META } from '@/lib/alerts';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/files';
import { SeverityBadge, SourceBadge } from './badges';

export interface AlertViewModel {
  title: string; category: HazardCategory; severity: AlertSeverity; source: AlertSource; location: string; description: string;
  residentInstructions?: string; evacuationInstructions?: string; expiresAt?: Date; issuedAt?: Date; id?: string; attachments: AttachmentMeta[];
}

/** Full-detail rendering of an alert. Used for the pre-publish preview and the detail dialog, so they always match. */
export function AlertPreview({ alert: a }: { alert: AlertViewModel }) {
  const hazard = HAZARD_META[a.category]; const HazardIcon = hazard.icon;
  const src = SOURCE_META[a.source];
  return (
    <article className={cn('alert-preview', `alert-preview--${a.source}`, `alert-card--${a.severity}`)} aria-label={`${src.label}: ${a.title}`}>
      <div className={cn('alert-preview__origin', `alert-preview__origin--${a.source}`)}>
        <SourceBadge source={a.source} />
        <p>{src.note}</p>
      </div>
      <div className="alert-preview__body">
        <div className="alert-card__top">
          <SeverityBadge severity={a.severity} />
          <span className="chip"><HazardIcon size={14} aria-hidden="true" />{hazard.label}</span>
        </div>
        <h3 className="alert-preview__title">{a.title}</h3>
        <p className="meta-row">
          <span><MapPin size={14} aria-hidden="true" /><span className="sr-only">Affected area: </span>{a.location}</span>
          <span><Clock size={14} aria-hidden="true" />{a.issuedAt ? `Issued ${a.issuedAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'Issued when published'}</span>
          <span><Timer size={14} aria-hidden="true" />{a.expiresAt ? `Expires ${a.expiresAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'No expiry set'}</span>
          {a.id && <span className="alert-card__id">{a.id}</span>}
        </p>
        <section><h4>What is happening</h4><p className="pre-line">{a.description}</p></section>
        {a.residentInstructions && <section><h4>What residents should do</h4><p className="pre-line">{a.residentInstructions}</p></section>}
        {a.evacuationInstructions && <section className="alert-preview__evac"><h4><ShieldAlert size={16} aria-hidden="true" /> Evacuation instructions</h4><p className="pre-line">{a.evacuationInstructions}</p></section>}
        {a.attachments.length > 0 && (
          <section><h4>Attachments</h4>
            <ul className="file-list">{a.attachments.map((f) => <li key={f.name + f.size} className="file-list__item"><Paperclip size={14} aria-hidden="true" /><span className="file-list__name">{f.name}</span><span className="file-list__size">{formatBytes(f.size)}</span></li>)}</ul>
          </section>
        )}
      </div>
    </article>
  );
}
