import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface PageContainerProps {
  title: string;
  description?: string;
  /** Buttons shown at the right of the page title. */
  actions?: ReactNode;
  /** 'wide' removes the max-width (maps, matrices). */
  width?: 'default' | 'wide';
  children: ReactNode;
}

/** Standard page wrapper: title, description, actions, consistent spacing. Every page should use it. */
export function PageContainer({ title, description, actions, width = 'default', children }: PageContainerProps) {
  return (
    <div className={cn('page', width === 'wide' && 'page--wide')}>
      <div className="page__header">
        <div>
          <h1 className="page__title">{title}</h1>
          {description && <p className="page__desc">{description}</p>}
        </div>
        {actions && <div className="page__actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
