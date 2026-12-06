import {incidentRpc} from './incidentBackend';
import type {AuthSession} from './supabaseAuth';
export const ALERT_SEVERITIES=['critical','high','moderate','low','informational'] as const;
export const ALERT_STATUSES=['draft','published','closed','expired'] as const;
export interface AlertDraft {title:string;description:string;category:string;severity:string;affected_location:string;latitude:string|number|null;longitude:string|number|null;issuing_authority:string;expires_at:string|null;status:string}
export interface DatabaseAlert extends AlertDraft {id:string;version:number;created_at:string;updated_at:string;effective_status:string;acknowledged:boolean}
export interface DatabaseNotification {id:string;category:string;title:string;body:string;href:string;read_at:string|null;created_at:string}
export interface NotificationResult {records:DatabaseNotification[];total:number;unread:number}
export interface AlertResult {records:DatabaseAlert[];total:number}
export interface OperationalMessage {id:string;sender_id:string;recipient_id:string;body:string;created_at:string}
export function validateAlert(d:AlertDraft):string|undefined {
 if(d.title.trim().length<3||d.title.length>160)return 'Enter an alert title of 3–160 characters.';
 if(d.description.trim().length<10||d.description.length>6000)return 'Enter safety instructions of 10–6,000 characters.';
 if(d.category.trim().length<2||d.category.length>80)return 'Enter a category of 2–80 characters.';
 if(d.affected_location.trim().length<2||d.affected_location.length>300)return 'Enter an affected location of 2–300 characters.';
 if(d.issuing_authority.trim().length<2||d.issuing_authority.length>200)return 'Enter an issuing authority of 2–200 characters.';
 if(!ALERT_SEVERITIES.includes(d.severity as typeof ALERT_SEVERITIES[number])||!ALERT_STATUSES.includes(d.status as typeof ALERT_STATUSES[number]))return 'Choose a valid severity and status.';
 const has=(v:unknown)=>v!==null&&v!=='';
 if(has(d.latitude)!==has(d.longitude))return 'Provide both latitude and longitude, or leave both blank.';
 if(has(d.latitude)&&(!Number.isFinite(Number(d.latitude))||!Number.isFinite(Number(d.longitude))||Math.abs(Number(d.latitude))>90||Math.abs(Number(d.longitude))>180))return 'Enter valid coordinates (latitude −90 to 90; longitude −180 to 180).';
 if(d.expires_at&&(!Number.isFinite(Date.parse(d.expires_at))||(d.status==='published'&&Date.parse(d.expires_at)<=Date.now())))return 'Published alerts require a future expiration time, or no expiration.';
}
export function saveAlert(s:AuthSession,id:string,community:string,version:number|null,data:AlertDraft){const error=validateAlert(data);if(error)return Promise.reject(new Error(error));return incidentRpc<DatabaseAlert>(s,'save_emergency_alert',{p_id:id,p_community:community,p_version:version,p_data:data});}
export const acknowledgeAlert=(s:AuthSession,id:string,version:number)=>incidentRpc<void>(s,'acknowledge_alert',{p_id:id,p_version:version});
export const markNotification=(s:AuthSession,id:string,read:boolean)=>incidentRpc<void>(s,'set_notification_read',{p_id:id,p_read:read});
export const sendMessage=(s:AuthSession,id:string,community:string,recipient:string,body:string)=>incidentRpc<string>(s,'send_operational_message',{p_id:id,p_community:community,p_recipient:recipient,p_body:body});
/** Defense in depth: never turn database values into arbitrary external navigation. */
export function notificationHref(href:string){return /^\/(alerts|assignments|report-incident|response-matrix|resources|shelters|messages|notifications|application-status)(\?[^#]*)?$/.test(href)?href:'/notifications';}
