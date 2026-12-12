import {invalidateOperationalQueries} from '@/lib/operationalUpdates';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useAuth} from './AuthContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {incidentDemoMode} from '@/lib/incidentBackend';
import {subscribeAlertUpdates,type RealtimeState} from '@/lib/alertRealtime';
import type {NotificationResult} from '@/lib/alertBackend';
export function useNotificationConnection(){
 const {session,membership,reloadAccount}=useAuth();const [revision,setRevision]=useState(0);const [realtime,setRealtime]=useState<RealtimeState>('Not configured');
 const reloadRef=useRef(reloadAccount);reloadRef.current=reloadAccount;
 const community=membership?.community_id??null;
 useEffect(()=>{
  if(!session||incidentDemoMode)return;
  let debounce:ReturnType<typeof setTimeout>|undefined;
  const refresh=()=>{if(debounce)return;debounce=setTimeout(()=>{debounce=undefined;setRevision(x=>x+1);invalidateOperationalQueries();},200);};
  const stop=subscribeAlertUpdates(session,community,refresh,setRealtime,()=>void reloadRef.current());
  const timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);
  return ()=>{stop();clearTimeout(debounce);clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[session?.user.id,session?.access_token,community]);
 const query=useLogisticsQuery<NotificationResult>('list_notifications',{},revision,!!session&&!incidentDemoMode);
 const conversations=useLogisticsQuery<{unread:number}>('list_conversations',{p_community:community},revision,!!session&&!!community&&!incidentDemoMode);
 return {...query,revision,realtime,messageUnread:conversations.data?.unread??0,refresh:()=>{setRevision(x=>x+1);invalidateOperationalQueries();}};
}
const NotificationContext=createContext<ReturnType<typeof useNotificationConnection>|null>(null);
export function NotificationProvider({children}:{children:ReactNode}){const value=useNotificationConnection();return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;}
export function usePersistentNotifications(){const context=useContext(NotificationContext);if(!context)throw new Error('NotificationProvider required');return context;}
