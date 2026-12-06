import { Loader2 } from 'lucide-react';

interface LoadingStateProps { label?: string; /** 'block' fills its container; 'inline' is a small spinner. */ variant?: 'block' | 'inline' }

export function LoadingState({ label = 'Loading…', variant = 'block' }: LoadingStateProps) {
  return (
    <div className={`loading loading--${variant}`} role="status" aria-live="polite">
      <Loader2 className="loading__spinner" size={variant === 'block' ? 28 : 18} aria-hidden="true" />
      <span className={variant === 'inline' ? undefined : 'loading__label'}>{label}</span>
    </div>
  );
}
