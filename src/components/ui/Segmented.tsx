import { useId } from 'react';

export interface SegmentedOption<T extends string> { value: T; label: string }
interface SegmentedProps<T extends string> { label: string; value: T; options: SegmentedOption<T>[]; onChange: (v: T) => void }

/** Single-choice button group built on native radio inputs (arrow keys, screen readers and forms work out of the box). */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className="segmented">
      <legend className="field__label">{label}</legend>
      <div className="segmented__group">
        {options.map((o) => (
          <label key={o.value} className="segmented__opt">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
