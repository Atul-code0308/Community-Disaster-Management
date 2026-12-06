import {incidentRpc} from './incidentBackend';
import type {AuthSession} from './supabaseAuth';
export const RESOURCE_CATEGORIES=['food','water','medical','clothing','blankets','rescue_equipment','transport','shelter_materials','other'];
export interface InventoryRecord {id:string;name:string;category:string;provider_id:string;provider_name:string;total_quantity:number;allocated_quantity:number;fulfilled_quantity:number;remaining_quantity:number;unit:string;location:string;expires_on:string|null;availability:string;low_stock_threshold:number;low_stock:boolean;expired:boolean;expiring:boolean;updated_at:string}
export interface Allocation {id:string;quantity:number;fulfilled_quantity:number;updated_at:string;kind:'incident'|'help'|'shelter';target_id:string;reference:string;title:string;location:string;status:string}
export interface InventoryDetail {resource:InventoryRecord;allocations:Allocation[];history:{id:string;action:string;actor_id:string|null;created_at:string;details:Record<string,unknown>}[];more:boolean}
export interface ShelterRecord {id:string;name:string;address:string;latitude:number|null;longitude:number|null;contact_person:string;contact_phone:string;capacity:number;occupancy:number;available_spaces:number;facilities:string[];accessibility:string;status:string;is_approved:boolean;can_edit:boolean;updated_at:string}
export interface Page<T>{records:T[];total:number}
export interface ResourceDraft{name:string;category:string;provider_id:string;total_quantity:string;unit:string;location:string;expires_on:string;availability:string;low_stock_threshold:string}
export function validateResource(d:ResourceDraft){
 const errors:Partial<Record<keyof ResourceDraft,string>>={};
 if(d.name.trim().length<2||d.name.length>150)errors.name='Use a name of 2–150 characters.';
 if(!RESOURCE_CATEGORIES.includes(d.category))errors.category='Choose a resource category.';
 if(!/^\d+$/.test(d.total_quantity)||Number(d.total_quantity)>1000000000)errors.total_quantity='Use a whole quantity from 0 to 1,000,000,000.';
 if(!/^\d+$/.test(d.low_stock_threshold)||Number(d.low_stock_threshold)>1000000000)errors.low_stock_threshold='Use a nonnegative whole threshold.';
 if(!d.unit.trim()||d.unit.length>30)errors.unit='Enter a unit (up to 30 characters).';
 if(d.location.length>500)errors.location='Use 500 characters or fewer.';
 if(d.expires_on&&!/^\d{4}-\d{2}-\d{2}$/.test(d.expires_on))errors.expires_on='Enter a valid expiry date.';
 return errors;
}
export function stockTone(r:InventoryRecord):'critical'|'warning'|'safe'|'inactive'{return r.expired||r.remaining_quantity===0?'critical':r.availability==='unavailable'?'inactive':r.low_stock||r.expiring?'warning':'safe';}
export function saveResource(session:AuthSession,community:string,id:string,expected:string|null,d:ResourceDraft){
 if(Object.keys(validateResource(d)).length)throw new Error('Correct the highlighted inventory fields.');
 return incidentRpc<InventoryRecord>(session,'save_resource',{p_id:id,p_community:community,p_expected:expected,p_data:{...d,total_quantity:Number(d.total_quantity),low_stock_threshold:Number(d.low_stock_threshold)}});
}
export function fulfilAllocation(session:AuthSession,a:Allocation,total:string){
 if(!/^\d+$/.test(total)||Number(total)<a.fulfilled_quantity||Number(total)>a.quantity)throw new Error(`Enter a cumulative fulfilled quantity between ${a.fulfilled_quantity} and ${a.quantity}.`);
 return incidentRpc(session,'fulfil_allocation',{p_id:a.id,p_expected:a.updated_at,p_fulfilled:Number(total)});
}
export interface ShelterDraft{name:string;address:string;latitude:string;longitude:string;contact_person:string;contact_phone:string;capacity:string;occupancy:string;facilities:string;accessibility:string;status:string}
export function validateShelter(d:ShelterDraft,approvedCapacity:number,coordinator:boolean){
 const e:Partial<Record<keyof ShelterDraft,string>>={};
 if(d.name.trim().length<2||d.name.length>150)e.name='Enter a shelter name of 2–150 characters.';
 if(d.address.trim().length<3||d.address.length>500)e.address='Enter an address of 3–500 characters.';
 if(!/^\d+$/.test(d.capacity)||Number(d.capacity)>100000||(!coordinator&&Number(d.capacity)!==approvedCapacity))e.capacity='Only coordinators may change approved capacity.';
 if(!/^\d+$/.test(d.occupancy)||Number(d.occupancy)>Number(d.capacity))e.occupancy='Occupancy must be between zero and approved capacity.';
 if(['closed','standby'].includes(d.status)&&Number(d.occupancy)>0)e.status='Move residents before closing or putting a shelter on standby.';
 if(d.latitude||d.longitude){if(!d.latitude||!Number.isFinite(Number(d.latitude))||Math.abs(Number(d.latitude))>90)e.latitude='Use latitude between −90 and 90.';if(!d.longitude||!Number.isFinite(Number(d.longitude))||Math.abs(Number(d.longitude))>180)e.longitude='Use longitude between −180 and 180.';}
 if(d.contact_phone&&(!/^[+\d\s().-]+$/.test(d.contact_phone)||d.contact_phone.replace(/\D/g,'').length<7||d.contact_phone.replace(/\D/g,'').length>15))e.contact_phone='Enter a valid contact phone.';
 if(d.facilities.split(',').filter(s=>s.trim()).length>30)e.facilities='Use up to 30 facilities.';
 return e;
}
export function saveShelter(session:AuthSession,s:ShelterRecord,d:ShelterDraft,coordinator:boolean){
 if(Object.keys(validateShelter(d,s.capacity,coordinator)).length)throw new Error('Correct the highlighted shelter fields.');
 return incidentRpc<ShelterRecord>(session,'save_shelter',{p_id:s.id,p_expected:s.updated_at,p_data:{...d,capacity:Number(d.capacity),occupancy:Number(d.occupancy),latitude:d.latitude?Number(d.latitude):null,longitude:d.longitude?Number(d.longitude):null,facilities:d.facilities.split(',').map(v=>v.trim()).filter(Boolean)}});
}
