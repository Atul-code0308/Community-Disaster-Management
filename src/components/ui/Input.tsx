import { forwardRef, type InputHTMLAttributes } from 'react';
import { Field, describedBy, useFieldIds } from './Field';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string; hint?: string; error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, id, required, className, ...rest }, ref) {
  const f = useFieldIds(id);
  return (
    <Field {...f} label={label} hint={hint} error={error} required={required}>
      <input ref={ref} id={f.id} required={required} className={`control ${className ?? ''}`} aria-invalid={!!error || undefined} aria-describedby={describedBy(f, hint, error)} {...rest} />
    </Field>
  );
});
