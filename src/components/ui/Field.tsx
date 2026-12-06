import { useId, type ReactNode } from 'react';

/** Shared label / hint / error wrapper for form controls. Returns ids to wire up aria attributes. */
export function useFieldIds(id?: string) {
  const auto = useId();
  const base = id ?? auto;
  return { id: base, hintId: `${base}-hint`, errorId: `${base}-error` };
}

interface FieldProps {
  id: string; hintId: string; errorId: string;
  label: string; hint?: string; error?: string; required?: boolean; children: ReactNode;
}

export function Field({ id, hintId, errorId, label, hint, error, required, children }: FieldProps) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {required && <span className="field__req" aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && !error && <p id={hintId} className="field__hint">{hint}</p>}
      {error && <p id={errorId} className="field__error" role="alert">{error}</p>}
    </div>
  );
}

export function describedBy(f: { hintId: string; errorId: string }, hint?: string, error?: string) {
  return error ? f.errorId : hint ? f.hintId : undefined;
}
