import { CircleCheck, CircleSlash, Info, OctagonAlert, TriangleAlert, CircleAlert, type LucideIcon } from 'lucide-react';

/** Semantic status levels used across alerts, incidents, resources, shelters, etc. */
export type Status = 'critical' | 'high' | 'warning' | 'info' | 'safe' | 'inactive';

export const STATUS_META: Record<Status, { label: string; icon: LucideIcon; description: string }> = {
  critical: { label: 'Critical', icon: OctagonAlert, description: 'Immediate threat to life or safety' },
  high: { label: 'High', icon: TriangleAlert, description: 'Serious situation, urgent action needed' },
  warning: { label: 'Warning', icon: CircleAlert, description: 'Potential hazard, stay alert' },
  info: { label: 'Information', icon: Info, description: 'General update or advisory' },
  safe: { label: 'Safe / Resolved', icon: CircleCheck, description: 'Situation resolved or area safe' },
  inactive: { label: 'Inactive', icon: CircleSlash, description: 'Closed, expired or not in use' },
};

export const STATUS_ORDER: Status[] = ['critical', 'high', 'warning', 'info', 'safe', 'inactive'];
