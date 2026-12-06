import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { Field, describedBy, useFieldIds } from './Field';

export interface SelectOption { value: string; label: string; disabled?: boolean }
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string; hint?: string; error?: string; options: SelectOption[]; placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, hint, error, options, placeholder, id, required, className, ...rest }, ref) {
  const f = useFieldIds(id);
  return (
    <Field {...f} label={label} hint={hint} error={error} required={required}>
      <div className="select-wrap">
        <select ref={ref} id={f.id} required={required} className={`control control--select ${className ?? ''}`} aria-invalid={!!error || undefined} aria-describedby={describedBy(f, hint, error)} {...rest}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
        </select>
        <ChevronDown className="select-wrap__icon" size={18} aria-hidden="true" />
      </div>
    </Field>
  );
});
