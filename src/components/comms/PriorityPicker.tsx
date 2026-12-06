import { MESSAGE_PRIORITIES, type MessagePriority } from '@/data/commsTypes';
import { PRIORITY_META } from '@/lib/commsCore';
import { PRIORITY_ICON } from './parts';

/** Four radio options styled as a segmented control. Native radios, so arrow keys and screen readers work out of the box. */
export function PriorityPicker({ value, onChange, name, legend = 'Message priority' }: { value: MessagePriority; onChange: (p: MessagePriority) => void; name: string; legend?: string }) {
  return (
    <fieldset className="prio">
      <legend className="sr-only">{legend}</legend>
      {MESSAGE_PRIORITIES.map((p) => {
        const Icon = PRIORITY_ICON[p];
        return (
          <label key={p} className={`prio__opt prio__opt--${p}`} title={PRIORITY_META[p].hint}>
            <input type="radio" name={name} value={p} checked={value === p} onChange={() => onChange(p)} />
            <span><Icon size={14} aria-hidden="true" />{PRIORITY_META[p].label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
