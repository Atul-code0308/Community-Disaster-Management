import type { AttachmentMeta } from '@/data/alertTypes';

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Returns the accepted files plus a human-readable error (if any file was rejected). */
export function validateFiles(existing: File[], incoming: File[], accept: (f: File) => boolean, acceptLabel: string): { files: File[]; error?: string } {
  const errors: string[] = [];
  const files = [...existing];
  for (const f of incoming) {
    if (!accept(f)) { errors.push(`“${f.name}” is not a supported file (${acceptLabel}).`); continue; }
    if (f.size > MAX_FILE_BYTES) { errors.push(`“${f.name}” is larger than ${formatBytes(MAX_FILE_BYTES)}.`); continue; }
    if (files.some((x) => x.name === f.name && x.size === f.size)) continue;
    if (files.length >= MAX_FILES) { errors.push(`You can attach up to ${MAX_FILES} files.`); break; }
    files.push(f);
  }
  return { files, error: errors.length ? errors.join(' ') : undefined };
}

export const toMeta = (files: File[]): AttachmentMeta[] => files.map((f) => ({ name: f.name, size: f.size, type: f.type }));
