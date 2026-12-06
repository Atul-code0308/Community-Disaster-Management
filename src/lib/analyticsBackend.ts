export interface CountSeries {label:string;value:number}
export interface OperationalAnalytics {
 generated_at:string;community:string;from:string|null;to:string|null;bucket:'day'|'month';
 metrics:Record<string,number|null>;
 charts:{categories:CountSeries[];severities:CountSeries[];trend:CountSeries[];help:CountSeries[];assignments:CountSeries[];
 resources:{category:string;unit:string;total:number;allocated:number;remaining:number;fulfilled:number;usable:number}[];
 shelters:{label:string;capacity:number;occupied:number}[]};
 command:{critical_alert_count:number;active_incident_count:number;pending_help:number;unassigned_incidents:number;stock_concerns:number;
 critical_alerts:{id:string;title:string;affected_location:string;updated_at:string}[];
 incidents:{id:string;reference_number:string;title:string;workflow_status:string;priority:string;updated_at:string}[];
 shortages:{id:string;name:string;quantity:number;unit:string;availability:string;expires_on:string|null}[];
 activity:{id:string;summary:string;actor:string;href:string;created_at:string}[]};
}
export const utcToday=()=>new Date().toISOString().slice(0,10);
export function analyticsRangeError(from:string,to:string){
 if(!from&&!to)return '';
 const valid=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!valid(from)||!valid(to))return 'Choose both valid UTC dates, or clear both for all time.';
 if(from>to)return 'Start date must be on or before the end date.';
 if(to>utcToday())return 'End date cannot be in the future.';
 if((Date.parse(to)-Date.parse(from))/86400000>365)return 'Choose no more than 366 inclusive days.';
 return '';
}
export const percent=(part:number,total:number)=>total>0?Math.round(part/total*100):0;
