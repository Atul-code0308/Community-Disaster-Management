import {incidentRpc} from './incidentBackend';
import type {AuthSession} from './supabaseAuth';
export interface Conversation {id:string;kind:'direct'|'group';title:string;created_by:string;updated_at:string;participants:string;unread:number}
export interface ConversationPage {records:Conversation[];total:number;unread:number}
export interface Member {id:string;name:string;last_read_seq:string}
export interface Message {id:string;sender_id:string;sender_name:string;body:string;created_at:string;sequence:string;read_count:number}
export interface History {conversation:Conversation;members:Member[];records:Message[];has_older:boolean}
export function sendConversationMessage(session:AuthSession,id:string,conversation:string,body:string){
 if(!body.trim()||body.trim().length>4000)return Promise.reject(new Error('Enter a message of 1–4,000 characters.'));
 return incidentRpc<string>(session,'send_conversation_message',{p_id:id,p_conversation:conversation,p_body:body.trim()});
}
export function createConversation(session:AuthSession,id:string,community:string,kind:'direct'|'group',title:string,members:string[]){
 if(!title.trim()||title.trim().length>120||!members.length||members.length>49||(kind==='direct'&&members.length!==1))return Promise.reject(new Error('Choose recipients and a title of 1–120 characters.'));
 return incidentRpc<string>(session,'create_conversation',{p_id:id,p_community:community,p_kind:kind,p_title:title.trim(),p_members:[...new Set(members)]});
}
export const readConversation=(s:AuthSession,id:string,through:string)=>incidentRpc<void>(s,'read_conversation',{p_conversation:id,p_through:through});
export const setConversationMember=(s:AuthSession,id:string,user:string,active:boolean)=>incidentRpc<void>(s,'set_conversation_member',{p_conversation:id,p_user:user,p_active:active});
