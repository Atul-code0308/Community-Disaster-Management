import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { Field, describedBy, useFieldIds } from './Field';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string; hint?: string; error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, hint, error, id, required, rows = 4, className, ...rest }, ref) {
  const f = useFieldIds(id);
  return (
    <Field {...f} label={label} hint={hint} error={error} required={required}>
      <textarea ref={ref} id={f.id} rows={rows} required={required} className={`control control--area ${className ?? ''}`} aria-invalid={!!error || undefined} aria-describedby={describedBy(f, hint, error)} {...rest} />
    </Field>
  );
});
