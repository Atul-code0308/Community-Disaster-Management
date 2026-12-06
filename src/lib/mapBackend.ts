import {incidentRpc} from './incidentBackend';
import type {AuthSession} from './supabaseAuth';
import {validPoint,type GeoPoint} from './locationServices';
export const MAP_KINDS=['incident','help','shelter','resource','team','zone'] as const;
export type MapKind=typeof MAP_KINDS[number];
export interface DatabaseMapRecord {id:string;kind:MapKind;title:string;category:string;severity:string;status:string;location:string;latitude:number;longitude:number;updated_at:string;radius_m:number;details:Record<string,unknown>;distance_m?:number}
export interface MapResult {records:DatabaseMapRecord[];total:number;limit:number;queried_at?:string;distance_method?:string}
export interface LocationTarget {id:string;kind:'resource'|'team'|'zone';title:string;expected:string|null;latitude:number|null;longitude:number|null;shared:boolean;radius_m:number}
export function saveMapLocation(session:AuthSession,target:LocationTarget,point:GeoPoint,shared:boolean,radius:number){if(!validPoint(point)||!Number.isInteger(radius)||radius<0||radius>100000)throw new Error('Enter valid coordinates and a radius between 0 and 100,000 metres.');return incidentRpc<void>(session,'save_map_location',{p_kind:target.kind,p_id:target.id,p_expected:target.expected,p_lat:point.lat,p_lng:point.lng,p_shared:target.kind==='resource'&&shared,p_radius_m:target.kind==='zone'?radius:0});}
export const MAP_LABELS:Record<MapKind,string>={incident:'Incidents',help:'Private help requests',shelter:'Shelters',resource:'Resources / providers',team:'Rescue teams',zone:'Emergency zones'};
export const MAP_SYMBOLS:Record<MapKind,string>={incident:'!',help:'H',shelter:'S',resource:'R',team:'T',zone:'Z'};
