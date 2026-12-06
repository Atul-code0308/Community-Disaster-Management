import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'cdarm-theme';

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function apply(t: ThemeChoice) {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.dataset.theme = t;
}

// One shared value (not per component), so the header menu and the Settings page always agree.
let current: ThemeChoice = read();
apply(current);
const listeners = new Set<() => void>();

function setTheme(t: ThemeChoice) {
  if (t === current) return;
  current = t;
  apply(t);
  try {
    if (t === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch { /* storage unavailable: the theme still applies for this session */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Light / dark / system theme. Applies `data-theme` on <html>; persists the choice. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current, () => 'system' as ThemeChoice);
  return { theme, setTheme };
}
