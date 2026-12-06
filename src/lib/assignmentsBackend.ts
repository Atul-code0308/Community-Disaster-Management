import { incidentRpc } from './incidentBackend';
import type { AuthSession } from './supabaseAuth';
export type TaskStatus='offered'|'accepted'|'in_progress'|'completed'|'declined'|'cancelled';
export interface Assignment {
 id:string;incident_id:string|null;help_request_id:string|null;team_id:string|null;volunteer_id:string|null;
 reference:string;title:string;location:string;latitude:number|null;longitude:number|null;priority:string;instructions:string;
 team_name:string|null;volunteer_name:string|null;status:TaskStatus;version:number;updated_at:string;completion_note:string;
 history:{id:string;status:string;actor_id:string|null;note:string;created_at:string;details:{priority:string;instructions:string;version:number}}[];
}
export interface AssignmentPage {total:number;completed_count:number;records:Assignment[]}
export interface ResponderProfile {
 id:string;name:string;skills:string[];service_area:string;availability:'available'|'busy'|'off_duty';verification_status:'pending'|'approved'|'suspended';
 active_tasks:number;eligible:boolean;can_edit:boolean;leader_id?:string;leader_name?:string;members?:{id:string;name:string}[];
}
export interface ResponderRoster {teams:ResponderProfile[];volunteers:ResponderProfile[]}
export const taskActions:Record<TaskStatus,TaskStatus[]>={offered:['accepted','declined'],accepted:['in_progress'],in_progress:['completed'],completed:[],declined:[],cancelled:[]};
export const actionLabel:Partial<Record<TaskStatus,string>>={accepted:'Accept assignment',declined:'Decline assignment',in_progress:'Start task',completed:'Complete task',cancelled:'Cancel assignment'};
export function listAssignments(session:AuthSession,community:string,page:number,filter:string,target?:string,signal?:AbortSignal){
 return incidentRpc<AssignmentPage>(session,'list_assignments',{p_community:community,p_page:page,p_filter:filter,p_target:target||null},signal);
}
export function responderRoster(session:AuthSession,community:string,signal?:AbortSignal){return incidentRpc<ResponderRoster>(session,'responder_roster',{p_community:community},signal);}
export function updateAssignment(session:AuthSession,task:Assignment,status:TaskStatus,note:string,priority?:string,instructions?:string){
 if(['completed','declined','cancelled'].includes(status)&&note.trim().length<3)throw new Error('Add a short outcome or reason before continuing.');
 return incidentRpc<Assignment>(session,'update_assignment',{p_id:task.id,p_version:task.version,p_status:status,p_note:note,p_priority:priority??null,p_instructions:instructions??null});
}
export function saveResponderProfile(session:AuthSession,community:string,team:string|null,skills:string,area:string,availability:string){
 const values=skills.split(',').map(s=>s.trim()).filter(Boolean);
 if(values.length>30||values.some(s=>s.length>100)||area.length>500)throw new Error('Use up to 30 skills (100 characters each) and a service area up to 500 characters.');
 return incidentRpc(session,'save_responder_profile',{p_community:community,p_team:team,p_skills:values,p_area:area,p_availability:availability});
}
