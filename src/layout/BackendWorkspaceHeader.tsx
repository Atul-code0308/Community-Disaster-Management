import {useEffect,useId,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {isActiveVerifiedMembership,useAuth} from './AuthContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {isAllowed,NAV_ITEMS,navItemsFor} from './navigation';
import {accountRoleLabel} from '@/lib/accountProfile';
import {DASHBOARD_PATH,isRole} from '@/lib/roles';
import {getAuthorizedWorkspacesMeta,membershipKey,type WorkspaceMeta} from '@/lib/supabaseAuth';

export function BackendCommunity(){
 const {session,membership,memberships=[],selectMembership}=useAuth();
 const selectId=useId();
 const location=useLocation();
 const navigate=useNavigate();
 const validMemberships=memberships.filter(isActiveVerifiedMembership);
 const multiWorkspace=validMemberships.length>1&&!!selectMembership;
 const query=useLogisticsQuery<{community:string;organization:string}>('workspace_summary',{p_community:membership?.community_id},0,!!membership?.community_id);
 const [meta,setMeta]=useState<{key:string;data:WorkspaceMeta}|null>(null);
 const metaKey=session?`${session.user.id}:${session.access_token}:${validMemberships.map(membershipKey).join('|')}`:'';

 useEffect(()=>{
  if(!multiWorkspace||!session)return;
  let live=true;
  void getAuthorizedWorkspacesMeta(session).then(data=>{
   if(live)setMeta({key:metaKey,data});
  }).catch(()=>{/* Keep fallback summary labels if metadata query fails. */});
  return()=>{live=false;};
 },[multiWorkspace,session,metaKey]);

 const resolvedMeta=meta?.key===metaKey?meta.data:undefined;
 const activeKey=membership?membershipKey(membership):'';

 if(!multiWorkspace){
  return <div className="workspace-identity"><strong>{query.data?.community??(query.error?'Workspace unavailable':'Loading workspace…')}</strong><span>{query.data?.organization??'Verified membership scope'} · Database mode</span></div>;
 }

 const hasMultipleRoles=new Set(validMemberships.map(m=>m.role)).size>1;
 const currentOrgName=(membership&&resolvedMeta?.organizations[membership.organization_id])||query.data?.organization||'Verified membership scope';

 return <div className="workspace-identity workspace-identity--multi">
  <label className="sr-only" htmlFor={selectId}>Active workspace</label>
  <select id={selectId} aria-label="Active workspace" className="control workspace-switcher" value={activeKey} onChange={e=>{
   const next=validMemberships.find(m=>membershipKey(m)===e.target.value);
   if(!next)return;
   selectMembership(e.target.value);
   const roleChanged=next.role!==membership?.role;
   const navItem=NAV_ITEMS.find(n=>n.path===location.pathname);
   const nextRole=isRole(next.role)?next.role:null;
   if(roleChanged&&nextRole&&(location.pathname.startsWith('/dashboard/')||(navItem&&!isAllowed(navItem,nextRole)))){
    navigate(DASHBOARD_PATH[nextRole],{replace:true});
   }else if(location.search){
    navigate(location.pathname,{replace:true});
   }
  }}>
   {validMemberships.map(m=>{
    const key=membershipKey(m);
    const isCurrent=key===activeKey;
    const communityLabel=(m.community_id&&resolvedMeta?.communities[m.community_id]?.name)||(isCurrent?query.data?.community:undefined)||(m.community_id?`Community ${m.community_id.slice(0,8)}`:'Organization-wide');
    const orgLabel=resolvedMeta?.organizations[m.organization_id]||(isCurrent?query.data?.organization:undefined)||`Org ${m.organization_id.slice(0,8)}`;
    return <option key={key} value={key}>{communityLabel} · {orgLabel}{hasMultipleRoles?` (${accountRoleLabel(m.role)})`:''}</option>;
   })}
  </select>
  <span>{currentOrgName}{membership?` · ${accountRoleLabel(membership.role)}`:''} · Database mode</span>
 </div>;
}

export function BackendModuleSearch(){const {role}=useAuth();const [q,setQ]=useState('');const items=isRole(role)?navItemsFor(role).filter(n=>n.label.toLowerCase().includes(q.trim().toLowerCase())):[];
 return <div className="search" role="search" aria-label="Find application page" onKeyDown={e=>{if(e.key==='Escape')setQ('');}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setQ('');}}><label className="sr-only" htmlFor="module-search">Find a page</label><input id="module-search" type="search" className="search__input" placeholder="Find a page: alerts, messages…" value={q} onChange={e=>setQ(e.target.value)}/>{q.trim()&&<div className="search-results" role="region" aria-label="Matching pages"><p className="search-results__empty">Page navigation. Use each page's filters to search records.</p><ul className="module-results">{items.map(n=><li key={n.path}><Link to={n.path} onClick={()=>setQ('')}>{n.label}</Link></li>)}</ul>{!items.length&&<p className="search-results__empty">No matching page available for your role.</p>}</div>}</div>;
}
