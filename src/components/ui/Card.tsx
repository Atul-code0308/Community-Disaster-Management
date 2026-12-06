import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Remove body padding (for tables, lists, maps). */
  flush?: boolean;
  as?: 'section' | 'div' | 'article';
}

export function Card({ title, description, actions, flush, as = 'section', className, children, ...rest }: CardProps) {
  const Tag = as as 'section'; // section | div | article all take the same props
  return (
    <Tag className={cn('card', className)} {...rest}>
      {(title || actions) && (
        <header className="card__header">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {description && <p className="card__desc">{description}</p>}
          </div>
          {actions && <div className="card__actions">{actions}</div>}
        </header>
      )}
      <div className={cn('card__body', flush && 'card__body--flush')}>{children}</div>
    </Tag>
  );
}
