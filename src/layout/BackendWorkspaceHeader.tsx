import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from './AuthContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {navItemsFor} from './navigation';
import {isRole} from '@/lib/roles';
export function BackendCommunity(){const {membership}=useAuth();const query=useLogisticsQuery<{community:string;organization:string}>('workspace_summary',{p_community:membership?.community_id},0,!!membership?.community_id);return <div className="workspace-identity"><strong>{query.data?.community??(query.error?'Workspace unavailable':'Loading workspace…')}</strong><span>{query.data?.organization??'Verified membership scope'} · Database mode</span></div>;}
export function BackendModuleSearch(){const {role}=useAuth();const [q,setQ]=useState('');const items=isRole(role)?navItemsFor(role).filter(n=>n.label.toLowerCase().includes(q.trim().toLowerCase())):[];
 return <div className="search" role="search" aria-label="Find application page" onKeyDown={e=>{if(e.key==='Escape')setQ('');}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setQ('');}}><label className="sr-only" htmlFor="module-search">Find a page</label><input id="module-search" type="search" className="search__input" placeholder="Find a page: alerts, messages…" value={q} onChange={e=>setQ(e.target.value)}/>{q.trim()&&<div className="search-results" role="region" aria-label="Matching pages"><p className="search-results__empty">Page navigation. Use each page's filters to search records.</p><ul className="module-results">{items.map(n=><li key={n.path}><Link to={n.path} onClick={()=>setQ('')}>{n.label}</Link></li>)}</ul>{!items.length&&<p className="search-results__empty">No matching page available for your role.</p>}</div>}</div>;
}
