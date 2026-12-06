import {
  Ambulance, BellRing, Building2, CircleCheck, CircleHelp, ClipboardCheck, CloudLightning, Droplets, FlaskConical, Flame, HeartPulse, House,
  HandHelping, LifeBuoy, MapPin, Mountain, Package, Radio, Route, ShieldCheck, Siren, Stethoscope, Thermometer, TriangleAlert, Truck, UserCheck, UserSearch, Waves, Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ActivityKind, AlertStatus, HazardCategory, HelpNeed, ResourceKind, ResponseStage } from '@/data/dashboardTypes';
import type { Status } from '@/lib/status';

export const HAZARD_META: Record<HazardCategory, { label: string; icon: LucideIcon }> = {
  flood: { label: 'Flood', icon: Waves },
  storm: { label: 'Severe storm', icon: CloudLightning },
  hazmat: { label: 'Hazmat', icon: FlaskConical },
  power: { label: 'Power', icon: Zap },
  water: { label: 'Water safety', icon: Droplets },
  landslide: { label: 'Landslide', icon: Mountain },
  wildfire: { label: 'Wildfire', icon: Flame },
  heat: { label: 'Extreme heat', icon: Thermometer },
  medical: { label: 'Medical', icon: Stethoscope },
  structural: { label: 'Structural', icon: Building2 },
  rescue: { label: 'Rescue', icon: LifeBuoy },
  roads: { label: 'Roads', icon: Route },
  welfare: { label: 'Welfare', icon: HeartPulse },
};

export const ALERT_STATUS_META: Record<AlertStatus, { label: string; tone: Status | 'neutral' }> = {
  active: { label: 'Active', tone: 'neutral' },
  updated: { label: 'Updated', tone: 'info' },
  monitoring: { label: 'Monitoring', tone: 'inactive' },
  expiring: { label: 'Expiring soon', tone: 'warning' },
};

export const STAGE_META: Record<ResponseStage, { label: string; icon: LucideIcon; tone: Status; hint: string }> = {
  reported: { label: 'Reported', icon: Radio, tone: 'high', hint: 'Waiting to be checked' },
  verified: { label: 'Verified', icon: ShieldCheck, tone: 'warning', hint: 'Confirmed, needs a team' },
  assigned: { label: 'Assigned', icon: UserCheck, tone: 'info', hint: 'Team chosen' },
  responding: { label: 'Responding', icon: Siren, tone: 'info', hint: 'Team en route' },
  on_site: { label: 'On site', icon: MapPin, tone: 'info', hint: 'Team at the scene' },
  resolved: { label: 'Resolved', icon: CircleCheck, tone: 'safe', hint: 'Closed' },
};

export const HELP_META: Record<HelpNeed, { label: string; icon: LucideIcon }> = {
  evacuation: { label: 'Evacuation assistance', icon: TriangleAlert },
  medical: { label: 'Medical assistance', icon: Stethoscope },
  water_food: { label: 'Water & food', icon: Droplets },
  shelter: { label: 'Shelter & housing', icon: House },
  mobility: { label: 'Mobility / special needs', icon: HeartPulse },
  rescue: { label: 'Rescue', icon: LifeBuoy },
  missing_person: { label: 'Missing person', icon: UserSearch },
  other: { label: 'Other assistance', icon: CircleHelp },
};

export const RESOURCE_META: Record<ResourceKind, { icon: LucideIcon }> = {
  water: { icon: Droplets },
  medical: { icon: Package },
  rescue: { icon: Truck },
  ambulance: { icon: Ambulance },
};

export const ACTIVITY_META: Record<ActivityKind, { icon: LucideIcon; tone: Status | 'neutral'; label: string }> = {
  incident_reported: { icon: Radio, tone: 'high', label: 'Incident reported' },
  alert_issued: { icon: BellRing, tone: 'critical', label: 'Alert issued' },
  team_assigned: { icon: ClipboardCheck, tone: 'info', label: 'Team assigned' },
  shelter_opened: { icon: House, tone: 'safe', label: 'Shelter opened' },
  resource_deployed: { icon: Truck, tone: 'info', label: 'Resource deployed' },
  incident_resolved: { icon: CircleCheck, tone: 'safe', label: 'Incident resolved' },
  request_assigned: { icon: HandHelping, tone: 'info', label: 'Help request assigned' },
  account_reviewed: { icon: UserCheck, tone: 'safe', label: 'Account reviewed' },
  progress_update: { icon: ClipboardCheck, tone: 'info', label: 'Progress update' },
  escalation: { icon: TriangleAlert, tone: 'high', label: 'Escalated to coordinator' },
};
