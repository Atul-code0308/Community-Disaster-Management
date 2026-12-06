import {useOperationalRevision} from '@/lib/operationalUpdates';
import {useEffect,useState} from 'react';
import {useAuth} from '@/layout/AuthContext';
import {incidentRpc} from '@/lib/incidentBackend';
/** Results are hidden immediately when identity, filters or scope change. */
export function useLogisticsQuery<T>(name:string,args:Record<string,unknown>,revision=0,enabled=true){
 const updates=useOperationalRevision();
 const {session}=useAuth();const [state,setState]=useState<{key:string;data?:T;error?:string}>();
 const key=JSON.stringify([session?.user.id,session?.access_token,name,args,revision,enabled,updates]);
 useEffect(()=>{
  const controller=new AbortController();
  if(!enabled)return;
  if(!session){setState({key,error:'Sign in with an approved account.'});return;}
  const timer=setTimeout(()=>void incidentRpc<T>(session,name,args,controller.signal).then(data=>{if(!controller.signal.aborted)setState({key,data});}).catch(e=>{if(!controller.signal.aborted)setState({key,error:e.message});}),150);
  return()=>{clearTimeout(timer);controller.abort();};
 // Stable serialized key is the request identity; do not reissue for freshly constructed args.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key]);
 return {data:enabled&&state?.key===key?state.data:undefined,error:enabled&&state?.key===key?state.error:undefined,loading:enabled&&state?.key!==key};
}
