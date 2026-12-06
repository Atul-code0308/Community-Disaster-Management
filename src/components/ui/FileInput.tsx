import { useRef, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { Field, describedBy, useFieldIds } from './Field';
import { Button } from './Button';
import { MAX_FILES, MAX_FILE_BYTES, formatBytes, validateFiles } from '@/lib/files';

interface FileInputProps {
  label: string; hint?: string; files: File[]; onChange: (files: File[]) => void;
  /** Value for the native `accept` attribute and a matching predicate. */
  accept: string; test: (f: File) => boolean; acceptLabel: string; id?: string;
  /** Optional: a big touch-friendly button with custom text (used by the Request Help wizard). Default is the compact "Add files". */
  large?: boolean; buttonLabel?: string;
}

/** Multi-file picker with validation (type, size, count) and a removable list. Files stay in the browser. */
export function FileInput({ label, hint, files, onChange, accept, test, acceptLabel, id, large, buttonLabel }: FileInputProps) {
  const f = useFieldIds(id);
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const help = hint ?? `${acceptLabel}. Up to ${MAX_FILES} files, ${formatBytes(MAX_FILE_BYTES)} each. Files are not uploaded in this demo.`;

  const add = (list: FileList | null) => {
    if (!list) return;
    const res = validateFiles(files, Array.from(list), test, acceptLabel);
    setError(res.error); onChange(res.files);
    if (ref.current) ref.current.value = '';
  };

  return (
    <Field {...f} label={label} hint={help} error={error}>
      <input ref={ref} id={f.id} type="file" multiple accept={accept} className="sr-only" aria-describedby={describedBy(f, help, error)} onChange={(e) => add(e.target.files)} />
      <div><Button size={large ? 'lg' : 'sm'} fullWidth={large} leadingIcon={<Paperclip size={large ? 20 : 16} aria-hidden="true" />} onClick={() => ref.current?.click()} disabled={files.length >= MAX_FILES}>{buttonLabel ?? 'Add files'}</Button></div>
      {files.length > 0 && (
        <ul className="file-list" aria-label="Attached files">
          {files.map((file) => (
            <li key={`${file.name}-${file.size}`} className="file-list__item">
              <Paperclip size={14} aria-hidden="true" />
              <span className="file-list__name">{file.name}</span>
              <span className="file-list__size">{formatBytes(file.size)}</span>
              <button type="button" className="icon-btn file-list__remove" aria-label={`Remove ${file.name}`} onClick={() => { onChange(files.filter((x) => x !== file)); setError(undefined); }}><X size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}
