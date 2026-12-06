import { useSyncExternalStore } from 'react';

/** What the bell menu may tell the person about. Stored in this browser only. */
export type NotifyKey = 'alerts' | 'incidents' | 'messages' | 'resources' | 'shelters';
export const NOTIFY_OPTIONS: { key: NotifyKey; label: string; hint: string }[] = [
  { key: 'alerts', label: 'Critical and high alerts', hint: 'Active alerts that need attention' },
  { key: 'incidents', label: 'Critical incidents waiting for a team', hint: 'From the Response Matrix' },
  { key: 'messages', label: 'Unread messages', hint: 'Including emergency messages' },
  { key: 'resources', label: 'Low-stock resources', hint: 'Water, medical supplies, vehicles and more' },
  { key: 'shelters', label: 'Shelters near capacity or full', hint: 'Occupancy of 85% or more' },
];
export type NotifyPrefs = Record<NotifyKey, boolean>;
const KEY = 'cdarm-notify';
const DEFAULTS: NotifyPrefs = { alerts: true, incidents: true, messages: true, resources: true, shelters: true };

function read(): NotifyPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<NotifyPrefs> | null;
    return raw ? { ...DEFAULTS, ...Object.fromEntries(Object.entries(raw).filter(([k, v]) => k in DEFAULTS && typeof v === 'boolean')) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}
let current = read();
const listeners = new Set<() => void>();
export function setNotifyPref(key: NotifyKey, value: boolean) {
  current = { ...current, [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage unavailable: applies for this session */ }
  listeners.forEach((l) => l());
}
export function setNotifyPrefs(prefs: Partial<NotifyPrefs>) {
  current = { ...current, ...Object.fromEntries(Object.entries(prefs).filter(([key, value]) => key in DEFAULTS && typeof value === 'boolean')) };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* session-only preference */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useNotifyPrefs = () => useSyncExternalStore(subscribe, () => current, () => DEFAULTS);
