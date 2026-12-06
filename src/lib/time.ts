/** "just now", "12 min ago", "2 h 5 min ago" relative to `now` (ms). */
export function relativeTime(date: Date, now: number): string {
  const mins = Math.max(0, Math.floor((now - date.getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h ago` : `${h} h ${m} min ago`;
}

export function clockTime(date: Date, withSeconds = false): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(withSeconds ? { second: '2-digit' } : {}) });
}

/** Compact elapsed time: "12 min", "1 h 05 min", "2 d 4 h". */
export function durationSince(date: Date, now: number): string {
  const mins = Math.max(0, Math.floor((now - date.getTime()) / 60000));
  if (mins < 1) return '<1 min';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ${String(mins % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}
