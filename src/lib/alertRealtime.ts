import {createClient} from '@supabase/supabase-js';
import {supabaseConfig,type AuthSession} from './supabaseAuth';
export type RealtimeState='Not configured'|'Connecting'|'Subscribed'|'Connection interrupted';
/** One isolated client per mounted provider. It never owns or persists the existing Auth session. */
export function subscribeAlertUpdates(session:AuthSession,community:string|null,onChange:()=>void,onStatus:(s:RealtimeState)=>void,onSignal?:()=>void){
 if(!supabaseConfig.configured){onStatus('Not configured');return ()=>{};}
 let active=true;
 const client=createClient(supabaseConfig.url!,supabaseConfig.anonKey!,{accessToken:async()=>session.access_token,auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const channel=client.channel(`alerts-notifications:${session.user.id}:${community??'applicant'}`);
 const changed=()=>{if(active)onChange();};
 const signaled=()=>{if(active){onChange();onSignal?.();}};
 for(const event of ['INSERT','UPDATE'] as const){
 channel.on('postgres_changes',{event,schema:'public',table:'user_notifications',filter:`user_id=eq.${session.user.id}`},changed);
 channel.on('postgres_changes',{event,schema:'public',table:'user_update_signals',filter:`user_id=eq.${session.user.id}`},signaled);
 }
 if(community)for(const event of ['INSERT','UPDATE'] as const)channel.on('postgres_changes',{event,schema:'public',table:'emergency_alerts',filter:`community_id=eq.${community}`},changed);
 onStatus('Connecting');
 void client.realtime.setAuth(session.access_token).then(()=>{
  if(!active)return;
  channel.subscribe(status=>{if(!active)return;onStatus(status==='SUBSCRIBED'?'Subscribed':'Connection interrupted');if(status==='SUBSCRIBED')changed();});
 }).catch(()=>{if(active)onStatus('Connection interrupted');});
 return ()=>{active=false;void client.removeChannel(channel);client.realtime.disconnect();};
}
