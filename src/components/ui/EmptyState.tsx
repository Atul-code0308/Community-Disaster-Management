import type { ReactNode } from 'react';

interface EmptyStateProps { icon?: ReactNode; title: string; description?: string; action?: ReactNode; /** Heading level: 3 inside a card (default), 2 when it fills a page on its own. */ level?: 2 | 3 }

export function EmptyState({ icon, title, description, action, level = 3 }: EmptyStateProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="empty-state">
      {icon && <span className="empty-state__icon" aria-hidden="true">{icon}</span>}
      <Heading>{title}</Heading>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
