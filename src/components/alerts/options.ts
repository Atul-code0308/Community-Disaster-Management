import type { AlertSource } from '@/data/alertTypes';
import { SOURCE_META } from '@/lib/alerts';

export const ALERT_ENUMS = {
  sources: (Object.keys(SOURCE_META) as AlertSource[]).map((value) => ({ value, label: SOURCE_META[value].label })),
};
